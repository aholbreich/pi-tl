import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { openTaskLedgerBoard } from "./board.js";
import type { LifecycleAction } from "./board-state.js";
import { getTlVersion, isTlAvailable, isTlVersionCompatible, MIN_TL_VERSION, runBoardWrite, runTl } from "./cli.js";
import { discoverLedger } from "./ledger.js";
import { buildCapturePrompt, buildTriagePrompt, buildTaskWorkflowPrompt, type WorkflowAction } from "./prompts.js";

const TL_BOARD_SHORTCUT = "alt+l";
const TL_INSTALL_GUIDE = "https://github.com/aholbreich/tl#installation-options";

const LIFECYCLE_ACTIONS = {
	cancel: {
		title: "Cancel task?",
		consequence: "This will mark the task as cancelled.",
		reasonTitle: "Reason for cancellation",
		reasonPlaceholder: "cancelled from board",
		defaultReason: "cancelled from board",
		flags: [],
		verb: "Cancel",
		pastTense: "Cancelled",
	},
	remove: {
		title: "Remove task?",
		consequence: "This cannot be undone.",
		reasonTitle: "Reason for removal",
		reasonPlaceholder: "created by mistake",
		defaultReason: "removed from board",
		flags: ["--force"],
		verb: "Remove",
		pastTense: "Removed",
	},
} as const;

/**
 * Register user-facing slash commands.
 *
 * Slash commands are what you type in Pi, for example `/tl-board`.
 * They are different from tools: tools are called by the model, commands are
 * usually called directly by the user.
 */
export function registerTlCommands(pi: ExtensionAPI, onLedgerChanged?: (ctx: ExtensionContext) => Promise<void>): void {
	pi.registerCommand("tl-capture", {
		description: "Capture rough todos and ask the agent to refine them into task ledger tasks",
		handler: async (args, ctx) => {
			const initialText = args.trim();
			const captured = await ctx.ui.editor(
				"Capture rough todos for tl",
				initialText || "- ",
			);
			const todos = captured?.trim();
			if (!todos || todos === "-") {
				ctx.ui.notify("No todos captured.", "info");
				return;
			}

			pi.sendUserMessage(buildCapturePrompt(todos), ctx.isIdle() ? undefined : { deliverAs: "followUp" });
			ctx.ui.notify("Sent captured todos to the agent for refinement.", "info");
		},
	});

	pi.registerCommand("tl-triage", {
		description: "Ask the agent to triage the task ledger for duplicates, gaps, stale items, and missing dependencies",
		handler: async (_args, ctx) => {
			const ledger = await discoverLedger(ctx);
			if (ledger.kind !== "available") {
				ctx.ui.notify(ledger.message, ledger.kind === "absent" ? "info" : "error");
				return;
			}

			pi.sendUserMessage(buildTriagePrompt(), ctx.isIdle() ? undefined : { deliverAs: "followUp" });
			ctx.ui.notify("Sent triage request to the agent.", "info");
		},
	});

	pi.registerCommand("tl-board", {
		description: "Open a keyboard-navigable Task Ledger board overlay",
		handler: async (_args, ctx) => openBoardAndHandleSelection(pi, ctx, onLedgerChanged),
	});

	pi.registerShortcut(TL_BOARD_SHORTCUT, {
		description: "Open Task Ledger board",
		handler: async (ctx) => openBoardAndHandleSelection(pi, ctx, onLedgerChanged),
	});

	pi.registerCommand("tl-init", {
		description: "Initialize task ledger in this repository after confirmation",
		handler: async (_args, ctx) => {
			if (!await isTlAvailable(pi, ctx)) {
				ctx.ui.notify(`Cannot run the tl CLI on PATH. Install or repair it, then retry /tl-init. See ${TL_INSTALL_GUIDE}`, "error");
				return;
			}

			const version = await getTlVersion(pi, ctx);
			if (version === null) {
				ctx.ui.notify(`Cannot verify tl version compatibility (minimum ${MIN_TL_VERSION}). Initialization can still proceed. See ${TL_INSTALL_GUIDE}`, "warning");
			} else if (!isTlVersionCompatible(version)) {
				ctx.ui.notify(`tl ${version} is older than the supported minimum ${MIN_TL_VERSION}. Upgrade using ${TL_INSTALL_GUIDE}. Initialization can still proceed.`, "warning");
			}

			const ledger = await discoverLedger(ctx);
			if (ledger.kind === "error") {
				ctx.ui.notify(ledger.message, "error");
				return;
			}
			if (ledger.kind === "available") {
				ctx.ui.notify("task ledger is already initialized in this repository.", "info");
				return;
			}

			const ok = await ctx.ui.confirm("Initialize task ledger?", `Run tl init in ${ctx.cwd}? This will create .tl/.`);
			if (!ok) return;

			let run;
			try {
				run = await runTl(pi, ctx, ["init"], { color: ctx.hasUI ? "always" : "never" });
			} catch (error) {
				ctx.ui.notify(`tl init failed: ${error instanceof Error ? error.message : String(error)}`, "error");
				return;
			}
			if (run.exitCode !== 0 || run.killed) {
				ctx.ui.notify(run.stderr.trim() || (run.killed ? "tl init was cancelled or timed out." : run.stdout.trim() || `tl init failed with exit code ${run.exitCode}`), "error");
				return;
			}
			ctx.ui.setStatus("pi-tl", "tl");
			await onLedgerChanged?.(ctx);
			ctx.ui.notify(run.stdout.trim() || "Initialized task ledger.", "info");
		},
	});
}

