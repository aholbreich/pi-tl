import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { registerTlCommands } from "./commands.js";
import { TaskLedgerOverlay } from "./task-summary-overlay.js";
import { registerTlTools } from "./agent-tools.js";
import { agentActor, LedgerService } from "./ledger-service.js";
import { buildTaskWorkflowPrompt } from "./prompts.js";

/**
 * Main entry point for the Pi extension.
 *
 * Pi calls this default function once when the extension is loaded. The `pi`
 * object is Pi's extension API: we use it to register event handlers, tools,
 * commands, and UI changes.
 */
export default function taskLedgerExtension(pi: ExtensionAPI): void {
	const ledger = new LedgerService();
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
				"\n\nA task ledger exists in this repository. Agent workflows require the `tl` CLI on PATH. Use `tl ready --json` before selecting queued work; when Pi delegates a task to you, use the actor it names (`pi:<session-id>`) for tl commands that change that task; inspect with `tl show <id>` and `tl history <id>`; claim with `tl claim <id>` before editing; add progress with `tl note`; finish with `tl close`, `tl block`, `tl pending`, `tl cancel`, or `tl release` as appropriate. Use `tl_bulk_create` only for approved batches of multiple new tasks.",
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
			pi.sendUserMessage(buildTaskWorkflowPrompt(id, "implement", { actor, claimed: true }), ctx.isIdle() ? undefined : { deliverAs: "followUp" });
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
