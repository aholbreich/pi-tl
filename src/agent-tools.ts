import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { Type, type Static } from "typebox";
import { agentActor, formatTask, type LedgerEvent, type LedgerService, type Priority as TaskPriority, type StepReport, type Task, type WriteStep } from "./ledger-service.js";
import { ledgerErrorMessage } from "./ledger-feedback.js";
import { Priority } from "./schemas.js";

/**
 * Agent tools for the task ledger (approved design: docs/agent-tool-surface.md).
 *
 * Six workflow tools instead of one per SDK operation: fewer calls and less
 * prompt. Every write uses the actor of the current Pi session, so the agent
 * never passes an identity. Multi-step tools stop at the first failure and
 * report what is done; nothing is retried.
 */

const MAX_LISTED = 30;

const TaskId = Type.String({ description: "Task ID, e.g. task-a1b" });
const TextList = (description: string) => Type.Optional(Type.Array(Type.String(), { description }));
const literals = <T extends string>(values: readonly T[], description: string) =>
	Type.Union(values.map((value) => Type.Literal(value)), { description });

const VIEWS = ["ready", "active", "blocked", "pending", "stale", "all"] as const;
const STATUSES = ["done", "released", "blocked", "unblocked", "pending_human", "resolved", "cancelled"] as const;
type UpdateStatus = (typeof STATUSES)[number];
const NEEDS_REASON: ReadonlySet<UpdateStatus> = new Set(["blocked", "pending_human", "resolved", "cancelled"]);

const NewTask = Type.Object({
	title: Type.String({ description: "Task title" }),
	description: Type.Optional(Type.String({ description: "Markdown description" })),
	priority: Type.Optional(Priority),
	type: Type.Optional(Type.String({ description: "Task type, e.g. task, bug, chore" })),
	tags: TextList("Tags"),
	references: TextList("Files or URLs"),
	depends_on: TextList("Prerequisite task IDs, or #N for the Nth task of this batch"),
});
type NewTaskInput = Static<typeof NewTask>;

type ToolResult = { content: Array<{ type: "text"; text: string }>; details: Record<string, unknown>; isError?: boolean };
type ToolContext = Pick<ExtensionContext, "cwd" | "sessionManager">;

function result(text: string, details: Record<string, unknown> = {}, isError = false): ToolResult {
	return { content: [{ type: "text", text }], details, isError };
}

function actorOf(ctx: ToolContext): string {
	return agentActor(ctx.sessionManager.getSessionId());
}

/** Turn read failures into a tool error instead of a thrown exception. */
async function guarded(run: () => Promise<ToolResult>): Promise<ToolResult> {
	try {
		return await run();
	} catch (error) {
		return result(ledgerErrorMessage(error), {}, true);
	}
}

function reportText(subject: string, report: StepReport): string {
	const lines = [...report.warnings];
	if (report.done.length) lines.push(`${subject}: ${report.done.join("; ")}.`);
	if (report.failed) {
		lines.push(`${subject}: ${report.failed.step} failed, nothing after it was attempted. ${report.failed.message}`);
	}
	return lines.join("\n") || `${subject}: nothing to do.`;
}

function taskLine(task: Task): string {
	const tags = task.tags?.length ? ` #${task.tags.join(" #")}` : "";
	const claim = task.status === "in_progress" && task.claim?.actor ? ` (claim: ${task.claim.actor})` : "";
	return `${task.id} [${task.priority}] ${task.status}: ${task.title}${tags}${claim}`;
}

