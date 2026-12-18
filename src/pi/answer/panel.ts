import { getSelectListTheme, type ExtensionContext, type Theme } from "@earendil-works/pi-coding-agent";
import { CURSOR_MARKER, Editor, matchesKey, stripTerminalSequences, truncateToWidth, visibleWidth, wrapTextWithAnsi, type TUI } from "@earendil-works/pi-tui";
import { ledgerErrorMessage } from "../../application/ledger-errors.js";
import { markdownLines } from "../board/markdown.js";
import { QuestionInbox, requestKey, type AnswerLedger } from "./inbox.js";

type AnswerResult = boolean | { resume: string };

export async function openAnswerPanel(ledger: AnswerLedger, ctx: ExtensionContext, id: string): Promise<AnswerResult> {
	const inbox = await QuestionInbox.open(ledger, ctx, id);
	if (!inbox) return false;
	return ctx.ui.custom<AnswerResult>((tui, theme, _keys, done) => new AnswerPanel(tui, theme, inbox, ctx, done), {
		overlay: true,
		overlayOptions: { width: 80, anchor: "center" },
		blocked: { kind: "question", message: "Answer pending questions" },
	});
}

/** Question and context keep independent positions across Tab and terminal resizes. */
class ReadingPage {
	private offset = 0;
	private size = 1;

	move(direction: -1 | 1) {
		this.offset = Math.max(0, this.offset + direction * this.size);
	}

	show(lines: string[], available: number) {
		this.size = Math.max(1, available);
		this.offset = Math.min(this.offset, Math.max(0, lines.length - this.size));
		const end = Math.min(this.offset + this.size, lines.length);
		const hint = lines.length > this.size ? `PgUp/PgDn ${this.offset + 1}–${end}/${lines.length}` : "";
		return { lines: lines.slice(this.offset, end), hint, more: end < lines.length };
	}
}

class AnswerPanel {
	readonly capturesViewportInput = true;
	private readonly drafts = new Map<string, Editor>();
	private editor: Editor;
	private question = new ReadingPage();
	private context = new ReadingPage();
	private expanded = false;
	private cachedBody: { width: number; lines: string[] } | undefined;
	private busy: string | undefined;
	private saved = false;
	private error: string | undefined;

	constructor(
		private readonly tui: TUI,
		private readonly theme: Theme,
		private readonly inbox: QuestionInbox,
		private readonly ctx: ExtensionContext,
		private readonly done: (result: AnswerResult) => void,
	) {
		this.editor = this.draft();
	}

	/** Retain caret, undo and pasted text separately for each pending request. */
	private draft(): Editor {
		const key = requestKey(this.inbox.current);
		const draft = this.drafts.get(key);
		if (draft) return draft;
		const editor = new Editor(this.tui, { borderColor: line => this.theme.fg("borderMuted", line), selectList: getSelectListTheme() });
		// Editor's built-in submit clears the draft before an async write can fail.
		editor.disableSubmit = true;
		editor.onChange = () => { this.error = undefined; };
		this.drafts.set(key, editor);
		return editor;
	}

	get focused() { return this.editor.focused; }
	set focused(value: boolean) { this.editor.focused = value; }
	invalidate() {
		this.cachedBody = undefined;
		this.editor.invalidate();
	}

	handleInput(data: string) {
		if (this.busy) return;
		if (matchesKey(data, "escape")) return this.done(this.saved);
		if (this.inbox.multiple && matchesKey(data, "f3")) return this.move(-1);
		if (this.inbox.multiple && matchesKey(data, "f4")) return this.move(1);
		if (matchesKey(data, "ctrl+enter") || matchesKey(data, "f2")) return this.submit("resume");
		if (matchesKey(data, "enter") && data !== "\n") return this.submit("save");
		this.edit(data);
	}

	private edit(data: string) {
		const page = this.expanded ? this.context : this.question;
		if (matchesKey(data, "tab")) this.expanded = !this.expanded;
		else if (matchesKey(data, "pageUp")) page.move(-1);
		else if (matchesKey(data, "pageDown")) page.move(1);
		else if (matchesKey(data, "shift+enter") || data === "\n") this.editor.insertTextAtCursor("\n");
		else this.editor.handleInput(data);
		this.tui.requestRender();
	}

	private async move(direction: -1 | 1, afterSave = false) {
		this.busy = "Loading…";
		this.tui.requestRender();
		try {
			if (!await this.inbox.move(direction)) return this.done(this.saved);
			const focused = this.focused;
			this.editor.focused = false;
			this.editor = this.draft();
			this.editor.focused = focused;
			this.question = new ReadingPage();
			this.context = new ReadingPage();
			this.invalidate();
			this.error = undefined;
		} catch (error) {
			// Never offer to resubmit an answer that was already committed.
			if (afterSave) {
				this.ctx.ui.notify(`Could not refresh questions: ${ledgerErrorMessage(error)}`, "error");
				return this.done(true);
			}
			this.error = ledgerErrorMessage(error);
		}
		this.busy = undefined;
		this.tui.requestRender();
	}

	private async submit(action: "save" | "resume") {
		const text = this.editor.getExpandedText().trim();
		if (!text) {
			this.error = "Enter an answer first.";
			this.tui.requestRender();
			return;
		}
		this.busy = "Saving…";
		this.tui.requestRender();
		try {
			this.error = await this.inbox.save(text);
		} catch (error) {
			this.error = ledgerErrorMessage(error);
		}
		if (this.error !== undefined) {
			this.busy = undefined;
			this.tui.requestRender();
			return;
		}
		const { id } = this.inbox.current;
		if (action === "resume") return this.done({ resume: id });
		this.saved = true;
		this.drafts.delete(requestKey(this.inbox.current));
		this.ctx.ui.notify(`Answered ${id}; it is open again.`, "info");
		await this.move(1, true);
	}

