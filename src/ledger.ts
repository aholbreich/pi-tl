import { openLedger } from "@aholbreich/tl-sdk";
import { isMissingLedger, ledgerErrorMessage } from "./ledger-feedback.js";

/** Keep an absent ledger distinct from one that cannot safely be opened. */
export async function discoverLedger({ cwd }: { cwd: string }) {
	try {
		await openLedger(cwd);
		return { kind: "available" } as const;
	} catch (error) {
		return { kind: isMissingLedger(error) ? "absent" : "error", message: ledgerErrorMessage(error) } as const;
	}
}
