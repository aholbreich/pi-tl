import type { ToolDefinition } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import { createOne, type CreateOneOutcome, type NewTaskInput } from "../../application/use-cases/create-tasks.js";
import type { Priority as TaskPriority } from "../../domain/task.js";
import { NewTask } from "./schemas.js";
import { actorOf, result, showNotices, type ToolLedger } from "./tool-context.js";

const CreateParams = Type.Object({ tasks: Type.Array(NewTask, { description: "Tasks to create in order", minItems: 1 }) });

function outcomeText(outcome: CreateOneOutcome): string {
	switch (outcome.kind) {
		case "skipped":
			return `skipped, because ${outcome.reference} was not created.`;
		case "not-created":
			return `not created. ${outcome.message}`.trim();
		case "created": {
			const done = [...outcome.createDone, ...outcome.linkDone];
			const partial = outcome.historyEventFailed && !outcome.linkFailure
				? `${outcome.id} created, but its history event was not recorded; do not create it again. ${outcome.historyEventFailed}`
				: undefined;
			const linked = outcome.linkFailure
				? `${outcome.id} created, but ${outcome.linkFailure.step} failed: ${outcome.linkFailure.message}`
				: `${outcome.id} ${done.join(", ")}.`;
			const text = partial !== undefined ? [partial, ...outcome.linkDone.map((step) => `${step}.`)].join(" ") : linked;
			return text;
		}
	}
}

export function buildTlCreate(ledger: ToolLedger): ToolDefinition<typeof CreateParams> {
	return {
		name: "tl_create",
		label: "tl:create",
		description: "Create one or more user-approved tasks in order. Reports each task's outcome; tasks already created are never created again.",
		promptSnippet: "Create user-approved task ledger tasks",
		promptGuidelines: ["Use tl_create only after the user has approved the task list; pass the whole approved batch in one call."],
		parameters: CreateParams,
		async execute(_id, params, _signal, _onUpdate, ctx) {
			const actor = actorOf(ctx);
			const created: Array<string | undefined> = [];
			const lines: string[] = [];
			let failures = 0;
			for (const [index, input] of params.tasks.entries()) {
				const taskInput: NewTaskInput = {
					title: input.title,
					description: input.description,
					priority: input.priority as TaskPriority | undefined,
					type: input.type,
					tags: input.tags,
					references: input.references,
					depends_on: input.depends_on,
				};
				const outcome = await createOne(ledger, ctx.cwd, actor, taskInput, created);
				if (outcome.kind === "created") showNotices(ctx, outcome.notices);
				created.push(outcome.kind === "created" ? outcome.id : undefined);
				lines.push(`#${index + 1} ${input.title.trim() || "(empty title)"}: ${outcomeText(outcome)}`);
				if (outcome.kind !== "created" || outcome.linkFailure) failures++;
			}
			const summary = `Created ${created.filter(Boolean).length}/${params.tasks.length} task(s).`;
			const retry = failures ? "\nRetry only the failed or skipped tasks; do not recreate the others." : "";
			return result(`${summary}\n${lines.join("\n")}${retry}`, { created }, failures > 0);
		},
	};
}
