import type { ToolDefinition } from "@earendil-works/pi-coding-agent";
import { ledgerContext } from "../src/pi/context/system.js";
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
console.log(`\n# System addition (available ledger, no session claims)\n${ledgerContext([])}`);
console.log("\n# System addition (example session claim)");
console.log(ledgerContext([{
	id: "task-login", title: "Fix sign-in", status: "in_progress", priority: "medium",
	claim: { actor: "pi:example", expires_at: "2030-05-01T12:00:00Z" },
	references: [], body: "", description: "",
}]));
console.log("\n# On-demand user messages (examples)");
for (const action of ["implement", "refine"] as const) {
	console.log(`\n${buildTaskWorkflowPrompt("task-example", action)}`);
}
console.log(`\n${buildTaskWorkflowPrompt("task-example", "implement", { claimed: true })}`);
console.log(`\n${buildCapturePrompt("<rough todos>")}\n\n${buildTriagePrompt()}`);
