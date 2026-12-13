import { LedgerApplication } from "../application/ledger-application.js";
import type { LedgerPort } from "../application/ledger-port.js";
import { LedgerChanges } from "./ledger-changes.js";
import { LedgerDiscoveryAdapter } from "./ledger-discovery.js";
import { SdkAdapter } from "./sdk-adapter.js";

/** Construct once per Pi session at the composition root. */
export function createLedgerPort(): LedgerPort {
	const backend = new SdkAdapter();
	return new LedgerApplication(backend, new LedgerDiscoveryAdapter(backend), new LedgerChanges(), { now: () => Date.now() });
}
