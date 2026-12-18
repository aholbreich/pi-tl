import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
type KeyId = Parameters<ExtensionAPI["registerShortcut"]>[0];
import type { LedgerPort } from "../../application/ledger-port.js";
import { claimThenPrompt } from "../../application/use-cases/claim-then-prompt.js";
import { agentActor } from "../../domain/claims.js";
import type { WorkflowAction } from "../../domain/actions.js";
import { editTask } from "../commands/task-edit-forms.js";
import { resumeAnsweredTask } from "../commands/workflow.js";
import { buildTaskWorkflowPrompt } from "../context/workflows.js";
import { ANSWER_KEY } from "../shared/keys.js";
import type { TaskSummaryController } from "./controller.js";

type ShortcutDeps = { pi: ExtensionAPI; ledger: Pick<LedgerPort, "claim" | "readPendingQuestions" | "readTask" | "changeAs">; overlay: TaskSummaryController; ensure: (ctx: ExtensionContext) => Promise<boolean> };
type Shortcut = { key: KeyId; description: string; run: (deps: ShortcutDeps, ctx: ExtensionContext) => Promise<void> };

/** Shortcuts that offer to initialize a missing ledger. */
const SHORTCUTS: readonly Shortcut[] = [
	{ key: "alt+t", description: "Toggle task summary", run: ({ overlay }, ctx) => overlay.toggle(ctx) },
	{ key: "alt+i", description: "Implement top ready Task Ledger task", run: implementTopReady },
	readyWorkflow("alt+r", "refine", "Refine", "Alt+r"),
];

export function registerOverlayShortcuts(deps: ShortcutDeps): void {
	// Answering never needs onboarding. Ignore key repeats while the panel is opening.
	let answering = false;
	deps.pi.registerShortcut(ANSWER_KEY, {
		description: "Answer first pending Task Ledger question",
		handler: async ctx => {
			if (answering || !ctx.hasUI) return;
			answering = true;
			try {
				await answerFirstPending(deps, ctx);
			} finally {
				answering = false;
			}
		},
	});
	for (const shortcut of SHORTCUTS) {
		deps.pi.registerShortcut(shortcut.key, {
			description: shortcut.description,
			handler: async (ctx) => {
				if (await deps.ensure(ctx)) await shortcut.run(deps, ctx);
			},
		});
	}
}

async function answerFirstPending({ pi, ledger, overlay }: ShortcutDeps, ctx: ExtensionContext): Promise<void> {
	// Stick to the hinted task if another writer answers it before the watcher refreshes.
	if (!overlay.firstPendingTaskId()) await overlay.refresh(ctx);
	const id = overlay.firstPendingTaskId();
	if (!id) {
		ctx.ui.notify("No pending questions.", "info");
		return;
	}
	const result = await editTask(ledger, ctx, id, "resolve");
	if (typeof result === "object") await resumeAnsweredTask(pi, ledger, ctx, result.resume);
	// Refresh even on cancellation: the question may have been answered elsewhere.
	await overlay.refresh(ctx);
}

function topReady(overlay: TaskSummaryController, ctx: ExtensionContext, hint: string): string | undefined {
	const id = overlay.firstReadyTaskId();
	if (!id) ctx.ui.notify(`No ready task available for ${hint}.`, "info");
	return id;
}

function send(pi: ExtensionAPI, ctx: ExtensionContext, id: string, action: WorkflowAction, claimed = false): void {
	pi.sendUserMessage(buildTaskWorkflowPrompt(id, action, claimed ? { claimed } : undefined), ctx.isIdle() ? undefined : { deliverAs: "followUp" });
}

async function implementTopReady({ pi, ledger, overlay }: ShortcutDeps, ctx: ExtensionContext): Promise<void> {
	const id = topReady(overlay, ctx, "Alt+i");
	if (!id) return;
	const actor = agentActor(ctx.sessionManager.getSessionId());
	await claimThenPrompt(ledger, ctx.cwd, id, actor, (message, level) => ctx.ui.notify(message, level), () => {
		send(pi, ctx, id, "implement", true);
		ctx.ui.notify(`Claimed ${id} and sent implement request to the agent.`, "info");
	});
	await overlay.refresh(ctx);
}

function readyWorkflow(key: KeyId, action: WorkflowAction, verb: string, hint: string): Shortcut {
	return {
		key,
		description: `${verb} top ready Task Ledger task`,
		run: async ({ pi, overlay }, ctx) => {
			const id = topReady(overlay, ctx, hint);
			if (!id) return;
			send(pi, ctx, id, action);
			ctx.ui.notify(`Sent ${action} request for ${id} to the agent.`, "info");
		},
	};
}
