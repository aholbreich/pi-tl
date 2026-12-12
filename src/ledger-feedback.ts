import type { Ledger, LedgerErrorCode, Task } from "@aholbreich/tl-sdk";

const guidance = {
	INVALID_INPUT: "Invalid input. Check the task ID and arguments before trying again.",
	LEDGER_ALREADY_EXISTS: "A ledger already exists. Open it with /tl-board instead of initializing it again.",
	LEDGER_NOT_FOUND: "No task ledger found. Run /tl-init first.",
	UNSUPPORTED_LEDGER: "Unsupported ledger. Use an extension that supports this ledger format; do not reinitialize it.",
	INVALID_LEDGER: "Invalid ledger. Inspect the ledger files before making changes; do not reinitialize it.",
	TASK_NOT_FOUND: "Task not found. Refresh /tl-board and check the task ID.",
	IO_ERROR: "Ledger I/O error. Check the path, permissions, and disk space; inspect the ledger before retrying.",
	LOCK_TIMEOUT: "The ledger is busy. Nothing changed. Try again when the other writer finishes.",
	UNSUPPORTED_PLATFORM: "Unsupported platform or lock configuration. Use a supported writer; the task was not changed.",
	EVENT_APPEND_FAILED: "The task change was saved, but its history event was not. Do not repeat the write. Inspect the task and its history.",
} satisfies Record<LedgerErrorCode, string>;

// Pi's extension loader and native ESM can load separate SDK class identities.
function isLedgerError(error: unknown): error is Error & { code: LedgerErrorCode } {
	return error instanceof Error && error.name === "LedgerError" && "code" in error &&
		typeof error.code === "string" && Object.hasOwn(guidance, error.code);
}

export function isMissingLedger(error: unknown): boolean {
	return isLedgerError(error) && error.code === "LEDGER_NOT_FOUND";
}

export function ledgerErrorMessage(error: unknown): string {
	if (!isLedgerError(error)) return error instanceof Error ? error.message : String(error);
	return `${guidance[error.code]} ${error.message}`.trimEnd();
}

type WriteLedger = Pick<Ledger, "lockMode"> & {
	readTask(id: string): Promise<Pick<Task, "id" | "status">>;
};

/** Instantiate once per session for SDK writers (not CLI writers). Never retry a mutation. */
export class LedgerWriteFeedback {
	private warned = false;

	async run<T>(ledger: WriteLedger, id: string | undefined, warn: (message: string) => void, write: () => Promise<T>): Promise<T> {
		try {
			if (await ledger.lockMode() === "fallback" && !this.warned) {
				this.warned = true;
				warn("Fallback lock: avoid concurrent writes from the tl CLI or native SDK writers; they do not share this lock.");
			}
			return await write();
		} catch (error) {
			let message = ledgerErrorMessage(error);
			if (isLedgerError(error) && error.code === "EVENT_APPEND_FAILED") {
				const taskId = id ?? storedTaskId(error);
				if (taskId) message += await readBack(ledger, taskId);
			}
			throw new Error(message, { cause: error });
		}
	}
}

/**
 * The ID of a task the SDK stored although its history event failed; for a
 * create this is the only way to learn the generated ID. SDK 0.12.x puts it at
 * the start of the diagnostic.
 */
export function storedTaskId(error: unknown): string | undefined {
	if (!isLedgerError(error) || error.code !== "EVENT_APPEND_FAILED") return undefined;
	return /^(task-[a-z0-9]+) was stored;/.exec(error.message)?.[1];
}

async function readBack(ledger: Pick<WriteLedger, "readTask">, id: string): Promise<string> {
	try {
		const task = await ledger.readTask(id);
		return ` Current status of ${task.id}: ${task.status}.`;
	} catch (error) {
		if (isLedgerError(error) && error.code === "TASK_NOT_FOUND") return ` ${id} is no longer present.`;
		return ` Could not reread ${id}: ${ledgerErrorMessage(error)}`;
	}
}
