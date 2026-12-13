import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { registerTlCommands } from "./commands.js";
import { TaskLedgerOverlay } from "./pi/overlay/controller.js";
import { registerTlTools } from "./agent-tools.js";
import { agentActor } from "./domain/claims.js";
import { createLedgerPort } from "./infrastructure/create-ledger-port.js";
import { buildTaskWorkflowPrompt } from "./prompts.js";

/**
 * Main entry point for the Pi extension.
 *
 * Pi calls this default function once when the extension is loaded. The `pi`
 * object is Pi's extension API: we use it to register event handlers, tools,
 * commands, and UI changes.
 */
export default function taskLedgerExtension(pi: ExtensionAPI): void {
	const ledger = createLedgerPort();
	const overlay = new TaskLedgerOverlay(ledger);

	// Update the footer/status line and live overlay when a session starts or reloads.
	pi.on("session_start", async (_event, ctx) => {
		await overlay.refresh(ctx);
	});

	// Add TaskLedger guidance to the system prompt only for repositories that
	// already contain `.tl/`. If the repo is not initialized, we stay quiet.
	pi.on("before_agent_start", async (event, ctx) => {
		if ((await ledger.discover(ctx.cwd)).kind !== "available") return;
		return {
			systemPrompt:
				event.systemPrompt +
				"\n\nA task ledger exists in this repository. Use the tl_* tools for it: tl_find before choosing work, tl_task to read a task, tl_claim before editing, tl_update for progress notes and status changes, tl_create for user-approved new tasks, and tl_refine to edit tasks. Do not run the tl CLI for ledger changes: the tools record this session as the actor, and the CLI may not share their lock.",
		};
	});

	pi.on("turn_end", async (_event, ctx) => {
		await overlay.refresh(ctx);
	});

	pi.on("session_compact", async (_event, ctx) => {
		await overlay.refresh(ctx);
	});

	pi.on("session_tree", async (_event, ctx) => {
		await overlay.refresh(ctx);
	});

	pi.on("session_shutdown", () => {
		overlay.dispose();
	});

	pi.registerShortcut("alt+t", {
		description: "Toggle Task Ledger overlay",
		handler: async (ctx) => overlay.toggle(ctx),
	});

	pi.registerShortcut("alt+i", {
		description: "Implement top ready Task Ledger task",
		handler: async (ctx) => {
			const id = overlay.firstReadyTaskId();
			if (!id) {
				ctx.ui.notify("No ready task available for Alt+i.", "info");
				return;
			}
			const actor = agentActor(ctx.sessionManager.getSessionId());
			const claimed = await ledger.claim(ctx.cwd, id, actor, (message, level) => ctx.ui.notify(message, level));
			if (!claimed) {
				await overlay.refresh(ctx);
				return;
			}
			pi.sendUserMessage(buildTaskWorkflowPrompt(id, "implement", { claimed: true }), ctx.isIdle() ? undefined : { deliverAs: "followUp" });
			ctx.ui.notify(`Claimed ${id} and sent implement request to the agent.`, "info");
			await overlay.refresh(ctx);
		},
	});

	pi.registerShortcut("alt+r", {
		description: "Refine top ready Task Ledger task",
		handler: async (ctx) => {
			const id = overlay.firstReadyTaskId();
			if (!id) {
				ctx.ui.notify("No ready task available for Alt+r.", "info");
				return;
			}
			pi.sendUserMessage(buildTaskWorkflowPrompt(id, "refine"), ctx.isIdle() ? undefined : { deliverAs: "followUp" });
			ctx.ui.notify(`Sent refine request for ${id} to the agent.`, "info");
		},
	});

	pi.registerShortcut("alt+p", {
		description: "Plan top ready Task Ledger task",
		handler: async (ctx) => {
			const id = overlay.firstReadyTaskId();
			if (!id) {
				ctx.ui.notify("No ready task available for Alt+p.", "info");
				return;
			}
			pi.sendUserMessage(buildTaskWorkflowPrompt(id, "plan"), ctx.isIdle() ? undefined : { deliverAs: "followUp" });
			ctx.ui.notify(`Sent plan request for ${id} to the agent.`, "info");
		},
	});

	registerTlTools(pi, ledger);
	registerTlCommands(pi, ledger, async (ctx) => overlay.refresh(ctx));
}
