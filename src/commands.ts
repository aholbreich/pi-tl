import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { boardCommand } from "./pi/commands/board.js";
import { captureCommand } from "./pi/commands/capture.js";
import { initCommand } from "./pi/commands/init.js";
import { triageCommand } from "./pi/commands/triage.js";
import type { CommandDeps, CommandLedger, SlashCommand } from "./pi/commands/types.js";

const COMMANDS: readonly SlashCommand[] = [
	captureCommand,
	triageCommand,
	boardCommand,
	initCommand,
];

/**
 * Register user-facing slash commands.
 *
 * Slash commands are what you type in Pi, for example `/tl-board`.
 * They are different from tools: tools are called by the model, commands are
 * usually called directly by the user.
 */
export function registerTlCommands(pi: ExtensionAPI, ledger: CommandLedger, onLedgerChanged?: (ctx: ExtensionContext) => Promise<void>): void {
	const deps: CommandDeps = { pi, ledger, onLedgerChanged };
	for (const command of COMMANDS) {
		pi.registerCommand(command.name, {
			description: command.description,
			handler: (args, ctx) => command.handler(deps, args, ctx),
		});
		if (command.shortcut) {
			pi.registerShortcut(command.shortcut.key, {
				description: command.shortcut.description,
				handler: (ctx) => command.handler(deps, "", ctx),
			});
		}
	}
}
