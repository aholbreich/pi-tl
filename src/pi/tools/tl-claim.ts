import type { ToolDefinition } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import { TaskId } from "./schemas.js";
import { actorOf, result, showNotices, type ToolLedger } from "./tool-context.js";

const ClaimParams = Type.Object({ id: TaskId });

export function buildTlClaim(ledger: ToolLedger): ToolDefinition<typeof ClaimParams> {
	return {
		name: "tl_claim",
		label: "tl:claim",
		description: "Claim or renew a task for this session before working on it. If the claim is rejected, do not start the task.",
		promptSnippet: "Claim a task ledger task for this session",
		promptGuidelines: ["Use tl_claim before editing files for a task ledger task; if tl_claim is rejected, do not start that task."],
		parameters: ClaimParams,
		async execute(_id, params, _signal, _onUpdate, ctx) {
			const actor = actorOf(ctx);
			const messages: string[] = [];
			const claimed = await ledger.claim(ctx.cwd, params.id, actor, (message, level) => {
				if (level === "info") showNotices(ctx, [message]);
				else messages.push(message);
			});
			if (!claimed) return result(`${messages.join("\n")}\nDo not start ${params.id}; choose other work with tl_find.`, { id: params.id, claimed: false }, true);
			return result([...messages, `Claimed ${params.id} as ${actor}.`].join("\n"), { id: params.id, claimed: true, actor });
		},
	};
}
