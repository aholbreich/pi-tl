import type { WorkflowAction } from "../../domain/actions.js";

export type TaskWorkflow = WorkflowAction | "resume";

/** `claimed`: Pi already claimed the task for this session before sending the request. */
export function buildTaskWorkflowPrompt(id: string, action: TaskWorkflow, options: { claimed?: boolean } = {}): string {
	if (action === "implement" || action === "resume") {
		const claim = options.claimed
			? `Pi already claimed ${id} for this session; tl_claim ${id} renews the lease if the work takes long.`
			: `Claim the task with tl_claim before editing; if the claim is rejected, stop and report it.`;
		const resume = action === "resume";
		return `${resume ? "Continue" : "Implement or do"} task ${id}.

Workflow:
1. Read the task with tl_task (history: true)${resume ? " and review the latest answer before continuing" : ""}.
2. ${claim}
3. When it's not a trivial new feature task, think about the broader context and potential impacts before making changes.
4. Make focused changes for the task.
5. Run relevant verification.
6. Record meaningful progress and test results with tl_update (note).
7. Set status done with tl_update only when done and verified; otherwise hand off with status blocked, pending_human or released.`;
	}

	return `Refine task ${id} so it is ready to implement. Act as a product owner: keep the task aligned with the project's goals.

Workflow:
1. Read it with tl_task (history: true). You may read repository files for context; do not edit them.
2. Check readiness: blockers (unfinished prerequisites, open questions), likely duplicates or overlapping open tasks (a targeted tl_find with text), and references or assumptions that no longer match the code.
3. Clarify title, type, priority, tags, references and dependencies.
4. If the description lacks them, add acceptance criteria (observable outcomes that define done) and, for non-trivial work, a short Approach section: affected areas, key steps, risks and verification.
5. If the task is too large for one focused session, propose splitting it into smaller tasks with dependencies.
6. Present proposals first when anything is ambiguous or you suggest splitting, merging or cancelling; apply only accepted changes, with tl_refine (and tl_create for splits). Report findings even when nothing changes.`;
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