	render(width: number): string[] {
		const { theme, inbox } = this;
		const task = inbox.current;
		const height = this.tui.terminal.rows;
		const framed = width >= 24 && height >= 14;
		const inner = framed ? width - 4 : Math.max(1, width);
		const title = stripTerminalSequences(`${task.id} · ${task.title}`).replace(/\s+/g, " ");
		const navigation = inbox.multiple ? `F3 ‹ ${inbox.position} › F4` : "";
		const prefix = !framed && navigation ? theme.fg("accent", `${navigation}  `) : "";
		const heading = prefix + theme.fg("warning", theme.bold("?")) + theme.fg("dim", ` ${title}`);
		const message = this.busy ?? this.error;
		const footer = this.footer(inner, height, message);
		const available = height - footer.length - (framed ? 3 : 1);
		const editor = this.editorLines(inner, available - (this.expanded ? 4 : 2));
		const reading = this.readingLines(inner, available - editor.length);
		const rows = [heading, ...reading, ...editor, ...footer];
		const border = theme.fg("borderMuted", "│");
		const lines = rows.map(line => {
			const fitted = truncateToWidth(line, inner, "…", true);
			return framed ? `${border} ${fitted} ${border}` : fitted;
		});
		if (framed) {
			const label = `Answer question ${navigation}`.trimEnd();
			const caption = visibleWidth(label) <= width - 5 ? label : truncateToWidth(navigation, width - 5, "…");
			lines.unshift(theme.fg("borderMuted", `╭─ ${caption} ${"─".repeat(width - 5 - visibleWidth(caption))}╮`));
			lines.push(theme.fg("borderMuted", `╰${"─".repeat(width - 2)}╯`));
		}
		return lines.map(line => theme.bg("customMessageBg", line));
	}

	private readingLines(width: number, available: number): string[] {
		const question = wrapTextWithAnsi(stripTerminalSequences(this.inbox.current.pending.question).replace(/\r\n?/g, "\n"), width);
		const minForGaps = this.expanded ? 9 : 6;
		const gap = available >= minForGaps ? [""] : [];
		const space = available - 2 * gap.length - 1; // Leave the editor label in place.
		const context = this.expanded ? this.contextLines(width) : undefined;
		// Reserve most of the space for a long description, but give unused rows back to the question.
		const questionSize = context ? Math.max(Math.floor(space / 3), space - context.length - 1) : space;
		const prompt = this.question.show(question, questionSize);
		if (context && prompt.more) {
			const last = prompt.lines.length - 1;
			prompt.lines[last] = truncateToWidth(`${prompt.lines[last]}…`, width, "…");
		}
		const rows = [...gap, ...prompt.lines.map(line => this.theme.fg("text", line)), ...gap];
		if (context) {
			const body = this.context.show(context, space - prompt.lines.length - 1);
			const label = body.hint && width >= 32 ? `Context · ${body.hint}` : body.hint || "Task context";
			rows.push(this.theme.fg("accent", label), ...body.lines);
		}
		const label = !this.expanded && prompt.hint ? prompt.hint : "Your answer";
		rows.push(this.theme.fg("accent", label));
		return rows;
	}

	/** The task body already includes notes. Only lay it out on demand, not on every keystroke. */
	private contextLines(width: number): string[] {
		if (this.cachedBody?.width === width) return this.cachedBody.lines;
		const { body: markdown, description } = this.inbox.current;
		const body = stripTerminalSequences(markdown || description || "").trim();
		if (!body.replace(/^## (Description|Notes)\s*$/gm, "").trim()) return [this.theme.fg("dim", "No description or notes.")];
		const lines = markdownLines(body, width).flatMap(line => {
			const styled = line.map(({ color, text, bold }) => this.theme.fg(color, bold ? this.theme.bold(text) : text)).join("");
			return wrapTextWithAnsi(styled, width);
		});
		this.cachedBody = { width, lines };
		return lines;
	}

	/** On very short terminals, keep the cursor and at least one question line in view. */
	private editorLines(width: number, available: number): string[] {
		const lines = this.editor.render(width);
		if (lines.length <= available) return lines;
		const body = lines.slice(1, -1);
		const cursor = body.findIndex(line => line.includes(CURSOR_MARKER));
		const size = Math.max(1, available);
		const start = Math.max(0, cursor - size + 1);
		return body.slice(start, start + size);
	}

	private footer(width: number, height: number, message?: string): string[] {
		const toggle = this.expanded ? "Tab hide context" : "Tab context";
		const save = this.inbox.multiple ? "Enter save & next" : "Enter save only";
		const actions = `${save}  ·  Ctrl+Enter or F2 save and resume`;
		const editing = `Shift+Enter newline  ·  ${toggle}  ·  Esc back`;
		const hints: string[] = [];
		if (height < 12) {
			if (!message) hints.push(width >= actions.length ? actions : "Enter save F2 resume");
		} else if (width >= actions.length) {
			hints.push(actions, editing);
		} else {
			hints.push("Enter save  Esc back", "Ctrl+Enter/F2 resume", toggle);
			if (height >= 16) hints.push("Shift+Enter newline");
		}
		const lines = hints.map(line => this.theme.fg("dim", line));
		if (message) lines.unshift(this.theme.fg("warning", stripTerminalSequences(message).replace(/\s+/g, " ")));
		return lines;
	}
}
