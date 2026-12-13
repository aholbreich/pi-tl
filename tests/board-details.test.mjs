import assert from "node:assert/strict";
import { test } from "node:test";
import { loadTlModule } from "./helpers.mjs";

const { detailLines } = loadTlModule("pi/board/details.ts");
const { formatTask } = loadTlModule("pi/shared/task-details.ts");

function task(overrides = {}) {
	return {
		id: "task-release", title: "Publish the release", status: "open", priority: "high", type: "task",
		tags: ["release"], depends_on: [], references: [], body: "\n## Description\n\nTag it\n", ...overrides,
	};
}

function lines(overrides, width = 76, statuses = new Map()) {
	return detailLines({ task: task(overrides), events: [], dependencyStatuses: statuses }, width)
		.map((line) => line.map((segment) => segment.text).join(""));
}

/** Metadata lines: everything before the dotted rule that starts the body. */
function metadata(overrides, width, statuses) {
	const all = lines(overrides, width, statuses);
	return all.slice(0, all.findIndex((line) => /^┄+$/.test(line)));
}

const TODAY = new Date().toISOString().slice(0, 10);

const busy = {
	depends_on: ["task-a", "task-b", "task-c"],
	references: Array.from({ length: 6 }, (_, i) => `docs/release/checklist-step-${i + 1}.md`),
	claim: { actor: "pi:0123456789abcdef", expires_at: "2099-01-01T12:30:00Z" },
};

function factSegments(overrides) {
	return detailLines({ task: task(overrides), events: [], dependencyStatuses: new Map() }, 76)[0];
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
	assert.ok(all.indexOf(box[2]) < all.indexOf("## Description"));
});

test("tool output keeps the full tl show layout", () => {
	assert.match(formatTask(task()), /^ID: task-release\nTitle: Publish the release\nStatus: open/);
	assert.match(formatTask(task()), /Claim: none/);
});