export function registerTlTools(pi: ExtensionAPI, ledger: LedgerService): void {
	pi.registerTool({
		name: "tl_find",
		label: "tl:find",
		description: "Find task ledger tasks without changing them. view=ready (default) lists claimable work, highest priority first.",
		promptSnippet: "Find task ledger work: ready, active, blocked, pending, stale or all tasks",
		promptGuidelines: ["Use tl_find before choosing task ledger work, and tl_task to read a task before working on it."],
		parameters: Type.Object({
			view: Type.Optional(literals(VIEWS, "Which tasks to list; default ready")),
			text: Type.Optional(Type.String({ description: "Only tasks whose ID, title or tags contain this text" })),
		}),
		async execute(_id, params, _signal, _onUpdate, ctx) {
			return guarded(async () => {
				const { inventory, ready, stale } = await ledger.readInventory(ctx.cwd);
				const readyIds = new Set(ready.map((task) => task.id));
				const byView: Record<(typeof VIEWS)[number], Task[]> = {
					ready: inventory.filter((task) => task.status === "open" && readyIds.has(task.id)),
					active: inventory.filter((task) => task.status === "in_progress"),
					blocked: inventory.filter((task) => task.status === "blocked"),
					pending: inventory.filter((task) => task.status === "pending_human"),
					stale,
					all: inventory,
				};
				const view = params.view ?? "ready";
				const needle = params.text?.toLowerCase();
				const tasks = byView[view].filter((task) => !needle || [task.id, task.title, ...(task.tags ?? [])].some((value) => value.toLowerCase().includes(needle)));
				const matching = needle ? ` matching "${params.text}"` : "";
				if (tasks.length === 0) return result(`No ${view} tasks${matching}.`, { ids: [] });
				const lines = tasks.slice(0, MAX_LISTED).map(taskLine);
				if (tasks.length > MAX_LISTED) lines.push(`… ${tasks.length - MAX_LISTED} more; narrow with text.`);
				return result(lines.join("\n"), { ids: tasks.map((task) => task.id) });
			});
		},
	});

	pi.registerTool({
		name: "tl_task",
		label: "tl:task",
		description: "Read one task: fields, description and notes; history=true adds its event history.",
		promptSnippet: "Read a task ledger task and optionally its history",
		parameters: Type.Object({ id: TaskId, history: Type.Optional(Type.Boolean({ description: "Include the event history" })) }),
		async execute(_id, params, _signal, _onUpdate, ctx) {
			return guarded(async () => {
				const { task, events } = await ledger.read(ctx.cwd, async (sdk) => ({
					task: await sdk.readTask(params.id),
					events: params.history ? await sdk.history(params.id) : [],
				}));
				const history = events.map(eventLine);
				const text = params.history ? `${formatTask(task)}\n\n## History\n\n${history.join("\n") || "none"}` : formatTask(task);
				return result(text, { id: task.id, status: task.status });
			});
		},
	});

	pi.registerTool({
		name: "tl_claim",
		label: "tl:claim",
		description: "Claim or renew a task for this session before working on it. If the claim is rejected, do not start the task.",
		promptSnippet: "Claim a task ledger task for this session",
		promptGuidelines: ["Use tl_claim before editing files for a task ledger task; if tl_claim is rejected, do not start that task."],
		parameters: Type.Object({ id: TaskId }),
		async execute(_id, params, _signal, _onUpdate, ctx) {
			const actor = actorOf(ctx);
			const messages: string[] = [];
			const claimed = await ledger.claim(ctx.cwd, params.id, actor, (message) => messages.push(message));
			if (!claimed) return result(`${messages.join("\n")}\nDo not start ${params.id}; choose other work with tl_find.`, { id: params.id, claimed: false }, true);
			return result([...messages, `Claimed ${params.id} as ${actor}.`].join("\n"), { id: params.id, claimed: true, actor });
		},
	});

	pi.registerTool({
		name: "tl_update",
		label: "tl:update",
		description: "Add a progress note and/or change the status of a task: done, released, blocked, unblocked, pending_human (ask a question), resolved (record the answer) or cancelled. The note is saved first.",
		promptSnippet: "Record progress on a task ledger task and change its status",
		promptGuidelines: [
			"Use tl_update with a note when you make meaningful progress, and status done only when the task is finished and verified.",
			"Use tl_update status resolved or cancelled only with an answer or agreement the user gave in this conversation.",
		],
		parameters: Type.Object({
			id: TaskId,
			note: Type.Optional(Type.String({ description: "Progress note" })),
			status: Type.Optional(literals(STATUSES, "New status")),
			reason: Type.Optional(Type.String({ description: "Required for blocked and cancelled; the question for pending_human; the answer for resolved" })),
		}),
		async execute(_id, params, _signal, _onUpdate, ctx) {
			if (!params.note && !params.status) return result("Give a note, a status or both.", {}, true);
			if (params.status && NEEDS_REASON.has(params.status) && !params.reason?.trim()) {
				return result(`Status ${params.status} needs a reason.`, {}, true);
			}
			const actor = actorOf(ctx);
			const steps: WriteStep[] = [];
			if (params.note) steps.push({ describe: "note saved", run: (sdk) => sdk.appendNote(params.id, { actor, message: params.note ?? "" }) });
			if (params.status) steps.push({ describe: `status set to ${params.status}`, run: transition(params.id, params.status, actor, params.reason ?? "") });
			const report = await ledger.writeSteps(ctx.cwd, params.id, steps);
			return result(reportText(params.id, report), { id: params.id, ...report }, Boolean(report.failed));
		},
	});

	pi.registerTool({
		name: "tl_create",
		label: "tl:create",
		description: "Create one or more user-approved tasks in order. Reports each task's outcome; tasks already created are never created again.",
		promptSnippet: "Create user-approved task ledger tasks",
		promptGuidelines: ["Use tl_create only after the user has approved the task list; pass the whole approved batch in one call."],
		parameters: Type.Object({ tasks: Type.Array(NewTask, { description: "Tasks to create in order", minItems: 1 }) }),
		async execute(_id, params, _signal, _onUpdate, ctx) {
			const actor = actorOf(ctx);
			const created: Array<string | undefined> = [];
			const lines: string[] = [];
			let failures = 0;
			for (const [index, input] of params.tasks.entries()) {
				const outcome = await createOne(ledger, ctx.cwd, actor, input, created);
				created.push(outcome.id);
				lines.push(`#${index + 1} ${input.title.trim() || "(empty title)"}: ${outcome.text}`);
				if (outcome.failed) failures++;
			}
			const summary = `Created ${created.filter(Boolean).length}/${params.tasks.length} task(s).`;
			const retry = failures ? "\nRetry only the failed or skipped tasks; do not recreate the others." : "";
			return result(`${summary}\n${lines.join("\n")}${retry}`, { created }, failures > 0);
		},
	});

	pi.registerTool({
		name: "tl_refine",
		label: "tl:refine",
		description: "Edit an existing task: title, description, priority, type, tags, references and dependencies.",
		promptSnippet: "Edit a task ledger task's fields, tags, references and dependencies",
		parameters: Type.Object({
			id: TaskId,
			title: Type.Optional(Type.String()),
			description: Type.Optional(Type.String({ description: "Replaces the description" })),
			priority: Type.Optional(Priority),
			type: Type.Optional(Type.String()),
			addTags: TextList("Tags to add"),
			removeTags: TextList("Tags to remove"),
			addReferences: TextList("References to add"),
			removeReferences: TextList("References to remove"),
			addDependsOn: TextList("Prerequisite task IDs to add"),
			removeDependsOn: TextList("Prerequisite task IDs to remove"),
		}),
		async execute(_id, params, _signal, _onUpdate, ctx) {
			const actor = actorOf(ctx);
			const { id, addDependsOn = [], removeDependsOn = [], priority, ...rest } = params;
			const fields = { ...rest, priority: priority as TaskPriority | undefined };
			const steps: WriteStep[] = [];
			if (Object.values(fields).some((value) => value !== undefined)) {
				steps.push({ describe: "fields updated", run: (sdk) => sdk.refine(id, { actor, ...definedOnly(fields) }) });
			}
			for (const target of addDependsOn) steps.push({ describe: `now depends on ${target}`, run: (sdk) => sdk.addDependency(id, target, { actor }) });
			for (const target of removeDependsOn) steps.push({ describe: `no longer depends on ${target}`, run: (sdk) => sdk.removeDependency(id, target, { actor }) });
			if (steps.length === 0) return result("Nothing to change.", {}, true);
			const report = await ledger.writeSteps(ctx.cwd, id, steps);
			return result(reportText(id, report), { id, ...report }, Boolean(report.failed));
		},
	});
}

