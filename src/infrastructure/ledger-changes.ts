import { watch, type FSWatcher } from "node:fs";
import { join } from "node:path";
import type { LedgerChangeSource } from "../application/ledger-port.js";

const WATCH_DEBOUNCE_MS = 250;

export class LedgerChanges implements LedgerChangeSource {
	/**
	 * Call `onChange` (debounced) when the ledger in `dir` changes on disk,
	 * including changes by other programs. Returns a stop function, or undefined
	 * when the platform cannot watch it; callers then rely on their other refresh points.
	 */
	watch(dir: string, onChange: () => void, debounceMs = WATCH_DEBOUNCE_MS): (() => void) | undefined {
		let timer: ReturnType<typeof setTimeout> | undefined;
		const fire = () => {
			clearTimeout(timer);
			timer = setTimeout(onChange, debounceMs);
		};
		const watchers: FSWatcher[] = [];
		try {
			// tasks/ holds every task document; the ledger root holds the config and the event journal.
			for (const path of [join(dir, "tasks"), dir]) {
				const watcher = watch(path, { persistent: false }, fire);
				watcher.on("error", () => watcher.close());
				watchers.push(watcher);
			}
		} catch {
			for (const watcher of watchers) watcher.close();
			return undefined;
		}
		return () => {
			clearTimeout(timer);
			for (const watcher of watchers) watcher.close();
		};
	}

}
