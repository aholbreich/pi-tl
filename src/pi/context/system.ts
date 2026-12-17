import type { Task } from "../../domain/task.js";

/** Only added for an available ledger. Tool-specific rules live with the tool definitions. */
const LEDGER_CONTEXT = "A task ledger exists in this repository. Use the tl_* tools for ledger work. ";
const MAX_CLAIMS = 3;

function expiry(task: Task): number {
	const time = Date.parse(task.claim?.expires_at ?? "");
	return Number.isFinite(time) ? time : Infinity;
}

function claimLine(task: Task): string {
	const title = task.title.replace(/\s+/g, " ").trim();
	const quoted = JSON.stringify(title.length > 100 ? `${title.slice(0, 99)}…` : title);
	const time = expiry(task);
	const lease = Number.isFinite(time) ? `lease expires at ${new Date(time).toISOString().replace(".000Z", "Z")}` : "no recorded lease expiry";
	return `This session holds the claim on ${task.id} (${quoted}, ${lease}).`;
}

/** Put the leases that need attention soonest first. */
export function ledgerContext(claims: readonly Task[]): string {
	const first = [...claims].sort((a, b) => expiry(a) - expiry(b)).slice(0, MAX_CLAIMS);
	const lines = [LEDGER_CONTEXT, ...first.map(claimLine)];
	const more = claims.length - first.length;
	if (more > 0) lines.push(`${more} more active ${more === 1 ? "claim" : "claims"} not shown.`);
	return lines.join("\n");
}
