import assert from "node:assert/strict";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import taskLedgerExtension from "../../src/index.js";

const SESSION_ID = "session-7f3a";
export const sessionManager = { getSessionId: () => SESSION_ID };
export const SESSION_ACTOR = `pi:${SESSION_ID}`;
export type ToolResult = { content: Array<{ type: "text"; text: string }>; details: Record<string, unknown>; isError?: boolean };
type Tool = { name: string; execute(id: string, params: unknown, signal: undefined, onUpdate: undefined, ctx: unknown): Promise<ToolResult> };

export function registerAgentTools(cwd: string) {
	const tools = new Map<string, Tool>();
	taskLedgerExtension({
		on() {}, registerShortcut() {}, registerCommand() {},
		registerTool: (tool: Tool) => tools.set(tool.name, tool),
	} as unknown as ExtensionAPI);
	return (name: string, params: unknown) => {
		const tool = tools.get(name);
		assert.ok(tool, `tool ${name} is registered`);
		return tool.execute("call", params, undefined, undefined, { cwd, sessionManager });
	};
}
