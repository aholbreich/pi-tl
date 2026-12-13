import type { WorkflowAction } from "../../domain/actions.js";

/** `claimed`: Pi already claimed the task for this session before sending the request. */
export function buildTaskWorkflowPrompt(id: string, action: WorkflowAction, options: { claimed?: boolean } = {}): string {
	if (action === "implement") {
		const claim = options.claimed
			? `Pi already claimed ${id} for this session; tl_claim ${id} renews the lease if the work takes long.`
			: `Claim the task with tl_claim before editing; if the claim is rejected, stop and report it.`;
		return `Implement or do task ${id}.

Workflow:
1. Read the task with tl_task (history: true).
2. ${claim}
3. When it's not a trivial new feature task, think about the broader context and potential impacts before making changes.
4. Make focused changes for the task.
5. Run relevant verification.
6. Record meaningful progress and test results with tl_update (note).
7. Set status done with tl_update only when done and verified; otherwise hand off with status blocked, pending_human or released.`;
	}

	if (action === "refine") {
		return `Refine task ${id}.
Think about the broader context and potential impacts before making refinements. Be good Product owner and ensure the task aligns with overall goals.
Read it with tl_task (history: true). Improve title, description, priority, type, tags, references or dependencies if useful. Present proposed refinements first if anything is ambiguous; then apply accepted changes with tl_refine. Do not edit repository files for this action.`;
	}

	if (action === "review") {
		return `Review task ${id} for completeness and readiness.

Read it with tl_task (history: true). Look for missing acceptance criteria, blockers, duplicates, unclear scope, or stale context. Summarize findings and recommended next steps. Do not edit files or change the task unless asked.`;
	}

	return `Plan implementation for task ${id}.

Read it with tl_task (history: true). Produce a concise implementation plan, likely files/areas to inspect, risks, and verification steps. Do not claim the task or edit files yet.`;
}

export function buildCapturePrompt(todos: string): string {
	return `Please turn these rough todos into clean task ledger tasks.

Process:
1. Review the rough todos below.
2. Deduplicate overlapping items and split unrelated work into separate tasks.
3. Infer clear titles, descriptions, priorities, types, useful tags and dependencies between the new tasks.
4. Present the cleaned task list for confirmation before creating tasks if anything is ambiguous or if more than 5 tasks would be created.
5. After confirmation, use tl_create with the approved tasks. Do not create tasks silently.

Rough todos:

${todos}`;
}

export function buildTriagePrompt(): string {
	return `Perform a task ledger triage review.

Process:
1. Use tl_find with view open (and offset to page through long lists) to see every unfinished task; use view all only when finished work matters.
2. For blocked and pending_human tasks, read each with tl_task (history: true) to understand why.
3. Identify:
   - Duplicate or overlapping tasks that should be merged or refined.
   - Gaps: behaviours, workflows, or error cases that have zero task coverage.
   - Tasks with unclear or missing scope (vague titles, empty bodies).
   - Tasks with stale priorities or statuses that no longer reflect reality.
   - Blocked tasks that may be unblockable now, or pending_human tasks that need a nudge.
   - Missing dependency links between related tasks.
4. Summarize your findings in a concise report:
   - Top 3-5 issues ranked by impact.
   - A table of every identified concern with the task id, the issue, and a suggested action.
5. Propose concrete follow-up tasks (tl_create for new work, tl_refine for existing tasks) but do NOT create or edit any tasks yet. Ask me to confirm before making changes.`;
}
