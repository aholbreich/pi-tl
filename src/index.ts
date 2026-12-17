import { getAgentDir, type ExtensionAPI, type ExtensionContext } from "@earendil-works/pi-coding-agent";
import { projectPreferences } from "./infrastructure/project-preferences.js";
import { createOnboarding } from "./pi/commands/onboarding.js";
import { ledgerContext } from "./pi/context/system.js";
import { actorOf } from "./pi/tools/tool-context.js";
import { registerTlCommands } from "./pi/commands/register.js";
import { TaskSummaryController } from "./pi/overlay/controller.js";
import { registerTlTools } from "./pi/tools/register.js";
import { createLedgerPort } from "./infrastructure/create-ledger-port.js";
import { registerOverlayShortcuts } from "./pi/overlay/shortcuts.js";

/**
 * Main entry point for the Pi extension.
 *
 * Pi calls this default function once when the extension is loaded. The `pi`
 * object is Pi's extension API: we use it to register event handlers, tools,
 * commands, and UI changes.
 */
export default function taskLedgerExtension(pi: ExtensionAPI): void {
	const ledger = createLedgerPort();
	const overlay = new TaskSummaryController(ledger);
	const refresh = (ctx: ExtensionContext) => overlay.refresh(ctx);
	const ensure = createOnboarding(ledger, projectPreferences(getAgentDir()), refresh);

	// Update the footer/status line and live overlay when a session starts or reloads.
	pi.on("session_start", async (event, ctx) => {
		if (event.reason === "startup" && ctx.hasUI && ctx.mode === "tui") await ensure(ctx, true);
		await refresh(ctx);
	});

	// Add TaskLedger guidance to the system prompt only for repositories that
	// already contain `.tl/`. If the repo is not initialized, we stay quiet.
	pi.on("before_agent_start", async (event, ctx) => {
		try {
			const claims = await ledger.readActiveClaims(ctx.cwd, actorOf(ctx));
			return { systemPrompt: `${event.systemPrompt}\n\n${ledgerContext(claims)}` };
		} catch {
			// A missing or unreadable ledger must never prevent a turn.
			return;
		}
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

	registerOverlayShortcuts({ pi, ledger, overlay, ensure });
	registerTlTools(pi, ledger);
	registerTlCommands(pi, ledger, ensure, refresh);
}
