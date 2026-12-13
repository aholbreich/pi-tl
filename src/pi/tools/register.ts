import type { ExtensionAPI, ToolDefinition } from "@earendil-works/pi-coding-agent";
import { buildTlClaim } from "./tl-claim.js";
import { buildTlCreate } from "./tl-create.js";
import { buildTlFind } from "./tl-find.js";
import { buildTlRefine } from "./tl-refine.js";
import { buildTlTask } from "./tl-task.js";
import { buildTlUpdate } from "./tl-update.js";
import type { ToolLedger } from "./tool-context.js";

/**
 * Agent tools for the task ledger (approved design: docs/agent-tool-surface.md).
 *
 * Six workflow tools instead of one per SDK operation: fewer calls and less
 * prompt. Every write uses the actor of the current Pi session, so the agent
 * never passes an identity. Multi-step tools stop at the first failure and
 * report what is done; nothing is retried.
 */

const TOOL_BUILDERS: ReadonlyArray<(ledger: ToolLedger) => ToolDefinition> = [
	buildTlFind,
	buildTlTask,
	buildTlClaim,
	buildTlUpdate,
	buildTlCreate,
	buildTlRefine,
];

export function registerTlTools(pi: Pick<ExtensionAPI, "registerTool">, ledger: ToolLedger): void {
	for (const build of TOOL_BUILDERS) pi.registerTool(build(ledger));
}
