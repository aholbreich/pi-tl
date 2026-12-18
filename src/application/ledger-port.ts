import type { LedgerEvent, PendingQuestion, Priority, Task } from "../domain/task.js";

export type Notify = (message: string, level: "info" | "warning" | "error") => void;
export type WriteStep = { describe: string; run: (ledger: Ledger) => Promise<unknown> };
/** `notices` are advice for the developer, such as the fallback-lock note; they are not part of the agent's reply. */
export type StepReport = { done: string[]; failed?: { step: string; message: string }; notices: string[] };

export type LedgerDiscovery =
	| { kind: "available" }
	| { kind: "absent" | "error"; message: string };

export interface LedgerDiscoveryPort {
	discover(cwd: string): Promise<LedgerDiscovery>;
	ledgerDir(cwd: string): Promise<string | undefined>;
}

export interface LedgerChangeSource {
	watch(dir: string, onChange: () => void, onError: (error: unknown) => void, debounceMs?: number): () => void;
}

export type ClaimResult =
	| { kind: "claimed" | "renewed"; task: Task }
	| { kind: "rejected"; reason: "held_by_other" | "status" | "dependencies" };

type Actor = { actor: string };
type Message = Actor & { message: string };
type CreateFields = Actor & {
	title: string;
	description?: string;
	priority?: Priority;
	type?: string;
	tags?: readonly string[];
	references?: readonly string[];
};
type RefineFields = Actor & {
	title?: string;
	description?: string;
	priority?: Priority;
	type?: string;
	addTags?: readonly string[];
	removeTags?: readonly string[];
	addReferences?: readonly string[];
	removeReferences?: readonly string[];
};

/** Named mutation capability for write callbacks; never a storage SDK handle. */
export interface Ledger {
	create(fields: CreateFields): Promise<Task>;
	refine(id: string, fields: RefineFields): Promise<Task>;
	claim(id: string, options: Actor & { ttl?: string }): Promise<ClaimResult>;
	appendNote(id: string, options: Message): Promise<unknown>;
	close(id: string, options: Actor): Promise<Task>;
	release(id: string, options: Actor): Promise<Task>;
	block(id: string, options: Message): Promise<Task>;
	unblock(id: string, options: Actor): Promise<Task>;
	ask(id: string, options: Actor & { question: string }): Promise<Task>;
	resolve(id: string, options: Message): Promise<Task>;
	cancel(id: string, options: Message): Promise<Task>;
	remove(id: string, options: Actor & { reason: string }): Promise<Task>;
	addDependency(id: string, target: string, options: Actor): Promise<Task>;
	removeDependency(id: string, target: string, options: Actor): Promise<Task>;
}

type LedgerSummary = { inventory: Task[]; ready: Task[] };
type LedgerInventory = LedgerSummary & { stale: Task[] };

export interface LedgerPort extends LedgerDiscoveryPort, LedgerChangeSource {
	readActiveClaims(cwd: string, actor: string): Promise<Task[]>;
	readPendingQuestions(cwd: string): Promise<PendingQuestion[]>;
	readSummary(cwd: string): Promise<LedgerSummary>;
	readInventory(cwd: string): Promise<LedgerInventory>;
	readDetails(cwd: string, id: string, history: boolean): Promise<{ task: Task; events: LedgerEvent[] }>;
	readTask(cwd: string, id: string): Promise<Task>;
	writeSteps(cwd: string, id: string | undefined, steps: readonly WriteStep[]): Promise<StepReport>;
	init(cwd: string, notify: Notify): Promise<boolean>;
	claim(cwd: string, id: string, actor: string, notify: Notify): Promise<boolean>;
	cancel(cwd: string, id: string, reason: string, notify: Notify, actor?: string): Promise<boolean>;
	remove(cwd: string, id: string, reason: string, notify: Notify): Promise<boolean>;
	changeAs(actor: string, cwd: string, id: string, notify: Notify, change: (ledger: Ledger, actor: string) => Promise<unknown>): Promise<boolean>;
}
