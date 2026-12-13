import { buildTriagePrompt } from "../context/workflows.js";
import type { SlashCommand } from "./types.js";

export const triageCommand: SlashCommand = {
	name: "tl-triage",
	description: "Ask the agent to triage the task ledger for duplicates, gaps, stale items, and missing dependencies",
	handler: async ({ pi, ledger }, _args, ctx) => {
		const found = await ledger.discover(ctx.cwd);
		if (found.kind !== "available") {
			ctx.ui.notify(found.message, found.kind === "absent" ? "info" : "error");
			return;
		}

		pi.sendUserMessage(buildTriagePrompt(), ctx.isIdle() ? undefined : { deliverAs: "followUp" });
		ctx.ui.notify("Sent triage request to the agent.", "info");
	},
};
