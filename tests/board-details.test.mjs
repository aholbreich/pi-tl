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

/** Metadata lines: everything before the blank line that starts the body. */
function metadata(overrides, width, statuses) {
	const all = lines(overrides, width, statuses);
	return all.slice(0, all.indexOf(""));
}

const busy = {
	depends_on: ["task-a", "task-b", "task-c"],
	references: Array.from({ length: 6 }, (_, i) => `docs/release/checklist-step-${i + 1}.md`),
	claim: { actor: "pi:0123456789abcdef", expires_at: "2099-01-01T12:30:00Z" },
};

test("board details join the task facts on one line and leave out id and title", () => {
	assert.deepEqual(metadata({}), ["open · high · task · #release · unclaimed"]);
	assert.ok(!lines({}).some((line) => /^(ID|Title|Claim|Depends On|References):/.test(line)));
});

test("board details colour an unclaimed task dim", () => {
	const [facts] = detailLines({ task: task(), events: [], dependencyStatuses: new Map() }, 76);
	assert.deepEqual(facts.at(-1), { text: "unclaimed", color: "dim" });
});

test("board details name the claim holder and a short expiry", () => {
	assert.match(metadata({ claim: busy.claim }, 120)[0], /held by pi:01234567… until 2099-01-01 12:30$/);
});

test("board details shorten long session actors so the claim expiry fits", () => {
	const today = new Date().toISOString().slice(0, 10);
	const claim = { actor: "pi:01a27132-ea6b-748d-bfe7-ffa698c04a03", expires_at: `${today}T23:59:00Z` };
	assert.equal(metadata({ status: "pending_human", tags: ["review", "qa"], claim }, 76)[0],
		"pending_human · high · task · #review #qa · held by pi:01a27132… until 23:59");
	assert.match(metadata({ claim: { actor: "alice" } }, 76)[0], /held by alice$/);
});

test("board details mark feature file references as specs", () => {
	assert.equal(metadata({ references: ["features/board.feature"] }, 76)[1], "refs features/board.feature (spec)");
});

test("board details mark prerequisites by status and cut long reference lists with +N", () => {
	const statuses = new Map([["task-a", "done"], ["task-b", "open"]]);
	const [, dependencies, references] = metadata(busy, 76, statuses);
	assert.equal(dependencies, "depends on ✓ task-a  ● task-b  ? task-c");
	assert.match(references, /^refs docs\/release\/checklist-step-1\.md .* \+\d$/);
	assert.ok(references.length <= 76);
});

test("narrow board details keep metadata to two lines and never cut the body", () => {
	const body = `\n${"word ".repeat(30).trim()}\n`;
	const meta = metadata({ ...busy, body }, 30, new Map([["task-a", "done"]]));
	assert.deepEqual(meta.slice(1), ["deps 1/3 done · 6 refs"]);
	assert.ok(meta.every((line) => line.length <= 30));
	assert.equal(lines({ ...busy, body }, 30).filter((line) => line.startsWith("word")).join(" ").split(" ").length, 30);
});

test("board details put a pending question before the description", () => {
	const all = lines({ status: "pending_human", pending: { question: "Ship on Friday?", requester: "alice" } });
	assert.equal(all[2], "Pending question: Ship on Friday? (asked by alice)");
});

test("tool output keeps the full tl show layout", () => {
	assert.match(formatTask(task()), /^ID: task-release\nTitle: Publish the release\nStatus: open/);
	assert.match(formatTask(task()), /Claim: none/);
});
