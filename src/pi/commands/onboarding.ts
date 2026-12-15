import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import type { LedgerPort } from "../../application/ledger-port.js";

type Preferences = {
	gitRoot(cwd: string): Promise<string | undefined>;
	dismissed(root: string): Promise<boolean>;
	dismiss(root: string): Promise<void>;
};

const ACCEPT = "Yes, initialize";
const DISMISS = "Don't ask again for this project";

export function createOnboarding(
	ledger: Pick<LedgerPort, "discover" | "init">,
	preferences: Preferences,
	refresh: (ctx: ExtensionContext) => Promise<void>,
) {
	async function offerAtStartup(ctx: ExtensionContext, root: string | undefined, message: string) {
		if (!root || await preferences.dismissed(root)) return false;
		const choice = await ctx.ui.select(`Track tasks in this project? ${message}`, [ACCEPT, "Not now", DISMISS]);
		if (choice === DISMISS) await preferences.dismiss(root);
		return choice === ACCEPT;
	}

	async function ensure(ctx: ExtensionContext, startup: boolean): Promise<boolean> {
		const found = await ledger.discover(ctx.cwd);
		if (found.kind === "available") return true;
		if (found.kind === "error") {
			ctx.ui.notify(found.message, "error");
			return false;
		}
		if (!ctx.hasUI || ctx.mode !== "tui") return false;
		const root = await preferences.gitRoot(ctx.cwd);
		const target = root ?? ctx.cwd;
		const message = `Create .tl/ in ${target}?`;
		const approved = startup
			? await offerAtStartup(ctx, root, message)
			: await ctx.ui.confirm("Initialize task ledger?", message);
		if (!approved) return false;

		if (!await ledger.init(target, (message, level) => ctx.ui.notify(message, level))) return false;
		if (!startup) await refresh(ctx);
		ctx.ui.notify(`Initialized task ledger in ${target}.`, "info");
		return true;
	}

	return async (ctx: ExtensionContext, startup = false) => {
		try {
			return await ensure(ctx, startup);
		} catch (error) {
			ctx.ui.notify(`Task ledger setup failed: ${String(error)}`, "error");
			return false;
		}
	};
}
