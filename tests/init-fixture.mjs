import { initLedger } from "@aholbreich/tl-sdk";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadTlModule } from "./helpers.mjs";

/**
 * Drives /tl-init against a real temporary directory and the real SDK.
 * The tl CLI is faked only for its version probe; any other CLI call is recorded as a violation.
 */
export function createInitFixture(options = {}) {
	const root = mkdtempSync(join(tmpdir(), "pi-tl-init-"));
	const cwd = options.child ? join(root, "packages", "worker") : root;
	if (options.child) mkdirSync(cwd, { recursive: true });
	const ledger = join(cwd, ".tl");
	const calls = [];
	const notifications = [];
	const confirmations = [];
	const statuses = [];
	const commands = new Map();
	let refreshCount = 0;
	const pi = {
		registerCommand: (name, command) => commands.set(name, command),
		registerShortcut: () => {},
		exec: async (command, args, execOptions) => {
			calls.push({ command, args, options: execOptions });
			if (command !== "tl" || !args.includes("--version")) throw new Error(`unexpected CLI call: ${command} ${args.join(" ")}`);
			if (options.missing) throw new Error("spawn tl ENOENT");
			return {
				code: options.versionCode ?? 0,
				stdout: `tl version ${options.version ?? "0.9.0"}\n`, stderr: "",
			};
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
			setStatus: (key, value) => statuses.push({ key, value }),
		},
	};
	const { LedgerService } = loadTlModule("ledger-service.ts");
	loadTlModule("commands.ts").registerTlCommands(pi, new LedgerService(), async () => { refreshCount++; });
	return {
		calls, notifications, confirmations, statuses, ctx, cwd,
		run: () => commands.get("tl-init").handler("", ctx),
		initialized: () => existsSync(join(ledger, "config.yaml")),
		makeLedger: () => initLedger(root),
		blockLedgerPath: () => writeFileSync(ledger, "not a directory"),
		unexpectedCliCalls: () => calls.filter((call) => !call.args.includes("--version")),
		refreshCount: () => refreshCount,
		cleanup: () => rmSync(root, { recursive: true, force: true }),
	};
}
