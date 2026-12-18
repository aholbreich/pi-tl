import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import type { LedgerPort } from "../../application/ledger-port.js";

type BoardActionLedger = Pick<LedgerPort, "readInventory" | "readPendingQuestions" | "readDetails" | "readTask" | "claim" | "cancel" | "remove" | "changeAs">;
export type CommandLedger = BoardActionLedger & Pick<LedgerPort, "writeSteps">;

type ShortcutKey = Parameters<ExtensionAPI["registerShortcut"]>[0];

export type CommandDeps = {
	pi: ExtensionAPI;
	ledger: CommandLedger;
	onLedgerChanged: ((ctx: ExtensionContext) => Promise<void>) | undefined;
};

export type SlashCommand = {
	name: string;
	description: string;
	/** When set, register the same handler as a keyboard shortcut. */
	shortcut?: { key: ShortcutKey; description: string };
	handler: (deps: CommandDeps, args: string, ctx: ExtensionContext) => Promise<void>;
};
