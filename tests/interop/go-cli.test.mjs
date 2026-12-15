// Interoperability with the Go tl CLI: run with `npm run test:interop` and `tl` on PATH.
// Not part of `npm test`, because the extension itself never needs the CLI.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { loadTlModule } from "../helpers.mjs";

const SESSION = "interop";
const ACTOR = `pi:${SESSION}`;

function cli(cwd, ...args) {
	return execFileSync("tl", ["--color", "never", ...args], { cwd, encoding: "utf8" });
}

function cliJson(cwd, ...args) {
	return JSON.parse(cli(cwd, ...args, "--json"));
}

function registerExtension() {
	const tools = new Map();
	const commands = new Map();
	loadTlModule("index.ts").default({
		on: () => {},
		registerTool: (tool) => tools.set(tool.name, tool),
		registerCommand: (name, command) => commands.set(name, command),
		registerShortcut: () => {},
		exec: () => assert.fail("the extension must not run the CLI"),
	});
	return { tools, commands };
}

const registerTools = () => registerExtension().tools;

test("a CLI-created ledger and the extension's tools can work on the same tasks", async (t) => {
	const cwd = mkdtempSync(join(tmpdir(), "pi-tl-interop-"));
	t.after(() => rmSync(cwd, { recursive: true, force: true }));
	cli(cwd, "init");
	const first = cliJson(cwd, "create", "--title", "Add SSO configuration", "--priority", "high").id;

	const tools = registerTools();
	const ctx = { cwd, sessionManager: { getSessionId: () => SESSION } };
	const call = async (name, params) => {
		const result = await tools.get(name).execute("interop", params, undefined, undefined, ctx);
		assert.ok(!result.isError, `${name}: ${result.content[0].text}`);
		return result;
	};

	assert.deepEqual((await call("tl_find", {})).details.ids, [first]);
	await call("tl_claim", { id: first });
	await call("tl_update", { id: first, note: "Configured the provider", status: "done" });
	const [second] = (await call("tl_create", { tasks: [{ title: "Switch login to SSO", tags: ["auth"], depends_on: [first] }] })).details.created;

	const shown = cliJson(cwd, "show", first);
	assert.equal(shown.status, "done");
	const events = cliJson(cwd, "history", first).map((event) => `${event.event} ${event.actor}`);
	assert.deepEqual(events.slice(1), [`claimed ${ACTOR}`, `note_added ${ACTOR}`, `closed ${ACTOR}`]);
	assert.deepEqual(cliJson(cwd, "ready").map((task) => task.id), [second]);
	assert.deepEqual(cliJson(cwd, "doctor"), []);

	cli(cwd, "claim", second, "--actor", "terminal:alice");
	const rejected = await tools.get("tl_claim").execute("interop", { id: second }, undefined, undefined, ctx);
	assert.equal(rejected.isError, true);
	assert.match(rejected.content[0].text, /actively claimed by another actor/);
});

test("a ledger the extension initialized passes tl doctor and works with CLI-created tasks", async (t) => {
	const cwd = mkdtempSync(join(tmpdir(), "pi-tl-interop-init-"));
	t.after(() => rmSync(cwd, { recursive: true, force: true }));
	const { tools, commands } = registerExtension();
	const notices = [];
	const ctx = {
		cwd, hasUI: true, mode: "tui", signal: undefined, sessionManager: { getSessionId: () => SESSION },
		ui: { custom: async () => {}, setStatus() {}, setWidget() {}, theme: { fg: (_, t) => t }, confirm: async () => true, notify: (message, level) => notices.push({ message, level }) },
	};

	await commands.get("tl-board").handler("", ctx);

	assert.deepEqual(notices.map(({ level }) => level), ["info"], JSON.stringify(notices));
	assert.deepEqual(cliJson(cwd, "doctor"), []);
	const created = cliJson(cwd, "create", "--title", "Add SSO configuration", "--priority", "high").id;
	const found = await tools.get("tl_find").execute("interop", {}, undefined, undefined, ctx);
	assert.deepEqual(found.details.ids, [created]);
	cli(cwd, "claim", created, "--actor", "terminal:alice");
	assert.equal(cliJson(cwd, "show", created).status, "in_progress");
	assert.deepEqual(cliJson(cwd, "doctor"), []);
});