async function openBoardAndHandleSelection(pi: ExtensionAPI, ctx: ExtensionContext, onLedgerChanged?: (ctx: ExtensionContext) => Promise<void>): Promise<void> {
	// Loop: re-open the board after lifecycle actions (cancel/remove) so the user
	// can continue browsing without the overlay losing keyboard focus.
	//
	// After the first overlay closes, ctx.signal may be aborted by Pi's overlay
	// lifecycle. Use a fresh never-aborted signal for subsequent shell commands
	// to ensure pi.exec runs fresh commands, not returning stale/cached data.
	const execCtx = { cwd: ctx.cwd, signal: new AbortController().signal };
	while (true) {
		const selection = await openTaskLedgerBoard(ctx);
		if (!selection) return;

		if (selection.action === "cancel" || selection.action === "remove") {
			await confirmAndRunLifecycleAction(pi, ctx, execCtx, selection.action, selection.id, onLedgerChanged);
			continue; // re-open board
		}

		// Workflow action (implement, refine, review, plan)
		requestWorkflow(pi, ctx, selection.action, selection.id);
		return;
	}
}

/** Ask for confirmation and a reason, then cancel or remove the task through tl. */
async function confirmAndRunLifecycleAction(
	pi: ExtensionAPI,
	ctx: ExtensionContext,
	execCtx: Pick<ExtensionContext, "cwd" | "signal">,
	action: LifecycleAction,
	id: string,
	onLedgerChanged?: (ctx: ExtensionContext) => Promise<void>,
): Promise<void> {
	const text = LIFECYCLE_ACTIONS[action];
	const confirmed = await ctx.ui.confirm(text.title, `${text.verb} ${id}? ${text.consequence}`);
	if (!confirmed) return;

	const reason = await ctx.ui.input(text.reasonTitle, text.reasonPlaceholder);
	const run = await runBoardWrite(pi, { ...execCtx, ui: ctx.ui }, [action, id, "--message", reason || text.defaultReason, ...text.flags]);
	if (!run) return;
	if (run.exitCode !== 0) {
		ctx.ui.notify(run.stderr.trim() || `${text.verb} failed`, "error");
		return;
	}
	await onLedgerChanged?.(ctx);
	ctx.ui.notify(`${text.pastTense} ${id}.`, "info");
}

function requestWorkflow(pi: ExtensionAPI, ctx: ExtensionContext, action: WorkflowAction, id: string): void {
	pi.sendUserMessage(buildTaskWorkflowPrompt(id, action), ctx.isIdle() ? undefined : { deliverAs: "followUp" });
	ctx.ui.notify(`Sent ${action} request for ${id} to the agent.`, "info");
}
