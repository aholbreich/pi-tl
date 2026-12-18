import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { ledgerErrorMessage } from "../../application/ledger-errors.js";
import type { LedgerPort, Notify } from "../../application/ledger-port.js";
import { claimThenPrompt } from "../../application/use-cases/claim-then-prompt.js";
import { agentActor } from "../../domain/claims.js";
import type { Task } from "../../domain/task.js";
import { buildTaskWorkflowPrompt, type TaskWorkflow } from "../context/workflows.js";

export function notifier(ctx: ExtensionContext): Notify {
	return (message, level) => ctx.ui.notify(message, level);
}

export function requestWorkflow(pi: ExtensionAPI, ctx: ExtensionContext, action: TaskWorkflow, id: string, claimed = false): void {
	const idle = ctx.isIdle();
	pi.sendUserMessage(buildTaskWorkflowPrompt(id, action, { claimed }), idle ? undefined : { deliverAs: "followUp" });
	if (action === "resume") {
		const delivery = idle ? "Sent the agent a request to continue." : "Queued a follow-up for the agent to continue.";
		ctx.ui.notify(`Answer saved for ${id}. ${delivery}`, "info");
	} else {
		ctx.ui.notify(`Sent ${action} request for ${id} to the agent.`, "info");
	}
}

/** The answer is already committed. Neither a failed claim nor a failed send should reopen the answer form. */
export async function resumeAnsweredTask(pi: ExtensionAPI, ledger: Pick<LedgerPort, "claim">, ctx: ExtensionContext, id: string): Promise<boolean> {
	const actor = agentActor(ctx.sessionManager.getSessionId());
	let failure = `Could not claim ${id}.`;
	const notify: Notify = (message, level) => {
		if (level === "error") failure = message.replace(/ Nothing changed\.$/, "");
		else ctx.ui.notify(message, level);
	};
	let claimed = false;
	try {
		const sent = await claimThenPrompt(ledger, ctx.cwd, id, actor, notify, () => {
			claimed = true;
			requestWorkflow(pi, ctx, "resume", id, true);
		});
		if (sent) return true;
	} catch (error) {
		const reason = ledgerErrorMessage(error);
		failure = claimed ? `${id} is claimed by this session, but Pi could not send the request: ${reason}` : reason;
	}
	ctx.ui.notify(`Answer saved for ${id}. The agent did not resume. ${failure}`, "error");
	return false;
}

export function heldMessage(task: Task, holder: string): string {
	return `${task.id} is claimed by ${holder} until ${task.claim?.expires_at ?? "further notice"}. Ask them to release it, or wait until the claim expires.`;
}
