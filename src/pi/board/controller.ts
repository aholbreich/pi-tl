import type { ExtensionContext, Theme } from "@earendil-works/pi-coding-agent";
import { matchesKey } from "@earendil-works/pi-tui";
import { ANSWER_KEY, BOARD_KEY } from "../shared/keys.js";
import { groupIntoSections, type BoardSection } from "../../domain/sections.js";
import { BoardState, type BoardCallbacks, type BoardFocus, type BoardSelection } from "./state.js";
import { PANEL_CHROME_WIDTH, renderBoard } from "./view.js";
import { ledgerErrorMessage } from "../../application/ledger-errors.js";
import type { LedgerPort } from "../../application/ledger-port.js";
import type { DetailsContent } from "./details.js";
import { BoardLayout } from "./layout.js";

type BoardLedger = Pick<LedgerPort, "readInventory" | "readDetails">;
type BoardResult = (BoardSelection & { focus?: BoardFocus }) | undefined;

type BoardTui = { requestRender(): void; terminal?: { columns: number; rows: number } };

/** Load the ledger and show the board until the user closes it or picks an action. */
export async function openTaskLedgerBoard(ledger: BoardLedger, ctx: ExtensionContext, focus?: BoardFocus): Promise<BoardResult> {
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
	return ctx.ui.custom<BoardResult>(
		(tui, theme, _keybindings, done) => {
			const finish: BoardCallbacks["done"] = (selection, position) => done(selection && position ? { ...selection, focus: position } : selection);
			return new TaskLedgerBoardComponent(tui, theme, sections, loadDetails, finish, { focus, layout });
		},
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
		private readonly done: BoardCallbacks["done"],
		{ focus, layout = new BoardLayout() }: { focus?: BoardFocus | undefined; layout?: BoardLayout } = {},
	) {
		this.layout = layout;
		layout.terminal = tui.terminal;
		this.state = new BoardState(sections, layout.preset.width - PANEL_CHROME_WIDTH, {
			requestRender: () => tui.requestRender(),
			loadDetails,
			done,
		});
		if (focus) this.state.restoreFocus(focus);
	}

	render(width: number): string[] {
		this.layout.resize(width);
		const preset = this.layout.preset;
		const height = this.layout.heightFor(this.state.isShowingDetails);
		return renderBoard(this.state, this.theme, Math.min(width, preset.width), preset.name, height);
	}

	handleInput(data: string): void {
		if (matchesKey(data, BOARD_KEY)) {
			this.done(undefined);
			return;
		}
		if (matchesKey(data, ANSWER_KEY)) {
			this.state.answerSelected();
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
