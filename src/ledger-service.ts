import { initLedger, openLedger, type ClaimResult, type Ledger, type LedgerEvent, type Task } from "@aholbreich/tl-sdk";
import { watch, type FSWatcher } from "node:fs";
import { realpath, stat } from "node:fs/promises";
import { dirname, join } from "node:path";
import { isMissingLedger, ledgerErrorMessage, LedgerWriteFeedback } from "./ledger-feedback.js";

/** Actor for changes the developer makes directly in the Pi UI (task-3ag). */
export const HUMAN_ACTOR = "human";

/** Stable actor for agent work delegated from a Pi session; resuming keeps the same session ID. */
export function agentActor(sessionId: string): string {
	return `pi:${sessionId}`;
}

export type Notify = (message: string, level: "info" | "warning" | "error") => void;

export type { Ledger, LedgerEvent, Priority, Task } from "@aholbreich/tl-sdk";

/** One SDK write in a multi-step change; `describe` names it in reports. */
export type WriteStep = { describe: string; run: (ledger: Ledger) => Promise<unknown> };

/** Which steps of a multi-step change happened; steps after a failure are never attempted. */
export type StepReport = { done: string[]; failed?: { step: string; message: string }; warnings: string[] };

export type LedgerDiscovery =
	| { kind: "available" }
	| { kind: "absent" | "error"; message: string };

const WATCH_DEBOUNCE_MS = 250;

const PRIORITY_RANK = { high: 0, medium: 1, low: 2 };

const CLAIM_REJECTIONS: Record<Extract<ClaimResult, { kind: "rejected" }>["reason"], string> = {
	held_by_other: "is actively claimed by another actor",
	status: "is no longer open",
	dependencies: "has unfinished dependencies",
};

/**
 * The only way pi-tl reaches the task ledger: one instance per Pi session,
 * shared by the board, summary, commands and agent tools.
 *
 * Reads discover the nearest ledger on every call, so a ledger created or
 * changed elsewhere is picked up. Writes take an explicit actor, never retry,
 * and warn once per session when only the weaker fallback lock is available.
 */
/**
 * Pi ships as a Bun binary. Bun loads the SDK's prebuilt native lock addon
 * but lacks the V8 symbols it calls, so the first lock attempt kills the
 * whole process; that cannot be caught. Under Bun, default to the SDK's
 * fallback lock unless the user chose a lock mode. The SDK then warns that
 * the CLI is not excluded, and pi-tl shows that warning once per session.
 * Returns whether it changed the environment.
 * @testonly
 */
export function avoidNativeLockUnderBun(versions: NodeJS.ProcessVersions = process.versions, env: NodeJS.ProcessEnv = process.env): boolean {
	if (!("bun" in versions) || env["TL_SDK_LOCK"]) return false;
	env["TL_SDK_LOCK"] = "fallback";
	return true;
}

export class LedgerService {
	private readonly feedback = new LedgerWriteFeedback();

	constructor() {
		avoidNativeLockUnderBun();
	}

	/** Keep an absent ledger distinct from one that cannot safely be opened. */
	async discover(cwd: string): Promise<LedgerDiscovery> {
		try {
			await openLedger(cwd);
			return { kind: "available" };
		} catch (error) {
			return { kind: isMissingLedger(error) ? "absent" : "error", message: ledgerErrorMessage(error) };
		}
	}

	/**
	 * The `.tl` directory reads from cwd would use (the nearest one in cwd or a
	 * parent), or undefined when there is none.
	 */
	async ledgerDir(cwd: string): Promise<string | undefined> {
		return findLedgerDir(cwd);
	}

