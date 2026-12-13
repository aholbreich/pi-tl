import { watch, type FSWatcher } from "node:fs";
import { join } from "node:path";
import type { LedgerChangeSource } from "../application/ledger-port.js";

const WATCH_DEBOUNCE_MS = 250;

export class LedgerChanges implements LedgerChangeSource {
	/**
	 * Call `onChange` (debounced) when the ledger in `dir` changes on disk,
	 * including changes by other programs. Setup failures throw; later errors
	 * stop both watchers and notify the caller so it can retry on refresh.
	 */
	watch(dir: string, onChange: () => void, onError: (error: unknown) => void, debounceMs = WATCH_DEBOUNCE_MS): () => void {
		let timer: ReturnType<typeof setTimeout> | undefined;
		const fire = () => {
			clearTimeout(timer);
			timer = setTimeout(onChange, debounceMs);
		};
		const watchers: FSWatcher[] = [];
		let stopped = false;
		const stop = () => {
			stopped = true;
			clearTimeout(timer);
			for (const watcher of watchers) watcher.close();
		};
		try {
			// tasks/ holds every task document; the ledger root holds the config and the event journal.
			for (const path of [join(dir, "tasks"), dir]) {
				const watcher = watch(path, { persistent: false }, fire);
				watcher.on("error", (error) => {
					if (stopped) return;
					stop();
					onError(error);
				});
				watchers.push(watcher);
			}
		} catch (error) {
			stop();
			throw error;
		}
		return stop;
	}

}
