import type { ExtensionAPI, ToolDefinition } from "@earendil-works/pi-coding-agent";
import { buildTlClaim } from "./pi/tools/tl-claim.js";
import { buildTlCreate } from "./pi/tools/tl-create.js";
import { buildTlFind } from "./pi/tools/tl-find.js";
import { buildTlRefine } from "./pi/tools/tl-refine.js";
import { buildTlTask } from "./pi/tools/tl-task.js";
import { buildTlUpdate } from "./pi/tools/tl-update.js";
import type { ToolLedger } from "./pi/tools/tool-context.js";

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

export function registerTlTools(pi: ExtensionAPI, ledger: ToolLedger): void {
	for (const build of TOOL_BUILDERS) pi.registerTool(build(ledger));
}
