import assert from "node:assert/strict";
import { test } from "node:test";
import { openLedger } from "@aholbreich/tl-sdk";
import { captureDriver } from "./capture-fixture.mjs";
import { createInitFixture } from "./init-fixture.mjs";

const enter = "\r", esc = "\x1b", tab = "\t";
async function setup(t, options = {}) {
	const f = createInitFixture();
	t.after(f.cleanup);
	await f.makeParentLedger();
	return { f, store: await openLedger(f.cwd), ...captureDriver(f, options) };
}

test("manual entry from a populated board selects the new human task even below the fold", async t => {
	const { store, play, screens, tasks, calls } = await setup(t);
	for (let i = 0; i < 10; i++) await store.create({ title: `Prior ${i}`, priority: "high", actor: "human" });
	await play("n", "Fix login" + enter);
	const task = (await tasks()).find(item => item.title === "Fix login");
	assert.ok(task);
	assert.ok(screens.at(-1).includes(`Task Ledger Board - ${task.id}`));
	assert.match(screens.at(-1), /Fix login/);
	assert.equal((await store.history(task.id))[0].actor, "human");
	assert.deepEqual(calls, []);
});

test("n in details references the original without blocking the new task", async t => {
	const { store, play, tasks } = await setup(t);
	const parent = await store.create({ title: "Fix login", actor: "human" });
	await play([enter, "n"], "Document login" + enter);
	const child = (await tasks()).find(item => item.title === "Document login");
	assert.deepEqual(child.references, [parent.id]);
	assert.deepEqual(child.depends_on ?? [], []);
});

test("blank Tab uses only visible dialogue and saves a reviewed batch without trusting model fields", async t => {
	const { store, play, tasks, calls, f } = await setup(t, {
		branch: [
			{ type: "message", message: { role: "user", content: "Investigate latency" } },
			{ type: "message", message: { role: "toolResult", content: "secret" } },
			{ type: "message", message: { role: "assistant", content: [{ type: "thinking", thinking: "private" }, { type: "text", text: "Start with login" }] } },
		],
		drafts: [{ title: "Measure latency", priority: "high", actor: "agent", references: ["unknown"], depends_on: ["unknown"] }, { title: "Document login" }],
	});
	await play("n", tab, enter);
	assert.equal(calls.length, 1);
	assert.match(calls[0].messages[0].content, /Investigate latency.*Start with login/);
	assert.doesNotMatch(calls[0].messages[0].content, /secret|private/);
	const created = await tasks();
	assert.equal(created.length, 2);
	assert.equal(created[0].priority, "high");
	assert.deepEqual(created[0].references, []);
	assert.deepEqual(created[0].depends_on ?? [], []);
	assert.equal((await store.history(created[0].id))[0].actor, "human");
	assert.deepEqual(f.messages, []);
});

test("duplicate is unchecked until explicitly approved as a note", async t => {
	const { store, play, screens, tasks } = await setup(t, { drafts: [{ title: "Fix login", description: "Check OAuth" }] });
	const parent = await store.create({ title: "Fix login", actor: "human" });
	await play("n", "login" + tab, [enter, "m", enter]);
	assert.match(screens[3], /\[skip\].*Fix login/);
	assert.match(screens[3], /Similar:/);
	assert.equal((await tasks()).length, 1);
	assert.match((await store.readTask(parent.id)).body, /Check OAuth/);
});

test("the current task supplies context and duplicate follow-ups reference it once", async t => {
	const options = {};
	const { store, play, calls, tasks } = await setup(t, options);
	const parent = await store.create({ title: "Login", description: "Support OAuth", actor: "human" });
	options.drafts = [{ title: "OAuth docs", similarId: parent.id }];
	await play([enter, "n"], tab, "f" + enter);
	assert.match(calls[0].messages[0].content, /Support OAuth/);
	assert.deepEqual((await tasks()).find(task => task.title === "OAuth docs").references, [parent.id]);
});

test("retry and editing are drafts until approved", async t => {
	const { f, play, tasks, calls, screens } = await setup(t, { drafts: [{ title: "Login" }] });
	f.ctx.ui.editor = async (_, text) => text.replace("Login", "Fix login");
	await play("n", "login" + tab, tab, "e", enter);
	assert.equal(calls.length, 2);
	assert.match(screens.at(-2), /Fix login/);
	assert.deepEqual((await tasks()).map(task => task.title), ["Fix login"]);
});

test("back from AI preview keeps the original idea; cancelling writes nothing", async t => {
	const { play, tasks, screens } = await setup(t, { drafts: [{ title: "Login" }] });
	await play("n", "rough idea" + tab, esc, esc);
	assert.match(screens.at(-2), /rough idea/);
	assert.deepEqual(await tasks(), []);
});

test("provider errors or malformed JSON leave manual capture available", async t => {
	const { play, tasks, f } = await setup(t, { complete: async () => ({ content: [{ type: "text", text: "not json" }] }) });
	await play("n", "Keep original" + tab, enter);
	assert.ok(f.notifications.some(({ level }) => level === "error"));
	assert.deepEqual((await tasks()).map(item => item.title), ["Keep original"]);
});

test("Esc cancels the model request without waiting for it to finish", async t => {
	let request;
	const { play, tasks } = await setup(t, { cancel: true, complete: async (_, { signal }) => {
		request = signal;
		return new Promise(() => {});
	} });
	await play("n", "Fix docs" + tab, esc);
	assert.ok(request.aborted);
	assert.deepEqual(await tasks(), []);
});
