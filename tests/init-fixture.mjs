import { initLedger } from "@aholbreich/tl-sdk";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadTlModule } from "./helpers.mjs";

/**
 * Drives /tl-init against a real temporary directory and the real SDK.
 * The extension must never run a process, so pi.exec fails the test.
 */
export function createInitFixture(options = {}) {
	const root = mkdtempSync(join(tmpdir(), "pi-tl-init-"));
	const cwd = options.child ? join(root, "packages", "worker") : root;
	if (options.child) mkdirSync(cwd, { recursive: true });
	const ledger = join(cwd, ".tl");
	const execCalls = [];
	const notifications = [];
	const confirmations = [];
	const commands = new Map();
	let refreshCount = 0;
	const pi = {
		registerCommand: (name, command) => commands.set(name, command),
		registerShortcut: () => {},
		exec: async (command, args) => {
			execCalls.push({ command, args });
			throw new Error(`unexpected process: ${command} ${args.join(" ")}`);
		},
	};
	const ctx = {
		cwd, signal: new AbortController().signal, hasUI: true,
		ui: {
			confirm: async (title, message) => {
				confirmations.push({ title, message });
				return options.confirm ?? true;
			},
			notify: (message, level) => notifications.push({ message, level }),
			setStatus: () => {},
		},
	};
	const { createLedgerPort } = loadTlModule("infrastructure/create-ledger-port.ts");
	loadTlModule("pi/commands/register.ts").registerTlCommands(pi, createLedgerPort(), async () => { refreshCount++; });
	return {
		execCalls, notifications, confirmations, ctx, cwd,
		run: (confirm) => {
			if (confirm !== undefined) options.confirm = confirm;
			return commands.get("tl-init").handler("", ctx);
		},
		initialized: () => existsSync(join(ledger, "config.yaml")),
		makeParentLedger: () => initLedger(root),
		blockLedgerPath: () => writeFileSync(ledger, "not a directory"),
		refreshCount: () => refreshCount,
		cleanup: () => rmSync(root, { recursive: true, force: true }),
	};
}