	/**
	 * Call `onChange` (debounced) when the ledger in `dir` changes on disk,
	 * including changes by other programs. Returns a stop function, or undefined
	 * when the platform cannot watch it; callers then rely on their other refresh points.
	 */
	watch(dir: string, onChange: () => void, debounceMs = WATCH_DEBOUNCE_MS): (() => void) | undefined {
		let timer: ReturnType<typeof setTimeout> | undefined;
		const fire = () => {
			clearTimeout(timer);
			timer = setTimeout(onChange, debounceMs);
		};
		const watchers: FSWatcher[] = [];
		try {
			// tasks/ holds every task document; the ledger root holds the config and the event journal.
			for (const path of [join(dir, "tasks"), dir]) {
				const watcher = watch(path, { persistent: false }, fire);
				watcher.on("error", () => watcher.close());
				watchers.push(watcher);
			}
		} catch {
			for (const watcher of watchers) watcher.close();
			return undefined;
		}
		return () => {
			clearTimeout(timer);
			for (const watcher of watchers) watcher.close();
		};
	}

	/** Inventory and ready work for the passive summary; no expired-claim scan needed. */
	async readSummary(cwd: string) {
		return inventoryAndReady(await openLedger(cwd));
	}

	/** Inventory, ready and expired work for the board. */
	async readInventory(cwd: string) {
		const ledger = await openLedger(cwd);
		const [tasks, stale] = await Promise.all([inventoryAndReady(ledger), ledger.expired()]);
		stale.sort(byPriorityThenId);
		return { ...tasks, stale };
	}

	/** Task details (see formatTask) followed by the task's event history. */
	async showTask(cwd: string, id: string): Promise<string> {
		const ledger = await openLedger(cwd);
		const [task, events] = await Promise.all([ledger.readTask(id), ledger.history(id)]);
		return `${formatTask(task)}\n\n${formatHistory(events)}`;
	}

	async readTask(cwd: string, id: string): Promise<Task> {
		return (await openLedger(cwd)).readTask(id);
	}

	/** Typed read-only access for agent tools; never writes. */
	async read<T>(cwd: string, query: (ledger: Ledger) => Promise<T>): Promise<T> {
		return query(await openLedger(cwd));
	}

	/**
	 * Run SDK writes in order and stop at the first failure. Each step is a
	 * separate ledger write: completed steps stay done and are never retried.
	 */
	async writeSteps(cwd: string, id: string | undefined, steps: WriteStep[]): Promise<StepReport> {
		const report: StepReport = { done: [], warnings: [] };
		let ledger: Ledger;
		try {
			ledger = await openLedger(cwd);
		} catch (error) {
			report.failed = { step: steps[0]?.describe ?? "open ledger", message: ledgerErrorMessage(error) };
			return report;
		}
		for (const step of steps) {
			try {
				await this.feedback.run(ledger, id, (message) => report.warnings.push(message), () => step.run(ledger));
				report.done.push(step.describe);
			} catch (error) {
				report.failed = { step: step.describe, message: ledgerErrorMessage(error) };
				break;
			}
		}
		return report;
	}

	/** Create `.tl/` exactly at cwd; an existing ledger is never adopted or repaired. */
	async init(cwd: string, notify: Notify): Promise<boolean> {
		try {
			await initLedger(cwd);
			return true;
		} catch (error) {
			notify(`Initialization failed. ${ledgerErrorMessage(error)}`, "error");
			return false;
		}
	}

	async claim(cwd: string, id: string, actor: string, notify: Notify): Promise<boolean> {
		return this.write(cwd, id, notify, async (ledger) => {
			const result = await ledger.claim(id, { actor });
			if (result.kind !== "rejected") return true;
			// ClaimResult names no holder; read it so the caller knows whom to ask.
			const holder = result.reason === "held_by_other" ? claimHolder(await ledger.readTask(id).catch(() => undefined)) : "";
			notify(`Cannot claim ${id}: it ${CLAIM_REJECTIONS[result.reason]}${holder}. Nothing changed.`, "error");
			return false;
		});
	}

	/** Cancel as `actor`: `human`, or this session's agent actor when the session holds the claim. */
	async cancel(cwd: string, id: string, reason: string, notify: Notify, actor = HUMAN_ACTOR): Promise<boolean> {
		return this.changeAs(actor, cwd, id, notify, (ledger, by) => ledger.cancel(id, { actor: by, message: reason }));
	}

	async remove(cwd: string, id: string, reason: string, notify: Notify): Promise<boolean> {
		return this.changeAs(HUMAN_ACTOR, cwd, id, notify, (ledger, actor) => ledger.remove(id, { actor, reason }));
	}

