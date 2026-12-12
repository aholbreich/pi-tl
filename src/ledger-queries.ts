import { openLedger, type Ledger, type Task } from "@aholbreich/tl-sdk";

const priorityRank = { high: 0, medium: 1, low: 2 };

function byPriorityThenId(a: Task, b: Task): number {
	const rank = priorityRank[a.priority] - priorityRank[b.priority];
	if (rank !== 0 || a.id === b.id) return rank;
	return a.id < b.id ? -1 : 1;
}

async function inventoryAndReady(ledger: Ledger) {
	const [inventory, ready] = await Promise.all([ledger.list(), ledger.ready()]);
	inventory.sort(byPriorityThenId);
	ready.sort(byPriorityThenId);
	return { inventory, ready };
}

/** The passive summary groups all in-progress tasks together and needs no expired-claim scan. */
export async function readSummary(cwd: string) {
	return inventoryAndReady(await openLedger(cwd));
}

export async function readInventory(cwd: string) {
	const ledger = await openLedger(cwd);
	const [tasks, stale] = await Promise.all([inventoryAndReady(ledger), ledger.expired()]);
	stale.sort(byPriorityThenId);
	return { ...tasks, stale };
}

function detailList(label: string, values: readonly string[] = []): string {
	if (!values.length) return `${label}: none`;
	return [`${label}:`, ...values.map(value => `  - ${value}`)].join("\n");
}

function referenceLabel(ref: string): string {
	return ref.endsWith(".feature") && !/^[a-z][a-z0-9+.\-]*:\/\//i.test(ref) ? `${ref} (spec)` : ref;
}

export async function showTask(cwd: string, id: string): Promise<string> {
	const ledger = await openLedger(cwd);
	const task = await ledger.readTask(id);
	return [
		`ID: ${task.id}`, `Title: ${task.title}`, `Status: ${task.status}`, `Priority: ${task.priority}`,
		detailList("Depends On", task.depends_on), detailList("References", task.references.map(referenceLabel)), `Claim: ${task.claim?.actor ?? "none"}`,
		"", task.body.replace(/^\r?\n/, ""),
	].join("\n").trimEnd();
}
