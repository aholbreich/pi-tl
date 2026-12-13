import type { ToolDefinition } from "@earendil-works/pi-coding-agent";
import { LEDGER_CONTEXT } from "../src/pi/context/system.js";
import { buildCapturePrompt, buildTaskWorkflowPrompt, buildTriagePrompt } from "../src/pi/context/workflows.js";
import { registerTlTools } from "../src/pi/tools/register.js";
import { createLedgerPort } from "../src/infrastructure/create-ledger-port.js";

// Inspect registrations only: no session starts, ledger discovery or tool execution.
type ToolContextText = Pick<ToolDefinition, "name" | "description" | "promptSnippet" | "promptGuidelines" | "parameters">;
const tools: ToolContextText[] = [];
registerTlTools({ registerTool: tool => { tools.push(tool); } }, createLedgerPort());
console.log("# Tool definitions (when active)");
for (const { name, description, promptSnippet, promptGuidelines, parameters } of tools) {
	console.log(`\n## ${name}\n${JSON.stringify({ description, promptSnippet, promptGuidelines, parameters }, null, 2)}`);
}
console.log(`\n# System addition (available ledger only)\n${LEDGER_CONTEXT}`);
console.log("\n# On-demand user messages (examples)");
for (const action of ["implement", "refine", "review", "plan"] as const) {
	console.log(`\n${buildTaskWorkflowPrompt("task-example", action)}`);
}
console.log(`\n${buildTaskWorkflowPrompt("task-example", "implement", { claimed: true })}`);
console.log(`\n${buildCapturePrompt("<rough todos>")}\n\n${buildTriagePrompt()}`);
