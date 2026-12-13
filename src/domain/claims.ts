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