	/** One UI change recorded as `actor`; claim-guarded changes need the claim holder (see claimOwner). */
	async changeAs(actor: string, cwd: string, id: string, notify: Notify, change: (ledger: Ledger, actor: string) => Promise<unknown>): Promise<boolean> {
		return this.write(cwd, id, notify, async (ledger) => {
			await change(ledger, actor);
			return true;
		});
	}

	private async write(cwd: string, id: string, notify: Notify, change: (ledger: Ledger) => Promise<boolean>): Promise<boolean> {
		try {
			const ledger = await openLedger(cwd);
			return await this.feedback.run(ledger, id, (message) => notify(message, "warning"), () => change(ledger));
		} catch (error) {
			notify(ledgerErrorMessage(error), "error");
			return false;
		}
	}
}

function byPriorityThenId(a: Task, b: Task): number {
	const rank = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
	if (rank !== 0 || a.id === b.id) return rank;
	return a.id < b.id ? -1 : 1;
}

async function inventoryAndReady(ledger: Ledger) {
	const [inventory, ready] = await Promise.all([ledger.list(), ledger.ready()]);
	inventory.sort(byPriorityThenId);
	ready.sort(byPriorityThenId);
	return { inventory, ready };
}

function detailList(label: string, values: readonly string[] = []): string {
	if (!values.length) return `${label}: none`;
	return [`${label}:`, ...values.map(value => `  - ${value}`)].join("\n");
}

function referenceLabel(ref: string): string {
	return ref.endsWith(".feature") && !/^[a-z][a-z0-9+.\-]*:\/\//i.test(ref) ? `${ref} (spec)` : ref;
}

/** A task's events, oldest first, as a Markdown section. */
export function formatHistory(events: readonly LedgerEvent[]): string {
	const lines = events.map((event) => {
		const by = event.actor ? " by " + event.actor : "";
		const value = event.value ? ": " + event.value : "";
		return `- ${event.time} ${event.event}${by}${value}`;
	});
	return `## History\n\n${lines.join("\n") || "none"}`;
}

/** Task details modelled on `tl show`, plus type, tags, claim expiry and any pending question. */
export function formatTask(task: Task): string {
	const until = task.claim?.expires_at ? " until " + task.claim.expires_at : "";
	const claim = task.claim?.actor ? task.claim.actor + until : "none";
	return [
		`ID: ${task.id}`, `Title: ${task.title}`, `Status: ${task.status}`, `Priority: ${task.priority}`,
		...(task.type ? [`Type: ${task.type}`] : []),
		...(task.tags?.length ? [`Tags: ${task.tags.join(", ")}`] : []),
		detailList("Depends On", task.depends_on), detailList("References", task.references.map(referenceLabel)),
		`Claim: ${claim}`,
		...(task.pending ? [`Pending: ${task.pending.question} (asked by ${task.pending.requester})`] : []),
		"", task.body.replace(/^\r?\n/, ""),
	].join("\n").trimEnd();
}

/** Who holds an unexpired claim on the task, if anyone. */
export function activeClaimHolder(task: Task, now = Date.now()): string | undefined {
	const { actor, expires_at: expiresAt } = task.claim ?? {};
	if (!actor || task.status !== "in_progress") return undefined;
	return expiresAt && Date.parse(expiresAt) <= now ? undefined : actor;
}

function claimHolder(task: Task | undefined): string {
	const actor = task && activeClaimHolder(task);
	return actor ? ` (by ${actor} until ${task.claim?.expires_at ?? "further notice"})` : "";
}

/** The `.tl` directory the SDK would open from cwd: the nearest one in cwd or a parent. */
async function findLedgerDir(cwd: string): Promise<string | undefined> {
	let dir: string;
	try {
		dir = await realpath(cwd);
	} catch {
		return undefined;
	}
	for (;;) {
		const candidate = join(dir, ".tl");
		if (await stat(candidate).then((entry) => entry.isDirectory(), () => false)) return candidate;
		const parent = dirname(dir);
		if (parent === dir) return undefined;
		dir = parent;
	}
}
