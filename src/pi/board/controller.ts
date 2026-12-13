import type { ExtensionContext, Theme } from "@earendil-works/pi-coding-agent";
import { groupIntoSections, type BoardSection } from "../../domain/sections.js";
import { boardEntries, BoardState, type BoardSelection } from "./state.js";
import { PANEL_CHROME_WIDTH, renderBoard } from "./view.js";
import { ledgerErrorMessage } from "../../application/ledger-errors.js";
import type { LedgerPort } from "../../application/ledger-port.js";
import type { DetailsContent } from "./details.js";

const BOARD_OVERLAY_WIDTH = 80;

type BoardLedger = Pick<LedgerPort, "readInventory" | "readDetails">;

type BoardTui = { requestRender(): void };

/** Load the ledger and show the board until the user closes it or picks an action. */
export async function openTaskLedgerBoard(ledger: BoardLedger, ctx: ExtensionContext): Promise<BoardSelection | undefined> {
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

	const dependencyStatuses = new Map(sections.flatMap(({ tasks }) => tasks.map((task) => [String(task.id), String(task.status)] as const)));
	const loadDetails = (id: string) => ledger.readDetails(cwd, id, true).then(({ task, events }) => ({ task, events, dependencyStatuses }));
	return ctx.ui.custom<BoardSelection | undefined>(
		(tui, theme, _keybindings, done) => new TaskLedgerBoardComponent(tui, theme, sections, loadDetails, done),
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
		loadDetails: (id: string) => Promise<DetailsContent>,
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
