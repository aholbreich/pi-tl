import assert from "node:assert/strict";
import { existsSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { openLedger } from "@aholbreich/tl-sdk";
import { createDirectoryFixture, createLedgerFixture, makeInvalidLedger, makeUnsupportedLedger } from "./ledger-fixture.mjs";
import { loadTlModule } from "./helpers.mjs";

const { activeClaimHolder, agentActor } = loadTlModule("domain/claims.ts");
const { formatTask } = loadTlModule("pi/shared/task-details.ts");
const { createLedgerPort } = loadTlModule("infrastructure/create-ledger-port.ts");

const service = createLedgerPort();

const tasks = [
	{ id: "task-zlow", title: "Polish help text", priority: "low" },
	{ id: "task-zhigh", title: "Repair deployment", priority: "high" },
	{ id: "task-ahigh", title: "Restore backups", priority: "high" },
	{ id: "task-medium", title: "Review metrics", priority: "medium" },
	{ id: "task-stale", title: "Resume expired work", priority: "high", status: "stale" },
	{ id: "task-active", title: "Current work", priority: "medium", status: "in_progress" },
	{ id: "task-done", title: "Finished prerequisite", priority: "low", status: "done" },
	{ id: "task-waiting", title: "Wait for active work", priority: "high", depends_on: ["task-active"] },
];

function ids(entries) {
	return entries.map((entry) => entry.id);
}

test("LedgerService.readInventory reads a real SDK ledger and sorts priority then ID", async (t) => {
	const fixture = await createLedgerFixture(tasks);
	t.after(fixture.cleanup);

	const result = await service.readInventory(fixture.cwd);

	assert.deepEqual(ids(result.inventory), [
		"task-ahigh", "task-stale", "task-waiting", "task-zhigh",
		"task-active", "task-medium", "task-done", "task-zlow",
	]);
	assert.deepEqual(ids(result.ready), ["task-ahigh", "task-stale", "task-zhigh", "task-medium", "task-zlow"]);
	assert.deepEqual(ids(result.stale), ["task-stale"]);
});

test("LedgerService.readInventory discovers a real SDK ledger from a child directory", async (t) => {
	const fixture = await createLedgerFixture([{ id: "task-parent", title: "Parent task", priority: "high" }], { child: true });
	t.after(fixture.cleanup);

	const result = await service.readInventory(fixture.cwd);

	assert.deepEqual(ids(result.inventory), ["task-parent"]);
	assert.deepEqual(ids(result.ready), ["task-parent"]);
});

test("LedgerService.showTask formats stable task details from the SDK", async (t) => {
	const fixture = await createLedgerFixture([
		{
			id: "task-details",
			title: "Inspect dependency details",
			priority: "high",
			depends_on: ["task-prerequisite"],
			references: ["docs/design.md"],
			description: "Explain the dependency before implementation.",
		},
		{ id: "task-prerequisite", title: "Prepare design", status: "done" },
	]);
	t.after(fixture.cleanup);

	const { task } = await service.readDetails(fixture.cwd, "task-details", true);
	const text = formatTask(task);

	assert.match(text, /^ID: task-details$/m);
	assert.match(text, /^Title: Inspect dependency details$/m);
	assert.match(text, /^Priority: high$/m);
	assert.match(text, /^Depends On:\n  - task-prerequisite$/m);
	assert.match(text, /^References:\n  - docs\/design\.md$/m);
	assert.match(text, /Explain the dependency before implementation\./);
});

test("LedgerService.showTask reports an empty dependency list explicitly", async (t) => {
	const fixture = await createLedgerFixture([{ id: "task-independent", title: "Independent task" }]);
	t.after(fixture.cleanup);

	const { task, events } = await service.readDetails(fixture.cwd, "task-independent", false);
	assert.match(formatTask(task), /^Depends On: none$/m);
	assert.deepEqual(events, []);
});

for (const [label, arrange, code] of [
	["missing", () => {}, "LEDGER_NOT_FOUND"],
	["invalid", makeInvalidLedger, "INVALID_LEDGER"],
	["unsupported", makeUnsupportedLedger, "UNSUPPORTED_LEDGER"],
]) {
	test(`LedgerService.readInventory preserves the SDK ${label} ledger error`, async (t) => {
		const fixture = createDirectoryFixture();
		t.after(fixture.cleanup);
		arrange(fixture.cwd);

		await assert.rejects(service.readInventory(fixture.cwd), { code });
	});
}

function recorder() {
	const notices = [];
	return { notices, notify: (message, level) => notices.push({ message, level }) };
}

test("LedgerService.discover tells an absent ledger from an unsupported one", async (t) => {
	const absent = createDirectoryFixture();
	const unsupported = createDirectoryFixture();
	t.after(absent.cleanup);
	t.after(unsupported.cleanup);
	makeUnsupportedLedger(unsupported.cwd);
	const ready = await createLedgerFixture([], { child: true });
	t.after(ready.cleanup);

	assert.equal((await service.discover(absent.cwd)).kind, "absent");
	assert.equal((await service.discover(unsupported.cwd)).kind, "error");
	assert.deepEqual(await service.discover(ready.cwd), { kind: "available" });
});

test("agentActor derives a stable actor from the session ID", () => {
	assert.equal(agentActor("session-7f3a"), "pi:session-7f3a");
});

test("LedgerService.init creates a real ledger exactly at the directory and refuses to adopt an existing one", async (t) => {
	const fixture = createDirectoryFixture();
	t.after(fixture.cleanup);
	const first = recorder();

	assert.equal(await service.init(fixture.cwd, first.notify), true);
	assert.ok(existsSync(join(fixture.cwd, ".tl", "config.yaml")));
	assert.deepEqual(first.notices, []);

	const second = recorder();
	assert.equal(await service.init(fixture.cwd, second.notify), false);
	assert.equal(second.notices.at(-1).level, "error");
	assert.match(second.notices.at(-1).message, /already exists/i);
});

test("LedgerService.claim records the actor on the task and reports a rejected claim without changing it", async (t) => {
	const fixture = await createLedgerFixture([{ id: "task-login" }]);
	t.after(fixture.cleanup);
	const notices = recorder();

	assert.equal(await service.claim(fixture.cwd, "task-login", "pi:session-7f3a", notices.notify), true);
	const claimed = await service.readTask(fixture.cwd, "task-login");
	assert.equal(claimed.status, "in_progress");
	assert.equal(claimed.claim.actor, "pi:session-7f3a");

	assert.equal(await service.claim(fixture.cwd, "task-login", "pi:other-session", notices.notify), false);
	const errors = notices.notices.filter(({ level }) => level === "error");
	assert.equal(errors.length, 1);
	assert.match(errors[0].message, /^Cannot claim task-login: it is actively claimed by another actor \(by pi:session-7f3a until \S+\)\. Nothing changed\.$/);
	assert.equal((await service.readTask(fixture.cwd, "task-login")).claim.actor, "pi:session-7f3a");
});

test("a failed holder lookup reports the read error as well as the claim rejection", async () => {
	const { LedgerApplication } = loadTlModule("application/ledger-application.ts");
	const backend = { open: async () => ({
		mutations: { claim: async () => ({ kind: "rejected", reason: "held_by_other" }) },
		readTask: async () => { throw new Error("read denied"); },
	}) };
	const notices = recorder();
	const application = new LedgerApplication(backend, {}, {}, {});
	assert.equal(await application.claim("/", "task-login", "agent", notices.notify), false);
	assert.deepEqual(notices.notices.map(({ level }) => level), ["warning", "error"]);
	assert.match(notices.notices[0].message, /read denied/);
	assert.match(notices.notices[1].message, /actively claimed by another actor/);
});

test("LedgerService.cancel and remove act as the human actor and keep the reason in history", async (t) => {
	const fixture = await createLedgerFixture([{ id: "task-login" }]);
	t.after(fixture.cleanup);
	const notices = recorder();
	const ledger = await openLedger(fixture.cwd);

	assert.equal(await service.cancel(fixture.cwd, "task-login", "Superseded by SSO", notices.notify), true);
	const cancelled = await ledger.readTask("task-login");
	assert.equal(cancelled.status, "cancelled");
	assert.ok(cancelled.notes.some((note) => note.actor === "human" && note.message === "Superseded by SSO"));

	assert.equal(await service.remove(fixture.cwd, "task-login", "Created by mistake", notices.notify), true);
	await assert.rejects(ledger.readTask("task-login"), { code: "TASK_NOT_FOUND" });
	const removal = (await ledger.history("task-login")).find((event) => event.event === "removed");
	assert.equal(removal?.actor, "human");
	assert.match(removal?.value ?? "", /Created by mistake/);
	assert.deepEqual(notices.notices, []);
});

test("LedgerService.cancel acts as the given actor, which lets the claim holder cancel its own task", async (t) => {
	const fixture = await createLedgerFixture([{ id: "task-login" }]);
	t.after(fixture.cleanup);
	const notices = recorder();
	const ledger = await openLedger(fixture.cwd);
	await ledger.claim("task-login", { actor: "pi:session-7f3a" });

	assert.equal(await service.cancel(fixture.cwd, "task-login", "Not needed", notices.notify), false);
	assert.equal((await ledger.readTask("task-login")).status, "in_progress");
	assert.equal(await service.cancel(fixture.cwd, "task-login", "Not needed", notices.notify, "pi:session-7f3a"), true);

	const cancelled = await ledger.readTask("task-login");
	assert.equal(cancelled.status, "cancelled");
	assert.ok(cancelled.notes.some((note) => note.actor === "pi:session-7f3a" && note.message === "Not needed"));
});

test("activeClaimHolder names the holder of an unexpired claim and nobody for expired or absent claims", () => {
	const claim = (expiresAt) => ({ status: "in_progress", claim: { actor: "pi:session-7f3a", expires_at: expiresAt } });
	const now = Date.parse("2026-01-01T00:00:00Z");

	assert.equal(activeClaimHolder(claim("2026-01-01T00:01:00Z"), now), "pi:session-7f3a");
	assert.equal(activeClaimHolder(claim("2025-12-31T23:59:00Z"), now), undefined);
	assert.equal(activeClaimHolder({ status: "open" }, now), undefined);
});

test("formatTask shows type, tags, the claim with its expiry and a pending question with its requester", () => {
	const base = { id: "task-a", title: "Task", status: "open", priority: "high", type: "bug", tags: ["auth", "ui"], depends_on: [], references: [], body: "Body" };

	const claimed = formatTask({ ...base, status: "in_progress", claim: { actor: "pi:session-7f3a", expires_at: "2099-01-01T00:00:00Z" } });
	const pending = formatTask({ ...base, status: "pending_human", pending: { question: "Which provider?", requester: "pi:session-7f3a" } });
	const bare = formatTask({ ...base, type: undefined, tags: [] });

	assert.match(claimed, /^Type: bug$/m);
	assert.match(claimed, /^Tags: auth, ui$/m);
	assert.match(claimed, /^Claim: pi:session-7f3a until 2099-01-01T00:00:00Z$/m);
	assert.match(pending, /^Claim: none$/m);
	assert.match(pending, /^Pending: Which provider\? \(asked by pi:session-7f3a\)$/m);
	assert.doesNotMatch(bare, /^(Type|Tags|Pending):/m);
});

test("LedgerService.remove refuses a task that is not cancelled and leaves it in place", async (t) => {
	const fixture = await createLedgerFixture([{ id: "task-login" }]);
	t.after(fixture.cleanup);
	const notices = recorder();

	assert.equal(await service.remove(fixture.cwd, "task-login", "Created by mistake", notices.notify), false);
	assert.equal(notices.notices.at(-1).level, "error");
	assert.equal((await service.readTask(fixture.cwd, "task-login")).status, "open");
});

test("LedgerService.cancel fails with an error for a task actively claimed by another actor and leaves it unchanged", async (t) => {
	const fixture = await createLedgerFixture([{ id: "task-active", status: "in_progress" }]);
	t.after(fixture.cleanup);
	const notices = recorder();

	assert.equal(await service.cancel(fixture.cwd, "task-active", "Not needed", notices.notify), false);

	assert.deepEqual(notices.notices.map(({ level }) => level), ["error"]);
	const task = await (await openLedger(fixture.cwd)).readTask("task-active");
	assert.equal(task.status, "in_progress");
	assert.equal(task.claim.actor, "test-suite");
	assert.deepEqual(task.notes, []);
});

test("LedgerService warns about the fallback lock once per session across two writes", async (t) => {
	const previous = process.env.TL_SDK_LOCK;
	process.env.TL_SDK_LOCK = "fallback";
	t.after(() => {
		if (previous === undefined) delete process.env.TL_SDK_LOCK;
		else process.env.TL_SDK_LOCK = previous;
	});
	const fixture = await createLedgerFixture([{ id: "task-one" }, { id: "task-two" }]);
	t.after(fixture.cleanup);
	const notices = recorder();
	const session = createLedgerPort();

	assert.equal(await session.claim(fixture.cwd, "task-one", "pi:session-7f3a", notices.notify), true);
	assert.equal(await session.claim(fixture.cwd, "task-two", "pi:session-7f3a", notices.notify), true);

	const warnings = notices.notices.filter(({ level }) => level === "warning");
	assert.equal(warnings.length, 1);
	assert.match(warnings[0].message, /avoid concurrent writes.*CLI/);
	assert.equal((await session.readTask(fixture.cwd, "task-two")).status, "in_progress");
});

test("LedgerService.ledgerDir finds the parent ledger the SDK would open", async (t) => {
	const fixture = await createLedgerFixture([], { child: true });
	t.after(fixture.cleanup);
	const service = createLedgerPort();
	assert.equal(await service.ledgerDir(fixture.cwd), join(realpathSync(fixture.root), ".tl"));
	assert.equal(await service.ledgerDir(tmpdir()), undefined);
});

test("LedgerService.watch reports a burst of ledger changes once and stops cleanly", async (t) => {
	const fixture = await createLedgerFixture([{ id: "task-a01" }, { id: "task-a02" }]);
	t.after(fixture.cleanup);
	const service = createLedgerPort();
	let calls = 0;
	const stop = service.watch(await service.ledgerDir(fixture.cwd), () => calls++, assert.fail, 50);
	assert.equal(typeof stop, "function");
	const ledger = await openLedger(fixture.cwd);
	await ledger.claim("task-a01", { actor: "terminal:alice" });
	await ledger.claim("task-a02", { actor: "terminal:alice" });
	await new Promise((resolve) => setTimeout(resolve, 300));
	assert.equal(calls, 1);
	stop();
	await ledger.release("task-a01", { actor: "terminal:alice" });
	await new Promise((resolve) => setTimeout(resolve, 300));
	assert.equal(calls, 1);
});

test("under Bun the native lock addon is avoided unless the user chose a lock mode", () => {
	const { avoidNativeLockUnderBun } = loadTlModule("infrastructure/sdk-adapter.ts");
	const env = {};
	assert.equal(avoidNativeLockUnderBun({ node: "26.3.0", bun: "1.4.4" }, env), true);
	assert.equal(env.TL_SDK_LOCK, "fallback");
	const chosen = { TL_SDK_LOCK: "native" };
	assert.equal(avoidNativeLockUnderBun({ bun: "1.4.4" }, chosen), false);
	assert.equal(chosen.TL_SDK_LOCK, "native");
	const node = {};
	assert.equal(avoidNativeLockUnderBun({ node: "26.13.1" }, node), false);
	assert.deepEqual(node, {});
});
