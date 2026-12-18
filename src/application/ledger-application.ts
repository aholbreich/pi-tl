import { activeClaimHolder, HUMAN_ACTOR } from "../domain/claims.js";
import { byPriorityThenId, hasPendingQuestion, type Task } from "../domain/task.js";
import type { Clock, LedgerBackend, LedgerReader, LedgerSession } from "./ledger-backend.js";
import { ledgerErrorMessage } from "./ledger-errors.js";
import type { ClaimResult, Ledger, LedgerChangeSource, LedgerDiscoveryPort, LedgerPort, Notify, StepReport, WriteStep } from "./ledger-port.js";

const CLAIM_REJECTIONS: Record<Extract<ClaimResult, { kind: "rejected" }>["reason"], string> = {
	held_by_other: "is actively claimed by another actor",
	status: "is no longer open",
	dependencies: "has unfinished dependencies",
};

/** Ordered application writes never replay completed steps after a failure. */
export class LedgerApplication implements LedgerPort {
	constructor(
		private readonly backend: LedgerBackend,
		private readonly discovery: LedgerDiscoveryPort,
		private readonly changes: LedgerChangeSource,
		private readonly clock: Clock,
	) {}

	discover(cwd: string) { return this.discovery.discover(cwd); }
	ledgerDir(cwd: string) { return this.discovery.ledgerDir(cwd); }
	watch(...args: Parameters<LedgerChangeSource["watch"]>) { return this.changes.watch(...args); }

	private open(cwd: string) { return this.backend.open(cwd, () => {}); }

	private claimHolder(task: Task | undefined): string {
		const actor = task && activeClaimHolder(task, this.clock.now());
		return actor ? ` (by ${actor} until ${task.claim?.expires_at ?? "further notice"})` : "";
	}

	/** One list read per turn, without the board's ready and expired queries. */
	async readActiveClaims(cwd: string, actor: string): Promise<Task[]> {
		const tasks = await (await this.open(cwd)).list();
		const now = this.clock.now();
		return tasks.filter(task => activeClaimHolder(task, now) === actor);
	}

	/** Keep inbox navigation in summary order without querying ready or expired work. */
	async readPendingQuestions(cwd: string) {
		const tasks = await (await this.open(cwd)).list();
		return tasks.filter(hasPendingQuestion).sort(byPriorityThenId);
	}

	/** Inventory and ready work for the passive summary; no expired-claim scan needed. */
	async readSummary(cwd: string) {
		return inventoryAndReady(await this.open(cwd));
	}

	/** Inventory, ready and expired work for the board. */
	async readInventory(cwd: string) {
		const ledger = await this.open(cwd);
		const [tasks, stale] = await Promise.all([inventoryAndReady(ledger), ledger.expired()]);
		stale.sort(byPriorityThenId);
		return { ...tasks, stale };
	}

	async readDetails(cwd: string, id: string, history: boolean) {
		const ledger = await this.open(cwd);
		const [task, events] = await Promise.all([ledger.readTask(id), history ? ledger.history(id) : Promise.resolve([])]);
		return { task, events };
	}

	async readTask(cwd: string, id: string): Promise<Task> {
		return (await this.open(cwd)).readTask(id);
	}

	/**
	 * Run named writes in order and stop at the first failure. Each step is a
	 * separate ledger write: completed steps stay done and are never retried.
	 */
	async writeSteps(cwd: string, id: string | undefined, steps: readonly WriteStep[]): Promise<StepReport> {
		const report: StepReport = { done: [], notices: [] };
		let ledger: LedgerSession;
		try {
			ledger = await this.backend.open(cwd, (message) => report.notices.push(message), id);
		} catch (error) {
			report.failed = { step: steps[0]?.describe ?? "open ledger", message: ledgerErrorMessage(error) };
			return report;
		}
		for (const step of steps) {
			try {
				await step.run(ledger.mutations);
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
			await this.backend.init(cwd);
			return true;
		} catch (error) {
			notify(`Initialization failed. ${ledgerErrorMessage(error)}`, "error");
			return false;
		}
	}

	async claim(cwd: string, id: string, actor: string, notify: Notify): Promise<boolean> {
		return this.write(cwd, id, notify, async (ledger, readTask) => {
			const result = await ledger.claim(id, { actor });
			if (result.kind !== "rejected") return true;
			// ClaimResult names no holder; read it so the caller knows whom to ask.
			const holder = result.reason === "held_by_other" ? this.claimHolder(await readTask(id).catch((error: unknown) => {
				notify(`Could not read claim holder: ${ledgerErrorMessage(error)}`, "warning");
				return undefined;
			})) : "";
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

	/** One UI change recorded as `actor`; claim-guarded changes need the claim holder. */
	async changeAs(actor: string, cwd: string, id: string, notify: Notify, change: (ledger: Ledger, actor: string) => Promise<unknown>): Promise<boolean> {
		return this.write(cwd, id, notify, async (ledger) => {
			await change(ledger, actor);
			return true;
		});
	}

	private async write(cwd: string, id: string, notify: Notify, change: (ledger: Ledger, readTask: LedgerSession["readTask"]) => Promise<boolean>): Promise<boolean> {
		try {
			const ledger = await this.backend.open(cwd, (message) => notify(message, "info"), id);
			return await change(ledger.mutations, (taskId) => ledger.readTask(taskId));
		} catch (error) {
			notify(ledgerErrorMessage(error), "error");
			return false;
		}
	}
}

async function inventoryAndReady(ledger: LedgerReader) {
	const [inventory, ready] = await Promise.all([ledger.list(), ledger.ready()]);
	inventory.sort(byPriorityThenId);
	ready.sort(byPriorityThenId);
	return { inventory, ready };
}
