import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import type { Notify } from "../../application/ledger-port.js";
import type { Task } from "../../domain/task.js";
import type { WorkflowAction } from "../../domain/actions.js";
import { buildTaskWorkflowPrompt } from "../context/workflows.js";

export function notifier(ctx: ExtensionContext): Notify {
	return (message, level) => ctx.ui.notify(message, level);
}

export function requestWorkflow(pi: ExtensionAPI, ctx: ExtensionContext, action: WorkflowAction, id: string, claimed = false): void {
	pi.sendUserMessage(buildTaskWorkflowPrompt(id, action, { claimed }), ctx.isIdle() ? undefined : { deliverAs: "followUp" });
	ctx.ui.notify(`Sent ${action} request for ${id} to the agent.`, "info");
}

export function heldMessage(task: Task, holder: string): string {
	return `${task.id} is claimed by ${holder} until ${task.claim?.expires_at ?? "further notice"}. Ask them to release it, or wait until the claim expires.`;
}
