import { loadTlModule } from "./helpers.mjs";

/** Replay keyboard input against real board components with a deterministic model. */
export function captureDriver(f, options = {}) {
	const { ctx } = f;
	const screens = [], calls = [], inputs = [];
	let cancelRequest;
	const ledger = loadTlModule("infrastructure/create-ledger-port.ts").createLedgerPort();
	ctx.sessionManager = { getBranch: () => options.branch ?? [], getSessionId: () => "session-capture" };
	ctx.model = { id: "fixture" };
	ctx.modelRegistry = { complete: async (_, context, config) => {
		calls.push(context);
		if (options.cancel) setImmediate(cancelRequest);
		if (options.complete) return options.complete(context, config);
		return { content: [{ type: "text", text: JSON.stringify(options.drafts) }] };
	} };
	ctx.ui.custom = factory => new Promise((resolve, reject) => {
		let closed = false;
		const component = factory({ requestRender() {}, terminal: { rows: 24 } }, ctx.ui.theme, {}, value => {
			closed = true;
			resolve(value);
		});
		const screen = component.render(80).join("\n");
		screens.push(screen);
		if (screen.includes("Drafting with")) {
			cancelRequest = () => component.handleInput("\x1b");
			return;
		}
		for (const key of inputs.shift() ?? ["\x1b"]) {
			component.handleInput(key);
			if (closed) return;
		}
		reject(new Error(`No closing input for ${screen}`));
	});
	async function play(shortcut, steps) {
		inputs.push(...steps);
		await f.run(true, undefined, shortcut);
		if (inputs.length) throw new Error(`Unused input: ${JSON.stringify(inputs)}. ${JSON.stringify(f.notifications)}`);
	}
	return {
		screens, calls,
		tasks: async () => (await ledger.readInventory(ctx.cwd)).inventory,
		play: (...steps) => play("alt+l", steps),
		playShortcut: (shortcut, ...steps) => play(shortcut, steps),
	};
}
