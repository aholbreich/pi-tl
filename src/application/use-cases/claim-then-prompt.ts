import type { LedgerPort, Notify } from "../ledger-port.js";

/**
 * Claim a task for an actor, then invoke the prompt step only when the claim
 * succeeded. The caller decides what "prompt" means (for example sending a
 * workflow message), keeping this use case free of Pi context.
 */
export async function claimThenPrompt(
	ledger: Pick<LedgerPort, "claim">,
	cwd: string,
	id: string,
	actor: string,
	notify: Notify,
	onClaimed: () => void | Promise<void>,
): Promise<boolean> {
	if (!await ledger.claim(cwd, id, actor, notify)) return false;
	await onClaimed();
	return true;
}
