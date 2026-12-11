import type { ExtensionAPI, ExtensionContext, Theme } from "@earendil-works/pi-coding-agent";
import { groupIntoSections, type BoardSection } from "./board-sections.js";
import { boardEntries, BoardState, type BoardSelection } from "./board-state.js";
import { PANEL_CHROME_WIDTH, renderBoard } from "./board-view.js";
import { listTasks, showTask } from "./ledger-queries.js";

const BOARD_OVERLAY_WIDTH = 80;

type BoardTui = { requestRender(): void };

/** Load the ledger and show the board until the user closes it or picks an action. */
export async function openTaskLedgerBoard(pi: ExtensionAPI, ctx: ExtensionContext, execCtx?: Pick<ExtensionContext, "cwd" | "signal">): Promise<BoardSelection | undefined> {
	let sections: BoardSection[];
	try {
		sections = await loadBoardSections(pi, execCtx ?? ctx);
	} catch (error) {
		ctx.ui.notify(error instanceof Error ? error.message : String(error), "error");
		return undefined;
	}
	if (boardEntries(sections).length === 0) {
		ctx.ui.notify("No task ledger tasks found.", "info");
		return undefined;
	}

	return ctx.ui.custom<BoardSelection | undefined>(
		(tui, theme, _keybindings, done) =>
			new TaskLedgerBoardComponent(tui, theme, sections, (id) => showTask(pi, ctx, id), done),
		{
			overlay: true,
			overlayOptions: {
				width: BOARD_OVERLAY_WIDTH,
				maxHeight: "80%",
				anchor: "center",
			},
		},
	);
}

async function loadBoardSections(pi: ExtensionAPI, ctx: Pick<ExtensionContext, "cwd" | "signal">): Promise<BoardSection[]> {
	const [inventory, ready, stale] = await Promise.all([
		listTasks(pi, ctx, ["list", "--all", "--json"]),
		listTasks(pi, ctx, ["ready", "--json"]),
		listTasks(pi, ctx, ["stale", "--json"]),
	]);
	return groupIntoSections(inventory, ready, stale);
}

/** Pi TUI component that connects the board state with its view. */
export class TaskLedgerBoardComponent {
	private readonly state: BoardState;

	constructor(
		tui: BoardTui,
		private readonly theme: Theme,
		sections: BoardSection[],
		loadDetails: (id: string) => Promise<string>,
		done: (result: BoardSelection | undefined) => void,
	) {
		this.state = new BoardState(sections, BOARD_OVERLAY_WIDTH - PANEL_CHROME_WIDTH, {
			requestRender: () => tui.requestRender(),
			loadDetails,
			done,
		});
	}

	render(width: number): string[] {
		this.state.resizeDetails(width - PANEL_CHROME_WIDTH);
		return renderBoard(this.state, this.theme, width);
	}

	handleInput(data: string): void {
		this.state.handleInput(data);
	}

	invalidate(): void {}
}
