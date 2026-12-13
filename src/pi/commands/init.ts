import type { SlashCommand } from "./types.js";

export const initCommand: SlashCommand = {
	name: "tl-init",
	description: "Initialize task ledger in this repository after confirmation",
	handler: async ({ ledger, onLedgerChanged }, _args, ctx) => {
		const found = await ledger.discover(ctx.cwd);
		if (found.kind === "error") {
			ctx.ui.notify(found.message, "error");
			return;
		}
		if (found.kind === "available") {
			ctx.ui.notify("A task ledger already exists in this directory or a parent directory.", "info");
			return;
		}

		const ok = await ctx.ui.confirm("Initialize task ledger?", `Create .tl/ in ${ctx.cwd}?`);
		if (!ok) return;
		if (!await ledger.init(ctx.cwd, (message, level) => ctx.ui.notify(message, level))) return;
		await onLedgerChanged?.(ctx);
		ctx.ui.notify(`Initialized task ledger in ${ctx.cwd}.`, "info");
	},
};
