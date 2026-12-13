import assert from "node:assert/strict";
import { test } from "node:test";
import { loadTlModule } from "./helpers.mjs";

const { detailsLayout, ruleLine } = loadTlModule("pi/board/details.ts");
const { formatTask } = loadTlModule("pi/shared/task-details.ts");

function task(overrides = {}) {
	return {
		id: "task-release", title: "Publish the release", status: "open", priority: "high", type: "task",
		tags: ["release"], depends_on: [], references: [], body: "\n## Description\n\nTag it\n", description: "Tag it", ...overrides,
	};
}

const text = (line) => line.map((segment) => segment.text).join("");

function layout(overrides, width = 76, statuses = new Map(), events = [], showHistory = false, expandReferences = false) {
	return detailsLayout({ task: task(overrides), events, dependencyStatuses: statuses }, width, { showHistory, expandReferences });
}

/** All lines as the board shows them: metadata, rule, question box, body. */
function lines(overrides, width = 76, statuses = new Map()) {
	const { metadata, question, body } = layout(overrides, width, statuses);
	return [...metadata, ruleLine(width), ...question, ...body].map(text);
}

function metadata(overrides, width, statuses) {
	return layout(overrides, width, statuses).metadata.map(text);
}

const TODAY = new Date().toISOString().slice(0, 10);

const busy = {
	depends_on: ["task-a", "task-b", "task-c"],
	references: Array.from({ length: 6 }, (_, i) => `docs/release/checklist-step-${i + 1}.md`),
	claim: { actor: "pi:0123456789abcdef", expires_at: "2099-01-01T12:30:00Z" },
};

function factSegments(overrides) {
	return layout(overrides).metadata[0];
}