function eventLine(event: LedgerEvent): string {
	const by = event.actor ? " by " + event.actor : "";
	const value = event.value ? ": " + event.value : "";
	return `- ${event.time} ${event.event}${by}${value}`;
}

function transition(id: string, status: UpdateStatus, actor: string, reason: string): WriteStep["run"] {
	return (sdk) => {
		switch (status) {
			case "done": return sdk.close(id, { actor });
			case "released": return sdk.release(id, { actor });
			case "blocked": return sdk.block(id, { actor, message: reason });
			case "unblocked": return sdk.unblock(id, { actor });
			case "pending_human": return sdk.ask(id, { actor, question: reason });
			case "resolved": return sdk.resolve(id, { actor, message: reason });
			case "cancelled": return sdk.cancel(id, { actor, message: reason });
		}
	};
}

/** exactOptionalPropertyTypes: the SDK rejects explicit undefined fields. */
function definedOnly<T extends Record<string, unknown>>(fields: T): { [K in keyof T]?: Exclude<T[K], undefined> } {
	return Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined)) as { [K in keyof T]?: Exclude<T[K], undefined> };
}

/** Create one task, then link it; batch references (#N) resolve to IDs created earlier in this call. */
async function createOne(ledger: LedgerService, cwd: string, actor: string, input: NewTaskInput, created: ReadonlyArray<string | undefined>) {
	const targets: string[] = [];
	for (const ref of input.depends_on ?? []) {
		const match = /^#(\d+)$/.exec(ref);
		if (!match) {
			targets.push(ref);
			continue;
		}
		const target = created[Number(match[1]) - 1];
		if (!target) return { id: undefined, failed: true, text: `skipped, because ${ref} was not created.` };
		targets.push(target);
	}

	let id: string | undefined;
	const { priority, ...rest } = input;
	delete rest.depends_on;
	// Pi's StringEnum schema is typed loosely; the schema itself restricts the values.
	const fields = { ...rest, priority: priority as TaskPriority | undefined };
	const report = await ledger.writeSteps(cwd, undefined, [{
		describe: "created",
		run: async (sdk) => { id = (await sdk.create({ actor, ...definedOnly(fields), title: input.title })).id; },
	}]);
	if (!id) return { id: undefined, failed: true, text: `not created. ${report.failed?.message ?? ""}`.trim() };

	const createdId = id;
	const links = await ledger.writeSteps(cwd, createdId, targets.map((target) => ({
		describe: `depends on ${target}`,
		run: (sdk) => sdk.addDependency(createdId, target, { actor }),
	})));
	const done = [...report.done, ...links.done];
	const text = links.failed
		? `${createdId} created, but ${links.failed.step} failed: ${links.failed.message}`
		: `${createdId} ${done.join(", ")}.`;
	return { id: createdId, failed: Boolean(links.failed), text: [...report.warnings, ...links.warnings, text].join(" ") };
}
