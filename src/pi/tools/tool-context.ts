import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import { ledgerErrorMessage } from "../../application/ledger-errors.js";
import type { LedgerPort } from "../../application/ledger-port.js";
import { agentActor } from "../../domain/claims.js";

export type ToolResult = { content: Array<{ type: "text"; text: string }>; details: Record<string, unknown>; isError?: boolean };
export type ToolContext = Pick<ExtensionContext, "cwd" | "sessionManager">;
export type ToolLedger = Pick<LedgerPort, "readInventory" | "readDetails" | "claim" | "writeSteps">;

export function result(text: string, details: Record<string, unknown> = {}, isError = false): ToolResult {
	return { content: [{ type: "text", text }], details, isError };
}

export function actorOf(ctx: ToolContext): string {
	return agentActor(ctx.sessionManager.getSessionId());
}

/** Turn read failures into a tool error instead of a thrown exception. */
export async function guarded(run: () => Promise<ToolResult>): Promise<ToolResult> {
	try {
		return await run();
	} catch (error) {
		return result(ledgerErrorMessage(error), {}, true);
	}
}
