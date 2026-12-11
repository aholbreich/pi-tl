import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { runTl } from "./cli.js";
import type { TaskSummary } from "./tasks.js";

type QueryContext = Pick<ExtensionContext, "cwd" | "signal">;

/**
 * Run a tl query that prints a JSON task list.
 *
 * Throws when tl fails or prints anything other than a task list, so callers
 * never mistake an unreadable ledger for an empty one. tl prints `null` for
 * some empty lists.
 */
export async function listTasks(
	pi: ExtensionAPI,
	ctx: QueryContext,
	args: string[],
	options: { timeoutMs?: number } = {},
): Promise<TaskSummary[]> {
	const command = `tl ${args.join(" ")}`;
	const run = await runTl(pi, ctx, args, { ...options, parseJson: true });
	if (run.exitCode !== 0) {
		throw new Error(run.stderr.trim() || run.stdout.trim() || `${command} failed with exit code ${run.exitCode}`);
	}
	if (run.json === null) return [];
	if (!Array.isArray(run.json)) throw new Error(`${command} returned invalid task JSON`);
	return run.json as TaskSummary[];
}

/** Human-readable task details, or the reason why tl could not show them. */
export async function showTask(pi: ExtensionAPI, ctx: QueryContext, id: string): Promise<string> {
	const run = await runTl(pi, ctx, ["show", id]);
	return run.stdout.trim() || run.stderr.trim() || `tl show ${id} exited with ${run.exitCode}`;
}
