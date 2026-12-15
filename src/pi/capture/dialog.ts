import type { ExtensionContext, Theme } from "@earendil-works/pi-coding-agent";
import { Input, stripTerminalSequences, truncateToWidth, wrapTextWithAnsi } from "@earendil-works/pi-tui";
import { isArrowDown, isArrowUp, isEnter, isEscape, isTab } from "../board/input.js";
import type { Draft } from "./drafts.js";

const OVERLAY = { overlay: true, overlayOptions: { width: 80, anchor: "center" } } as const;

type Idea = { text: string; assist: boolean };

function frame(theme: Theme, width: number, title: string, lines: string[], hints: string) {
	const rule = theme.fg("borderMuted", "─".repeat(width));
	return [theme.fg("accent", theme.bold(title)), rule, ...lines, rule, theme.fg("dim", hints)]
		.map(line => theme.bg("customMessageBg", truncateToWidth(line, width, "…", true)));
}

export function askIdea(ctx: ExtensionContext, initial: string, related?: string) {
	return ctx.ui.custom<Idea | undefined>((tui, theme, _keys, done) => {
		const input = new Input({ placeholder: "Type a task or press Tab to suggest from conversation" });
		input.setValue(initial);
		return {
			get focused() { return input.focused; },
			set focused(value: boolean) { input.focused = value; },
			invalidate: () => input.invalidate(),
			render(width) {
				const title = related ? `New follow-up · references ${related}` : "New task";
				return frame(theme, width, title, input.render(width), "Enter create  ·  Tab AI assist (uses recent chat)  ·  Esc back");
			},
			handleInput(data) {
				if (isEscape(data)) return done(undefined);
				const text = input.getValue().trim();
				if (isTab(data)) return done({ text, assist: true });
				if (isEnter(data)) {
					if (text) done({ text, assist: false });
					return;
				}
				// Pi's single-line Input otherwise concatenates adjacent lines of pasted lists.
				input.handleInput(data.replace(/\r\n?|\n/g, "; "));
				tui.requestRender();
			},
		};
	}, OVERLAY);
}

export function waitForDrafts(ctx: ExtensionContext, generate: (signal: AbortSignal) => Promise<Draft[]>) {
	return ctx.ui.custom<Draft[] | undefined>((_tui, theme, _keys, done) => {
		const controller = new AbortController();
		const signal = ctx.signal ? AbortSignal.any([ctx.signal, controller.signal]) : controller.signal;
		const finish = (drafts?: Draft[]) => {
			if (controller.signal.aborted) return;
			controller.abort();
			done(drafts);
		};
		void generate(signal).then(drafts => finish(signal.aborted ? undefined : drafts), error => {
			if (!signal.aborted) ctx.ui.notify(`AI draft failed: ${stripTerminalSequences(String(error)).slice(0, 250)}`, "error");
			finish();
		});
		return {
			invalidate() {}, dispose: () => controller.abort(),
			render: width => frame(theme, width, "New task", ["Drafting with the current model…"], "Esc cancel"),
			handleInput: data => { if (isEscape(data)) finish(); },
		};
	}, OVERLAY);
}

type Review = "save" | "retry" | "edit" | "back";
export type ReviewState = { drafts: Draft[]; index: number; offset: number };

function reviewKey(state: ReviewState, data: string): Review | undefined {
	if (isEscape(data)) return "back";
	if (isTab(data)) return "retry";
	if (data === "e") return "edit";
	if (isEnter(data) && state.drafts.some(item => item.choice !== "skip")) return "save";
	toggleChoice(state.drafts[state.index]!, data);
	if (data === "j") state.offset++;
	if (data === "k") state.offset = Math.max(0, state.offset - 1);
	return undefined;
}

function toggleChoice(draft: Draft, data: string) {
	if (data === " ") draft.choice = draft.choice === "create" ? "skip" : "create";
	if (!draft.similar) return;
	if (data === "m") draft.choice = draft.choice === "note" ? "skip" : "note";
	if (data === "f") draft.choice = draft.choice === "follow-up" ? "skip" : "follow-up";
}

function preview(draft: Draft, width: number) {
	const { fields, similar } = draft;
	const tags = (fields.tags ?? []).map(tag => `#${tag}`).join(" ");
	const lines = [fields.title, `${fields.priority} · ${fields.type}  ${tags}`];
	if (fields.references?.length) lines.push(`References: ${fields.references.join(", ")}`);
	if (fields.depends_on?.length) lines.push(`Depends on: ${fields.depends_on.join(", ")}`);
	if (fields.description) lines.push(fields.description);
	if (similar) lines.unshift(`Similar: ${similar.id} · ${similar.title} (${similar.status})`);
	return lines.flatMap(line => wrapTextWithAnsi(stripTerminalSequences(line), width));
}

function reviewLines(state: ReviewState, theme: Theme, width: number, height: number) {
	const { drafts, index } = state;
	const draft = drafts[index]!;
	const count = drafts.filter(item => item.choice !== "skip").length;
	const start = Math.max(0, Math.min(index - 1, drafts.length - 3));
	const rows = drafts.slice(start, start + 3).map(({ choice, fields }, i) => {
		const selected = start + i === index;
		return theme.fg(selected ? "accent" : "muted", `${selected ? "▶" : " "} [${choice}] ${fields.title}`);
	});
	if (draft.similar) rows.push(theme.fg("warning", "Space separate  ·  m append note  ·  f follow-up"));
	const lines = preview(draft, width);
	const size = Math.max(1, height - rows.length - 6);
	state.offset = Math.min(state.offset, Math.max(0, lines.length - size));
	const scroll = lines.length > size ? ` · j/k scroll ${state.offset + 1}/${lines.length}` : "";
	const body = [...rows, "", ...lines.slice(state.offset, state.offset + size)];
	return frame(theme, width, `AI drafts · ${index + 1}/${drafts.length}${scroll}`, body,
		`Enter save ${count}  ↑/↓ move  Space toggle  e edit  Tab retry  Esc back`);
}

export function review(ctx: ExtensionContext, state: ReviewState) {
	return ctx.ui.custom<Review>((tui, theme, _keys, done) => ({
		invalidate() {},
		render: width => reviewLines(state, theme, width, tui.terminal.rows),
		handleInput(data) {
			if (isArrowUp(data) || isArrowDown(data)) {
				const delta = isArrowUp(data) ? -1 : 1;
				state.index = (state.index + delta + state.drafts.length) % state.drafts.length;
				state.offset = 0;
			}
			const action = reviewKey(state, data);
			if (action) done(action);
			else tui.requestRender();
		},
	}), OVERLAY);
}
