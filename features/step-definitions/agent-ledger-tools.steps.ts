import { After, Given, Then, When, type DataTable } from "@cucumber/cucumber";
import { openLedger, type Ledger, type Task } from "@aholbreich/tl-sdk";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import assert from "node:assert/strict";
import { appendFileSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import taskLedgerExtension from "../../src/index.js";
import { createLedgerFixture } from "../../tests/ledger-fixture.mjs";

const SESSION_ACTOR = "pi:session-7f3a";

type ToolResult = { content: Array<{ type: "text"; text: string }>; details: Record<string, unknown>; isError?: boolean };
type Tool = { execute(id: string, params: unknown, signal: undefined, onUpdate: undefined, ctx: unknown): Promise<ToolResult> };
type FixtureTask = { id: string; priority?: string; description?: string };
type Setup = (ledger: Ledger, cwd: string) => Promise<unknown>;

interface AgentToolsWorld {
	agentTools?: {
		tasks: FixtureTask[];
		setup: Setup[];
		cliUnavailable: boolean;
		pathBefore?: string;
		emptyPath?: string;
		started?: {
			cwd: string;
			cleanup: () => void;
			tools: Map<string, Tool>;
			cliCalls: string[];
			snapshot: Map<string, string>;
		};
		result?: ToolResult;
	};
}

function state(world: AgentToolsWorld) {
	world.agentTools ??= { tasks: [], setup: [], cliUnavailable: false };
	return world.agentTools;
}

/** Snapshot of every file under .tl, to prove that reads change nothing. */
function snapshotLedger(root: string): Map<string, string> {
	const files = new Map<string, string>();
	const walk = (dir: string) => {
		for (const name of readdirSync(dir)) {
			const path = join(dir, name);
			if (statSync(path).isDirectory()) walk(path);
			else files.set(path, readFileSync(path, "utf8"));
		}
	};
	walk(join(root, ".tl"));
	return files;
}

/** Create the temp ledger, apply queued setup through the SDK, register the extension and snapshot the ledger. */
async function start(world: AgentToolsWorld) {
	const s = state(world);
	if (s.started) return s.started;
	const fixture = await createLedgerFixture(s.tasks.map((task) => ({ ...task, title: `${task.id} title` })));
	const ledger = await openLedger(fixture.cwd);
	for (const setup of s.setup) await setup(ledger, fixture.cwd);

	const tools = new Map<string, Tool>();
	const cliCalls: string[] = [];
	const pi = {
		on: () => {},
		registerTool: (tool: Tool & { name: string }) => tools.set(tool.name, tool),
		registerCommand: () => {},
		registerShortcut: () => {},
		exec: async (command: string, args: string[]) => {
			cliCalls.push([command, ...args].join(" "));
			throw new Error("spawn tl ENOENT");
		},
	};
	taskLedgerExtension(pi as unknown as ExtensionAPI);
	s.started = { cwd: fixture.cwd, cleanup: fixture.cleanup, tools, cliCalls, snapshot: snapshotLedger(fixture.cwd) };
	return s.started;
}

async function callTool(world: AgentToolsWorld, name: string, params: unknown) {
	const started = await start(world);
	const tool = started.tools.get(name);
	assert.ok(tool, `tool ${name} is registered`);
	const ctx = { cwd: started.cwd, sessionManager: { getSessionId: () => "session-7f3a" } } as unknown as ExtensionContext;
	state(world).result = await tool.execute("call", params, undefined, undefined, ctx);
}

function resultText(world: AgentToolsWorld): string {
	const result = state(world).result;
	assert.ok(result, "the agent called a tool");
	return result.content.map((part) => part.text).join("\n");
}

async function sdk(world: AgentToolsWorld) {
	return openLedger((await start(world)).cwd);
}

/** Scenarios name tasks by ID, or by title for tasks the agent created. */
async function findTask(world: AgentToolsWorld, idOrTitle: string): Promise<Task> {
	const ledger = await sdk(world);
	const task = (await ledger.list()).find((candidate) => candidate.id === idOrTitle || candidate.title === idOrTitle);
	assert.ok(task, `task ${idOrTitle} exists`);
	return ledger.readTask(task.id);
}

function queueTask(world: AgentToolsWorld, task: FixtureTask, setup?: Setup) {
	const s = state(world);
	s.tasks.push(task);
	if (setup) s.setup.push(setup);
}

Given("the ledger contains the ready tasks {string} with priority {string} and {string} with priority {string}",
	function (this: AgentToolsWorld, first: string, firstPriority: string, second: string, secondPriority: string) {
		queueTask(this, { id: first, priority: firstPriority });
		queueTask(this, { id: second, priority: secondPriority });
	});

Given("the ledger contains the ready task {string}", function (this: AgentToolsWorld, id: string) {
	queueTask(this, { id });
});

Given("the ledger contains the ready task {string} with a note {string}", function (this: AgentToolsWorld, id: string, note: string) {
	// Fixture task files carry no history, so record the creation event a real ledger would hold.
	queueTask(this, { id }, async (ledger, cwd) => {
		const event = { time: "2025-01-01T00:00:00Z", event: "created", task_id: id, actor: "test-suite" };
		appendFileSync(join(cwd, ".tl", "events.jsonl"), `${JSON.stringify(event)}\n`);
		await ledger.appendNote(id, { actor: "test-suite", message: note });
	});
});

Given("the ledger contains the open tasks {string} and {string}", function (this: AgentToolsWorld, first: string, second: string) {
	queueTask(this, { id: first });
	queueTask(this, { id: second });
});

Given("{string} is actively claimed by {string}", function (this: AgentToolsWorld, id: string, actor: string) {
	queueTask(this, { id }, (ledger) => ledger.claim(id, { actor }));
});

Given("the agent has claimed {string}", function (this: AgentToolsWorld, id: string) {
	queueTask(this, { id }, (ledger) => ledger.claim(id, { actor: SESSION_ACTOR }));
});

Given("an empty ledger", async function (this: AgentToolsWorld) {
	await start(this);
});

Given("the tl CLI is not on the PATH", function (this: AgentToolsWorld) {
	const s = state(this);
	s.cliUnavailable = true;
	s.pathBefore = process.env.PATH;
	s.emptyPath = mkdtempSync(join(tmpdir(), "pi-tl-no-cli-"));
	process.env.PATH = s.emptyPath;
});

When("the agent looks for ready work", async function (this: AgentToolsWorld) {
	await callTool(this, "tl_find", {});
});

When("the agent reads {string} including its history", async function (this: AgentToolsWorld, id: string) {
	await callTool(this, "tl_task", { id, history: true });
});

When("the agent claims {string}", async function (this: AgentToolsWorld, id: string) {
	await callTool(this, "tl_claim", { id });
});

When("the agent closes {string} with the note {string}", async function (this: AgentToolsWorld, id: string, note: string) {
	await callTool(this, "tl_update", { id, note, status: "done" });
});

When("the agent asks {string} about {string}", async function (this: AgentToolsWorld, question: string, id: string) {
	await callTool(this, "tl_update", { id, status: "pending_human", reason: question });
});

When("the agent creates the approved tasks:", async function (this: AgentToolsWorld, table: DataTable) {
	const tasks = table.hashes().map((row) => ({
		title: row.title,
		tags: row.tags ? row.tags.split(",").map((tag) => tag.trim()) : [],
		...(row["depends-on"] ? { depends_on: [row["depends-on"]] } : {}),
	}));
	await callTool(this, "tl_create", { tasks });
});

When("the agent creates an approved batch whose second task has an empty title", async function (this: AgentToolsWorld) {
	await callTool(this, "tl_create", { tasks: [{ title: "Add SSO configuration" }, { title: "" }] });
});

When("the agent raises {string} to priority {string} and makes it depend on {string}",
	async function (this: AgentToolsWorld, id: string, priority: string, target: string) {
		await callTool(this, "tl_refine", { id, priority, addDependsOn: [target] });
	});

Then("the agent sees {string} before {string}", function (this: AgentToolsWorld, first: string, second: string) {
	const text = resultText(this);
	assert.ok(text.includes(first) && text.includes(second), text);
	assert.ok(text.indexOf(first) < text.indexOf(second), text);
});

Then("the ledger files are unchanged", async function (this: AgentToolsWorld) {
	const started = await start(this);
	assert.deepEqual(snapshotLedger(started.cwd), started.snapshot);
});

Then("the agent sees the note {string}", function (this: AgentToolsWorld, note: string) {
	assert.ok(resultText(this).includes(note), resultText(this));
});

Then("the agent sees the {string} event of {string}", function (this: AgentToolsWorld, event: string, id: string) {
	const text = resultText(this);
	assert.ok(text.includes(id), text);
	assert.match(text, new RegExp(`^- \\S+ ${event}\\b`, "m"));
});

Then("{string} is in progress and claimed by {string}", async function (this: AgentToolsWorld, id: string, actor: string) {
	const task = await findTask(this, id);
	assert.equal(task.status, "in_progress");
	assert.equal(task.claim?.actor, actor);
});

Then("the agent is told that {string} is claimed by another actor", function (this: AgentToolsWorld, id: string) {
	const text = resultText(this);
	assert.equal(state(this).result?.isError, true);
	assert.match(text, new RegExp(`${id}.*claimed by another actor`, "i"));
	assert.match(text, new RegExp(`do not start ${id}`, "i"));
});

Then("{string} is still claimed by {string}", async function (this: AgentToolsWorld, id: string, actor: string) {
	assert.equal((await findTask(this, id)).claim?.actor, actor);
});

Then("{string} is done", async function (this: AgentToolsWorld, id: string) {
	assert.equal((await findTask(this, id)).status, "done");
});

Then("{string} has the note {string} by {string}", async function (this: AgentToolsWorld, id: string, message: string, actor: string) {
	const task = await findTask(this, id);
	assert.equal(task.notes.filter((note) => note.actor === actor && note.message === message).length, 1);
});

Then("{string} is pending a human answer to {string}", async function (this: AgentToolsWorld, id: string, question: string) {
	const task = await findTask(this, id);
	assert.equal(task.status, "pending_human");
	assert.equal(task.pending?.question, question);
});

Then("two open tasks exist with their tags", async function (this: AgentToolsWorld) {
	const tasks = await (await sdk(this)).list();
	assert.equal(tasks.length, 2);
	assert.ok(tasks.every((task) => task.status === "open"));
	assert.deepEqual(tasks.find((task) => task.title === "Add SSO configuration")?.tags, ["auth"]);
	assert.deepEqual(tasks.find((task) => task.title === "Switch login to SSO")?.tags, ["auth", "ui"]);
});

Then("{string} depends on {string}", async function (this: AgentToolsWorld, id: string, target: string) {
	const dependency = await findTask(this, target);
	assert.deepEqual((await findTask(this, id)).depends_on, [dependency.id]);
});

Then("the agent is told the first task was created with its ID", async function (this: AgentToolsWorld) {
	const [created] = await (await sdk(this)).list();
	assert.ok(created);
	assert.match(resultText(this), new RegExp(`#1 Add SSO configuration: ${created.id} created`));
});

Then("the agent is told the second task failed and why", function (this: AgentToolsWorld) {
	assert.equal(state(this).result?.isError, true);
	assert.match(resultText(this), /#2 .*: not created\. .*nonblank/i);
	assert.match(resultText(this), /do not recreate/i);
});

Then("exactly one task exists", async function (this: AgentToolsWorld) {
	assert.equal((await (await sdk(this)).list()).length, 1);
});

Then("{string} has priority {string}", async function (this: AgentToolsWorld, id: string, priority: string) {
	assert.equal((await findTask(this, id)).priority, priority);
});

After({ tags: "@agent-tools" }, function (this: AgentToolsWorld) {
	const s = this.agentTools;
	if (!s) return;
	if (s.cliUnavailable) {
		if (s.pathBefore === undefined) delete process.env.PATH;
		else process.env.PATH = s.pathBefore;
		if (s.emptyPath) rmSync(s.emptyPath, { recursive: true, force: true });
	}
	s.started?.cleanup();
	assert.deepEqual(s.started?.cliCalls ?? [], [], "agent tools must not invoke pi.exec");
});
