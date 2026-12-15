const guidance = {
	INVALID_INPUT: "Invalid input. Check the task ID and arguments before trying again.",
	LEDGER_ALREADY_EXISTS: "A ledger already exists. Open it with /tl-board instead of initializing it again.",
	LEDGER_NOT_FOUND: "No task ledger found. Open /tl-board to initialize it.",
	UNSUPPORTED_LEDGER: "Unsupported ledger. Use an extension that supports this ledger format; do not reinitialize it.",
	INVALID_LEDGER: "Invalid ledger. Inspect the ledger files before making changes; do not reinitialize it.",
	TASK_NOT_FOUND: "Task not found. Refresh /tl-board and check the task ID.",
	IO_ERROR: "Ledger I/O error. Check the path, permissions, and disk space; inspect the ledger before retrying.",
	LOCK_TIMEOUT: "The ledger is busy. Nothing changed. Try again when the other writer finishes.",
	UNSUPPORTED_PLATFORM: "Unsupported platform or lock configuration. Use a supported writer; the task was not changed.",
	EVENT_APPEND_FAILED: "The task change was saved, but its history event was not. Do not repeat the write. Inspect the task and its history.",
} as const;

export type LedgerErrorCode = keyof typeof guidance;

/** Owned failure produced at the storage boundary, including already-stored creates. */
export class LedgerFailure extends Error {
	constructor(readonly code: LedgerErrorCode, message: string, readonly storedId?: string) {
		super(message);
		this.name = "LedgerFailure";
	}
}

export function isMissingLedger(error: unknown): boolean {
	return error instanceof LedgerFailure && error.code === "LEDGER_NOT_FOUND";
}

export function ledgerErrorMessage(error: unknown): string {
	if (!(error instanceof LedgerFailure)) return error instanceof Error ? error.message : String(error);
	return `${guidance[error.code]} ${error.message}`.trimEnd();
}

export function storedTaskId(error: unknown): string | undefined {
	return error instanceof LedgerFailure ? error.storedId : undefined;
}
