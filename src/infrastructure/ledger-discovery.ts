import { realpath, stat } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { LedgerBackend } from "../application/ledger-backend.js";
import { isMissingLedger, ledgerErrorMessage } from "../application/ledger-errors.js";
import type { LedgerDiscovery, LedgerDiscoveryPort } from "../application/ledger-port.js";

export class LedgerDiscoveryAdapter implements LedgerDiscoveryPort {
	constructor(private readonly backend: LedgerBackend) {}

	async discover(cwd: string): Promise<LedgerDiscovery> {
		try {
			await this.backend.open(cwd, () => {});
			return { kind: "available" };
		} catch (error) {
			return { kind: isMissingLedger(error) ? "absent" : "error", message: ledgerErrorMessage(error) };
		}
	}

	ledgerDir(cwd: string): Promise<string | undefined> {
		return findLedgerDir(cwd);
	}
}

/** The `.tl` directory the SDK would open from cwd: the nearest one in cwd or a parent. */
async function findLedgerDir(cwd: string): Promise<string | undefined> {
	let dir: string;
	try {
		dir = await realpath(cwd);
	} catch {
		return undefined;
	}
	for (;;) {
		const candidate = join(dir, ".tl");
		if (await stat(candidate).then((entry) => entry.isDirectory(), () => false)) return candidate;
		const parent = dirname(dir);
		if (parent === dir) return undefined;
		dir = parent;
	}
}