test("board details put the task facts on one line and leave out id and title", () => {
	assert.match(metadata({})[0], /^ ○ OPEN {3}▲ HIGH {2}⌁ task {2}#release +unclaimed$/);
	assert.equal(metadata({})[0].length, 76);
	assert.ok(!lines({}).some((line) => /^(ID|Title|Claim|Depends On|References):/.test(line)));
});

test("board details show the status as a badge with the status background", () => {
	assert.deepEqual(factSegments({ status: "pending_human" })[0], { text: " ? PENDING HUMAN ", color: "warning", bg: "toolPendingBg", bold: true });
	assert.deepEqual(factSegments({ status: "blocked" })[0].bg, "toolErrorBg");
	assert.equal(factSegments({ status: "done" })[0].bg, undefined);
});

test("board details give each tag a stable colour of its own", () => {
	const colours = (tags) => factSegments({ tags }).filter((segment) => segment.text.startsWith("#")).map((segment) => segment.color);
	assert.deepEqual(colours(["review", "qa"]), colours(["review", "qa"]));
	assert.equal(colours(["qa", "review"])[1], colours(["review"])[0]);
	assert.notEqual(colours(["review", "qa"])[0], colours(["review", "qa"])[1]);
});

test("board details colour an unclaimed task dim", () => {
	assert.deepEqual(factSegments({}).at(-1), { text: "unclaimed", color: "dim" });
});

test("board details name the claim holder and a short expiry at the right edge", () => {
	assert.match(metadata({ claim: busy.claim }, 120)[0], / ◷ pi:01234567… →2099-01-01 12:30$/);
	assert.equal(metadata({ claim: busy.claim }, 120)[0].length, 120);
});

test("board details shorten long session actors so the claim expiry fits", () => {
	const claim = { actor: "pi:01a27132-ea6b-748d-bfe7-ffa698c04a03", expires_at: `${TODAY}T23:59:00Z` };
	assert.match(metadata({ status: "pending_human", tags: ["review", "qa"], claim }, 76)[0], /^ \? PENDING HUMAN .* ◷ pi:01a27132… →23:59$/);
	assert.match(metadata({ claim: { actor: "alice" } }, 76)[0], / ◷ alice$/);
});

test("board details warn about a claim that runs out soon and flag an expired one", () => {
	const claimColour = (expiresAt) => factSegments({ claim: { actor: "alice", expires_at: expiresAt } }).at(-1).color;
	assert.equal(claimColour(new Date(Date.now() + 5 * 60_000).toISOString()), "warning");
	assert.equal(claimColour(new Date(Date.now() - 60_000).toISOString()), "error");
	assert.equal(claimColour("2099-01-01T12:30:00Z"), "accent");
});

test("board details mark feature file references as specs", () => {
	assert.equal(metadata({ references: ["features/board.feature"] }, 76)[1], "⧉ refs   ◆ features/board.feature");
});

test("board details mark prerequisites by status and show how many are done", () => {
	const statuses = new Map([["task-a", "done"], ["task-b", "open"]]);
	const [, dependencies] = metadata(busy, 76, statuses);
	assert.match(dependencies, /^⇠ needs {2}✓ task-a {2}● task-b {2}\? task-c +▰▱▱ 1\/3$/);
	assert.equal(dependencies.length, 76);
});

test("board details fall back to file names and cut long reference lists with +N", () => {
	const [, , references] = metadata(busy, 76);
	assert.match(references, /^⧉ refs {3}checklist-step-1\.md {2}checklist-step-2\.md .* \+\d$/);
	assert.ok(references.length <= 76);
	assert.equal(metadata({ references: ["docs/a.md"] }, 76)[1], "⧉ refs   docs/a.md");
});

test("narrow board details keep metadata to two lines and never cut the body", () => {
	const body = `\n${"word ".repeat(30).trim()}\n`;
	const meta = metadata({ ...busy, body }, 30, new Map([["task-a", "done"]]));
	assert.deepEqual(meta.slice(1), ["⇠ 1/3 done · ⧉ 6 refs"]);
	assert.ok(meta.every((line) => line.length <= 30));
	assert.equal(lines({ ...busy, body }, 30).filter((line) => line.startsWith("word")).join(" ").split(" ").length, 30);
});

test("board details frame a pending question with its asker and the key that answers it", () => {
	const all = lines({ status: "pending_human", pending: { question: "Ship on Friday?", requester: "alice" } });
	const box = all.slice(all.findIndex((line) => line.startsWith("╭")), all.findIndex((line) => line.startsWith("╰")) + 1);
	assert.match(box[0], /^╭─ \? QUESTION ─+ asked by alice ─╮$/);
	assert.match(box[1], /^│ Ship on Friday\? +│$/);
	assert.match(box[2], /^╰─+ a answer ─╯$/);
	assert.ok(box.every((line) => line.length === 76));
	assert.ok(all.indexOf(box[2]) < all.indexOf("Description"));
});

test("the rule between header and body carries the scroll position at its right end", () => {
	assert.equal(text(ruleLine(20)), "┄".repeat(20));
	assert.equal(text(ruleLine(18, "body 1-12/73")), "┄┄┄ body 1-12/73 ┄");
	assert.deepEqual(ruleLine(18, "body 1-12/73").map((segment) => segment.color), ["borderMuted", "dim", "borderMuted"]);
	assert.equal(text(ruleLine(8, "body 1-12/73")), "┄".repeat(8));
});

test("board details keep the question box in the header and the description in the body", () => {
	const { metadata, question, body } = layout({ status: "pending_human", pending: { question: "Ship on Friday?", requester: "alice" } });
	assert.equal(metadata.length, 1);
	assert.match(text(question[0]), /^╭─ \? QUESTION/);
	assert.equal(text(body[0]), "Description");
	assert.equal(text(body[2]), "Tag it");
});

test("board details show the history at the end of the body only when asked", () => {
	const events = [{ time: "2026-01-01T10:00:00Z", event: "created", actor: "alice" }];
	assert.ok(!layout({}, 76, new Map(), events).body.map(text).some((line) => line.includes("History")));
	const body = layout({}, 76, new Map(), events, true).body.map(text);
	assert.deepEqual(body.slice(-3), ["History", "", "• 2026-01-01T10:00:00Z created by alice"]);
});

test("expanded references list one path per line in the header", () => {
	const references = ["docs/a.md", "features/b.feature", "https://example.com/c"];
	const { metadata } = detailsLayout({ task: task({ references }), events: [], dependencyStatuses: new Map() }, 76, { showHistory: false, expandReferences: true });
	assert.deepEqual(metadata.slice(1).map(text), ["⧉ refs   docs/a.md", "         ◆ features/b.feature", "         https://example.com/c"]);
});

test("expanded references are cut after eight with a count of the rest", () => {
	const references = Array.from({ length: 10 }, (_, i) => `docs/${i}.md`);
	const { metadata } = detailsLayout({ task: task({ references }), events: [], dependencyStatuses: new Map() }, 76, { showHistory: false, expandReferences: true });
	assert.equal(metadata.length, 1 + 8 + 1);
	assert.equal(text(metadata.at(-1)), "         +2 more");
});

test("expanded references also replace the reference count on a narrow width", () => {
	const { metadata } = detailsLayout({ task: task({ references: ["docs/a.md", "docs/b.md"] }), events: [], dependencyStatuses: new Map() }, 40, { showHistory: false, expandReferences: true });
	assert.deepEqual(metadata.slice(1).map(text), ["⧉ refs   docs/a.md", "         docs/b.md"]);
});

test("a plain message has no header", () => {
	const { metadata, question, body } = detailsLayout("tl timed out", 76, { showHistory: false, expandReferences: false });
	assert.deepEqual([metadata, question, body.map(text)], [[], [], ["tl timed out"]]);
});

test("tool output keeps the full tl show layout", () => {
	assert.match(formatTask(task()), /^ID: task-release\nTitle: Publish the release\nStatus: open/);
	assert.match(formatTask(task()), /Claim: none/);
});
