import { initLedger, openLedger, type ClaimResult, type Ledger, type Task } from "@aholbreich/tl-sdk";
import { isMissingLedger, ledgerErrorMessage, LedgerWriteFeedback } from "./ledger-feedback.js";

/** Actor for changes the developer makes directly in the Pi UI (task-3ag). */
const HUMAN_ACTOR = "human";

/** Stable actor for agent work delegated from a Pi session; resuming keeps the same session ID. */
export function agentActor(sessionId: string): string {
	return `pi:${sessionId}`;
}

export type Notify = (message: string, level: "info" | "warning" | "error") => void;

export type LedgerDiscovery =
	| { kind: "available" }
	| { kind: "absent" | "error"; message: string };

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
export class LedgerService {
	private readonly feedback = new LedgerWriteFeedback();

	/** Keep an absent ledger distinct from one that cannot safely be opened. */
	async discover(cwd: string): Promise<LedgerDiscovery> {
		try {
			await openLedger(cwd);
			return { kind: "available" };
		} catch (error) {
			return { kind: isMissingLedger(error) ? "absent" : "error", message: ledgerErrorMessage(error) };
		}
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

	/** Task details in the same layout as `tl show`. */
	async showTask(cwd: string, id: string): Promise<string> {
		return formatTask(await (await openLedger(cwd)).readTask(id));
	}

	async readTask(cwd: string, id: string): Promise<Task> {
		return (await openLedger(cwd)).readTask(id);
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
			notify(`Cannot claim ${id}: it ${CLAIM_REJECTIONS[result.reason]}. Nothing changed.`, "error");
			return false;
		});
	}

	async cancel(cwd: string, id: string, reason: string, notify: Notify): Promise<boolean> {
		return this.write(cwd, id, notify, async (ledger) => {
			await ledger.cancel(id, { actor: HUMAN_ACTOR, message: reason });
			return true;
		});
	}

	async remove(cwd: string, id: string, reason: string, notify: Notify): Promise<boolean> {
		return this.write(cwd, id, notify, async (ledger) => {
			await ledger.remove(id, { actor: HUMAN_ACTOR, reason });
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

function formatTask(task: Task): string {
	return [
		`ID: ${task.id}`, `Title: ${task.title}`, `Status: ${task.status}`, `Priority: ${task.priority}`,
		detailList("Depends On", task.depends_on), detailList("References", task.references.map(referenceLabel)),
		`Claim: ${task.claim?.actor ?? "none"}`,
		"", task.body.replace(/^\r?\n/, ""),
	].join("\n").trimEnd();
}
