import assert from "node:assert/strict";
import { test } from "node:test";
import { loadTlModule } from "./helpers.mjs";

const { markdownLines } = loadTlModule("pi/board/markdown.ts");

const text = (line) => line.map((segment) => segment.text).join("");

test("headings lose their marks and are bold in the heading colour", () => {
	for (const source of ["# Goal", "## Goal"]) {
		assert.deepEqual(markdownLines(source, 40), [[{ text: "Goal", color: "mdHeading", bold: true }]]);
	}
});

test("list bullets get their own colour and wrapped text lines up behind them", () => {
	const lines = markdownLines("- alpha beta gamma delta", 14);
	assert.deepEqual(lines.map(text), ["• alpha beta", "  gamma delta"]);
	assert.equal(lines[0][0].color, "mdListBullet");
	assert.deepEqual(markdownLines("  3. step", 20)[0][0], { text: "  3. ", color: "mdListBullet" });
});

test("inline code and bold are styled and their markers dropped", () => {
	assert.deepEqual(markdownLines("run `npm test` for **all** specs", 40), [[
		{ text: "run ", color: "text" },
		{ text: "npm test", color: "mdCode" },
		{ text: " for ", color: "text" },
		{ text: "all", color: "text", bold: true },
		{ text: " specs", color: "text" },
	]]);
});

test("styles follow the text across a wrapped line", () => {
	const lines = markdownLines("aaa `bbb ccc` ddd", 7);
	assert.deepEqual(lines.map(text), ["aaa bbb", "ccc ddd"]);
	assert.deepEqual(lines[1].map((segment) => segment.color), ["mdCode", "text"]);
});

test("fenced code blocks are framed and keep their indentation", () => {
	const lines = markdownLines("```ts\n  const a = 1;\n\n```\nafter", 40);
	assert.deepEqual(lines.map(text), ["╭─ ts", "│   const a = 1;", "│", "╰─", "after"]);
	assert.deepEqual(lines.slice(0, 4).map((line) => line[0].color), ["mdCodeBlockBorder", "mdCodeBlockBorder", "mdCodeBlockBorder", "mdCodeBlockBorder"]);
	assert.equal(lines[1][1].color, "mdCodeBlock");
});

test("no rendered line is wider than the width", () => {
	const source = "# A long heading that wraps\n- item with `code spans` and **bold words** that go on\n```\nlong code line that must wrap too\n```";
	for (const width of [8, 12, 30]) {
		assert.ok(markdownLines(source, width).every((line) => text(line).length <= width), `width ${width}`);
	}
});

test("blank lines stay blank", () => {
	assert.deepEqual(markdownLines("a\n\nb", 10).map(text), ["a", "", "b"]);
});
