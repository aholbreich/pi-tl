import type { ExtensionContext, Theme } from "@earendil-works/pi-coding-agent";
import { groupIntoSections, type BoardSection } from "./board-sections.js";
import { boardEntries, BoardState, type BoardSelection } from "./board-state.js";
import { PANEL_CHROME_WIDTH, renderBoard } from "./board-view.js";
import { ledgerErrorMessage } from "./ledger-feedback.js";
import type { LedgerService } from "./ledger-service.js";

const BOARD_OVERLAY_WIDTH = 80;

type BoardTui = { requestRender(): void };

/** Load the ledger and show the board until the user closes it or picks an action. */
export async function openTaskLedgerBoard(ledger: LedgerService, ctx: ExtensionContext): Promise<BoardSelection | undefined> {
	const { cwd } = ctx;
	let sections: BoardSection[];
	try {
		const { inventory, ready, stale } = await ledger.readInventory(cwd);
		sections = groupIntoSections(inventory, ready, stale);
	} catch (error) {
		ctx.ui.notify(ledgerErrorMessage(error), "error");
		return undefined;
	}
	if (boardEntries(sections).length === 0) {
		ctx.ui.notify("No task ledger tasks found.", "info");
		return undefined;
	}

	return ctx.ui.custom<BoardSelection | undefined>(
		(tui, theme, _keybindings, done) =>
			new TaskLedgerBoardComponent(tui, theme, sections, (id) => ledger.showTask(cwd, id).catch(ledgerErrorMessage), done),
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
