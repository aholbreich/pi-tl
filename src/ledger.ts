import { LedgerError, openLedger } from "@aholbreich/tl-sdk";

export function isMissingLedger(error: unknown): boolean {
	return error instanceof LedgerError && error.code === "LEDGER_NOT_FOUND";
}

export function ledgerErrorMessage(error: unknown): string {
	if (isMissingLedger(error)) return "No task ledger found. Run /tl-init first.";
	if (error instanceof LedgerError) {
		if (error.code === "INVALID_LEDGER") return `Invalid ledger: ${error.message}`;
		if (error.code === "UNSUPPORTED_LEDGER") return `Unsupported ledger: ${error.message}`;
	}
	return error instanceof Error ? error.message : String(error);
}

/** An invalid or unsupported ledger is still present; never offer to overwrite it. */
export async function hasLedger({ cwd }: { cwd: string }): Promise<boolean> {
	try {
		await openLedger(cwd);
		return true;
	} catch (error) {
		return !isMissingLedger(error);
	}
}
