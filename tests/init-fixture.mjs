import { initLedger } from "@aholbreich/tl-sdk";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadTlModule } from "./helpers.mjs";

/** Drive real command, board and startup handlers in an isolated checkout and Pi profile. */
export function createInitFixture(options = {}) {
	const temp = mkdtempSync(join(tmpdir(), "pi-tl-setup-"));
	const root = join(temp, "repo");
	const cwd = options.child ? join(root, "packages", "worker") : root;
	mkdirSync(cwd, { recursive: true });
	if (!options.nonGit) mkdirSync(join(root, ".git"));
	const notifications = [], confirmations = [], prompts = [], boards = [], editors = [], messages = [];
	const commands = new Map(), shortcuts = new Map(), events = new Map();
	let refreshCount = 0;
	const pi = {
		on: (event, handler) => events.set(event, handler),
		registerCommand: (name, command) => commands.set(name, command),
		registerShortcut: (key, shortcut) => shortcuts.set(key, shortcut),
		registerTool() {},
		sendUserMessage: message => messages.push(message),
		exec: () => { throw new Error("unexpected process"); },
	};
	const theme = { fg: (_, text) => text, bg: (_, text) => text, bold: text => text };
	const ctx = {
		cwd, mode: "tui", hasUI: true, isIdle: () => true,
		ui: {
			theme,
			select: async (title, labels) => { prompts.push({ title, labels }); return labels[options.choice ?? 0]; },
			confirm: async (title, message) => {
				confirmations.push({ title, message });
				return options.confirm ?? true;
			},
			custom: async factory => {
				let result;
				const board = factory({ requestRender() {} }, theme, {}, value => { result = value; });
				boards.push(board.render(80).join("\n"));
				board.handleInput(options.key ?? "\x1b");
				return result;
			},
			editor: async (_, initial) => { editors.push(initial); return "Fix login"; },
			notify: (message, level) => notifications.push({ message, level }),
			setStatus: () => { refreshCount++; }, setWidget() {},
		},
	};
	function load() {
		events.get("session_shutdown")?.();
		const previous = process.env.PI_CODING_AGENT_DIR;
		try {
			process.env.PI_CODING_AGENT_DIR = join(temp, "profile");
			loadTlModule("index.ts").default(pi);
		} finally {
			if (previous === undefined) delete process.env.PI_CODING_AGENT_DIR;
			else process.env.PI_CODING_AGENT_DIR = previous;
		}
	}
	load();
	return {
		notifications, confirmations, cwd, root, prompts, boards, editors, messages, commands, shortcuts, ctx, load,
		start: (reason = "startup") => events.get("session_start")({ reason }, ctx),
		run: (confirm, key, shortcut = "alt+l") => {
			options.confirm = confirm;
			options.key = key;
			return shortcuts.get(shortcut).handler(ctx);
		},
		initialized: (dir = cwd) => existsSync(join(dir, ".tl", "config.yaml")),
		makeParentLedger: () => initLedger(root),
		blockLedgerPath: () => writeFileSync(join(cwd, ".tl"), "not a directory"),
		refreshCount: () => refreshCount,
		cleanup: () => { events.get("session_shutdown")(); rmSync(temp, { recursive: true, force: true }); },
	};
}
