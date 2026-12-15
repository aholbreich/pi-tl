import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import { createOne, type NewTaskInput } from "../../application/use-cases/create-tasks.js";
import { parseRawTaskEdit, rawTaskDocument, withProblemComments } from "../../application/use-cases/task-raw-edit.js";
import { HUMAN_ACTOR } from "../../domain/claims.js";
import type { Task } from "../../domain/task.js";
import type { CommandDeps } from "../commands/types.js";
import { notifier } from "../commands/workflow.js";
import { askIdea, review, waitForDrafts, type ReviewState } from "./dialog.js";
import { suggest, type Draft } from "./drafts.js";

async function editDraft(ctx: ExtensionContext, draft: Draft, inventory: Task[]) {
	const fields = draft.fields;
	const task: Task = {
		id: "draft", status: "open", body: "", title: fields.title, description: fields.description ?? "",
		priority: fields.priority ?? "medium", type: fields.type ?? "task", tags: fields.tags ?? [],
		references: fields.references ?? [], depends_on: fields.depends_on ?? [],
	};
	let text = rawTaskDocument(task);
	while (true) {
		const edited = await ctx.ui.editor("Edit draft · return to preview", text);
		if (edited === undefined) return;
		const parsed = parseRawTaskEdit(edited, task, inventory);
		if ("errors" in parsed) {
			text = withProblemComments(edited, parsed.errors);
			continue;
		}
		const { dependencies, ...metadata } = parsed.edit.metadata;
		draft.fields = { ...metadata, description: parsed.edit.description, depends_on: dependencies };
		return;
	}
}

async function assisted(deps: CommandDeps, ctx: ExtensionContext, idea: string, related?: string) {
	let inventory: Task[] = [];
	const generate = async (signal: AbortSignal) => {
		inventory = (await deps.ledger.readInventory(ctx.cwd)).inventory;
		const parent = related ? await deps.ledger.readTask(ctx.cwd, related) : undefined;
		signal.throwIfAborted();
		return suggest(ctx, idea, parent, inventory, signal);
	};
	let drafts = await waitForDrafts(ctx, generate);
	const state: ReviewState = { drafts: [], index: 0, offset: 0 };
	while (drafts) {
		state.drafts = drafts;
		const action = await review(ctx, state);
		if (action === "save") return drafts.filter(draft => draft.choice !== "skip");
		if (action === "back") return undefined;
		if (action === "edit") await editDraft(ctx, drafts[state.index]!, inventory);
		if (action === "retry") {
			drafts = await waitForDrafts(ctx, generate) ?? drafts;
			state.index = 0;
			state.offset = 0;
		}
	}
	return undefined;
}

async function saveDraft({ ledger }: CommandDeps, ctx: ExtensionContext, { fields, similar, choice }: Draft) {
	const notify = notifier(ctx);
	if (choice === "note" && similar) {
		const message = [fields.title, fields.description].filter(Boolean).join("\n\n");
		const saved = await ledger.changeAs(HUMAN_ACTOR, ctx.cwd, similar.id, notify,
			(store, actor) => store.appendNote(similar.id, { actor, message }));
		return saved ? similar.id : undefined;
	}
	const input: NewTaskInput = { ...fields };
	if (choice === "follow-up" && similar) input.references = [...new Set([...(fields.references ?? []), similar.id])];
	const outcome = await createOne(ledger, ctx.cwd, HUMAN_ACTOR, input, []);
	if (outcome.kind !== "created") {
		notify(`Not created: ${fields.title}. ${outcome.kind === "skipped" ? outcome.reference : outcome.message}`, "error");
		return undefined;
	}
	for (const warning of outcome.warnings) notify(warning, "warning");
	if (outcome.historyEventFailed) notify(`${outcome.id} created without history: ${outcome.historyEventFailed}`, "warning");
	if (outcome.linkFailure) notify(`${outcome.id} created but ${outcome.linkFailure.step} failed: ${outcome.linkFailure.message}`, "warning");
	return outcome.id;
}

async function saveSelection(deps: CommandDeps, ctx: ExtensionContext, drafts: Draft[]) {
	const saved: string[] = [];
	for (const draft of drafts) {
		const id = await saveDraft(deps, ctx, draft);
		if (id) saved.push(id);
	}
	if (saved.length) await deps.onLedgerChanged?.(ctx);
	return saved[0];
}

/** No writes until Enter, either on the manual title or the reviewed selection. */
export async function newTasks(deps: CommandDeps, ctx: ExtensionContext, related?: string): Promise<string | undefined> {
	let text = "";
	while (!ctx.signal?.aborted) {
		const idea = await askIdea(ctx, text, related);
		if (!idea) return undefined;
		text = idea.text;
		const manual: Draft = { fields: { title: text, references: related ? [related] : [] }, choice: "create", similar: undefined };
		const drafts = idea.assist ? await assisted(deps, ctx, text, related) : [manual];
		if (!drafts || ctx.signal?.aborted) continue;
		return saveSelection(deps, ctx, drafts);
	}
	return undefined;
}
