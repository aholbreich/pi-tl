import type { LedgerEvent, Task } from "../domain/task.js";
import type { Ledger } from "./ledger-port.js";

export interface LedgerReader {
	list(): Promise<Task[]>;
	ready(): Promise<Task[]>;
	expired(): Promise<Task[]>;
	readTask(id: string): Promise<Task>;
	history(id: string): Promise<LedgerEvent[]>;
}

export interface LedgerSession extends LedgerReader {
	mutations: Ledger;
}

/** Storage access used by application orchestration, not exposed to consumers. */
export interface LedgerBackend {
	open(cwd: string, warn: (message: string) => void, id?: string): Promise<LedgerSession>;
	init(cwd: string): Promise<void>;
}

export interface Clock {
	now(): number;
}
