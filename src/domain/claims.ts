import type { Task } from "./task.js";

/** Actor for changes the developer makes directly in the Pi UI. */
export const HUMAN_ACTOR = "human";

/** Resuming a Pi session keeps the same actor. */
export function agentActor(sessionId: string): string {
	return `pi:${sessionId}`;
}

/** Pass the clock value explicitly when applying claim rules. */
export function activeClaimHolder(task: Task, now: number): string | undefined {
	const { actor, expires_at: expiresAt } = task.claim ?? {};
	if (!actor || task.status !== "in_progress") return undefined;
	return expiresAt && Date.parse(expiresAt) <= now ? undefined : actor;
}

/**
 * Actor allowed to make claim-guarded changes for this task, and the holder
 * when someone else does. No claim means the developer (human) may act.
 */
export function guardedActor(task: Task, sessionId: string, now: number): { actor?: string; holder?: string } {
	const holder = activeClaimHolder(task, now);
	if (!holder) return { actor: HUMAN_ACTOR };
	if (holder === agentActor(sessionId)) return { actor: holder, holder };
	return { holder };
}
