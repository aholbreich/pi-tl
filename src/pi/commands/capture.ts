import { buildCapturePrompt } from "../context/workflows.js";
import type { SlashCommand } from "./types.js";

export const captureCommand: SlashCommand = {
	name: "tl-capture",
	description: "Capture rough todos and ask the agent to refine them into task ledger tasks",
	handler: async ({ pi }, args, ctx) => {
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
};
