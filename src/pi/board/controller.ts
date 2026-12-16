import type { ExtensionContext, Theme } from "@earendil-works/pi-coding-agent";
import { matchesKey } from "@earendil-works/pi-tui";
import { BOARD_KEY } from "../shared/keys.js";
import { groupIntoSections, type BoardSection } from "../../domain/sections.js";
import { BoardState, type BoardSelection } from "./state.js";
import { PANEL_CHROME_WIDTH, renderBoard } from "./view.js";
import { ledgerErrorMessage } from "../../application/ledger-errors.js";
import type { LedgerPort } from "../../application/ledger-port.js";
import type { DetailsContent } from "./details.js";
import { BoardLayout } from "./layout.js";

type BoardLedger = Pick<LedgerPort, "readInventory" | "readDetails">;

type BoardTui = { requestRender(): void; terminal?: { columns: number; rows: number } };

/** Load the ledger and show the board until the user closes it or picks an action. */
export async function openTaskLedgerBoard(ledger: BoardLedger, ctx: ExtensionContext, focusId?: string): Promise<BoardSelection | undefined> {
	const { cwd } = ctx;
	let sections: BoardSection[];
	try {
		const { inventory, ready, stale } = await ledger.readInventory(cwd);
		sections = groupIntoSections(inventory, ready, stale);
	} catch (error) {
		ctx.ui.notify(ledgerErrorMessage(error), "error");
		return undefined;
	}

	const dependencyStatuses = new Map(sections.flatMap(({ tasks }) => tasks.map((task) => [String(task.id), String(task.status)] as const)));
	const loadDetails = (id: string) => ledger.readDetails(cwd, id, true).then(({ task, events }) => ({ task, events, dependencyStatuses }));
	const layout = new BoardLayout(ledger, ctx.sessionManager?.getSessionId());
	return ctx.ui.custom<BoardSelection | undefined>(
		(tui, theme, _keybindings, done) => new TaskLedgerBoardComponent(tui, theme, sections, loadDetails, done, { focusId, layout }),
		{
			overlay: true,
			overlayOptions: {
				// Pi retains this object and resolves both dimensions on every frame.
				get width() { return layout.preset.width; },
				get maxHeight() { return layout.preset.maxHeight; },
				anchor: "center",
			},
		},
	);
}

/** Pi TUI component that connects the board state with its view. */
export class TaskLedgerBoardComponent {
	private readonly state: BoardState;
	private readonly layout: BoardLayout;

	constructor(
		private readonly tui: BoardTui,
		private readonly theme: Theme,
		sections: BoardSection[],
		loadDetails: (id: string) => Promise<DetailsContent>,
		private readonly done: (result: BoardSelection | undefined) => void,
		{ focusId, layout = new BoardLayout() }: { focusId?: string | undefined; layout?: BoardLayout } = {},
	) {
		this.layout = layout;
		layout.terminal = tui.terminal;
		this.state = new BoardState(sections, layout.preset.width - PANEL_CHROME_WIDTH, {
			requestRender: () => tui.requestRender(),
			loadDetails,
			done,
		}, focusId);
	}

	render(width: number): string[] {
		this.layout.resize(width);
		const preset = this.layout.preset;
		return renderBoard(this.state, this.theme, Math.min(width, preset.width), preset.name, this.layout.height);
	}

	handleInput(data: string): void {
		if (matchesKey(data, BOARD_KEY)) {
			this.done(undefined);
			return;
		}
		if (data === "w") {
			this.layout.cycle();
			this.tui.requestRender();
			return;
		}
		this.state.handleInput(data);
	}

	invalidate(): void {}
}
