import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { boardCommand } from "./board.js";
import { captureCommand } from "./capture.js";
import { newTaskCommand } from "./new-task.js";
import { triageCommand } from "./triage.js";
import type { CommandDeps, CommandLedger, SlashCommand } from "./types.js";

const COMMANDS: readonly SlashCommand[] = [
	captureCommand,
	triageCommand,
	boardCommand,
	newTaskCommand,
];

/**
 * Register user-facing slash commands.
 *
 * Slash commands are what you type in Pi, for example `/tl-board`.
 * They are different from tools: tools are called by the model, commands are
 * usually called directly by the user.
 */
export function registerTlCommands(pi: ExtensionAPI, ledger: CommandLedger, ensure: (ctx: ExtensionContext) => Promise<boolean>, onLedgerChanged?: (ctx: ExtensionContext) => Promise<void>): void {
	const deps: CommandDeps = { pi, ledger, onLedgerChanged };
	for (const command of COMMANDS) {
		const handler = async (args: string, ctx: ExtensionContext) => {
			if (await ensure(ctx)) await command.handler(deps, args, ctx);
		};
		pi.registerCommand(command.name, {
			description: command.description,
			handler,
		});
		if (command.shortcut) {
			pi.registerShortcut(command.shortcut.key, {
				description: command.shortcut.description,
				handler: (ctx) => handler("", ctx),
			});
		}
	}
}
