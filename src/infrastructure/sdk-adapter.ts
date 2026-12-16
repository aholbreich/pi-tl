import { initLedger, openLedger, type Ledger as SdkLedger, type Task as SdkTask } from "@aholbreich/tl-sdk";
import type { LedgerBackend, LedgerSession } from "../application/ledger-backend.js";
import { LedgerFailure, ledgerErrorMessage, type LedgerErrorCode } from "../application/ledger-errors.js";
import type { Ledger } from "../application/ledger-port.js";
import type { Task } from "../domain/task.js";

/**
 * Pi ships as a Bun binary. Bun loads the SDK's prebuilt native lock addon
 * but lacks the V8 symbols it calls, so the first lock attempt kills the
 * whole process; that cannot be caught. Under Bun, default to the SDK's
 * fallback lock unless the user chose a lock mode. The SDK then warns that
 * the CLI is not excluded, and pi-tl shows that warning once per session.
 * Returns whether it changed the environment.
 * @testonly
 */
export function avoidNativeLockUnderBun(versions: NodeJS.ProcessVersions = process.versions, env: NodeJS.ProcessEnv = process.env): boolean {
	if (!("bun" in versions) || env["TL_SDK_LOCK"]) return false;
	env["TL_SDK_LOCK"] = "fallback";
	return true;
}

const ERROR_CODES = new Set<string>([
	"INVALID_INPUT", "LEDGER_ALREADY_EXISTS", "LEDGER_NOT_FOUND", "UNSUPPORTED_LEDGER", "INVALID_LEDGER",
	"TASK_NOT_FOUND", "IO_ERROR", "LOCK_TIMEOUT", "UNSUPPORTED_PLATFORM", "EVENT_APPEND_FAILED",
] satisfies LedgerErrorCode[]);

// Pi's extension loader and native ESM can load separate SDK class identities.
function normalizeError(error: unknown): unknown {
	if (!(error instanceof Error) || error.name !== "LedgerError" || !("code" in error) ||
		typeof error.code !== "string" || !ERROR_CODES.has(error.code)) return error;
	const storedId = error.code === "EVENT_APPEND_FAILED" ? /^(task-[a-z0-9]+) was stored;/.exec(error.message)?.[1] : undefined;
	return new LedgerFailure(error.code as LedgerErrorCode, error.message, storedId);
}

async function read<T>(query: () => Promise<T>): Promise<T> {
	try {
		return await query();
	} catch (error) {
		throw normalizeError(error);
	}
}

function taskData(task: SdkTask): Task {
	return {
		id: task.id, title: task.title, status: task.status, priority: task.priority,
		references: [...task.references], body: task.body, description: task.description,
		...(task.type !== undefined ? { type: task.type } : {}),
		...(task.depends_on !== undefined ? { depends_on: [...task.depends_on] } : {}),
		...(task.tags !== undefined ? { tags: [...task.tags] } : {}),
		...(task.claim ? { claim: { actor: task.claim.actor, expires_at: task.claim.expires_at, claimed_at: task.claim.claimed_at } } : {}),
		...(task.pending ? { pending: { question: task.pending.question, requester: task.pending.requester } } : {}),
	};
}

/** One adapter per session: fallback-lock feedback is emitted at most once. */
export class SdkAdapter implements LedgerBackend {
	private warned = false;

	constructor() {
		avoidNativeLockUnderBun();
	}

	async init(cwd: string): Promise<void> {
		await read(() => initLedger(cwd));
	}

	async open(cwd: string, warn: (message: string) => void, id?: string): Promise<LedgerSession> {
		const sdk = await read(() => openLedger(cwd));
		return {
			list: () => read(async () => (await sdk.list()).map(taskData)),
			ready: () => read(async () => (await sdk.ready()).map(taskData)),
			expired: () => read(async () => (await sdk.expired()).map(taskData)),
			readTask: (taskId) => read(async () => taskData(await sdk.readTask(taskId))),
			history: (taskId) => read(async () => (await sdk.history(taskId)).map((event) => ({ ...event }))),
			mutations: this.mutations(sdk, warn, id),
		};
	}

	private mutations(sdk: SdkLedger, warn: (message: string) => void, id: string | undefined): Ledger {
		const write = <T>(run: () => Promise<T>) => this.write(sdk, id, warn, run);
		const task = (run: () => Promise<SdkTask>) => write(async () => taskData(await run()));
		return {
			create: (fields) => task(() => sdk.create(fields)),
			refine: (taskId, fields) => task(() => sdk.refine(taskId, fields)),
			claim: (taskId, options) => write(async () => {
				const result = await sdk.claim(taskId, options);
				return result.kind === "rejected" ? { ...result } : { kind: result.kind, task: taskData(result.task) };
			}),
			appendNote: (taskId, options) => write(() => sdk.appendNote(taskId, options)),
			close: (taskId, options) => task(() => sdk.close(taskId, options)),
			release: (taskId, options) => task(() => sdk.release(taskId, options)),
			block: (taskId, options) => task(() => sdk.block(taskId, options)),
			unblock: (taskId, options) => task(() => sdk.unblock(taskId, options)),
			ask: (taskId, options) => task(() => sdk.ask(taskId, options)),
			resolve: (taskId, options) => task(() => sdk.resolve(taskId, options)),
			cancel: (taskId, options) => task(() => sdk.cancel(taskId, options)),
			remove: (taskId, options) => task(() => sdk.remove(taskId, options)),
			addDependency: (taskId, target, options) => task(() => sdk.addDependency(taskId, target, options)),
			removeDependency: (taskId, target, options) => task(() => sdk.removeDependency(taskId, target, options)),
		};
	}

	private async write<T>(sdk: SdkLedger, id: string | undefined, warn: (message: string) => void, run: () => Promise<T>): Promise<T> {
		try {
			if (await sdk.lockMode() === "fallback" && !this.warned) {
				this.warned = true;
				warn("Fallback lock: avoid concurrent writes from the tl CLI or native SDK writers; they do not share this lock.");
			}
			return await run();
		} catch (error) {
			const failure = normalizeError(error);
			if (failure instanceof LedgerFailure && failure.code === "EVENT_APPEND_FAILED") {
				const taskId = id ?? failure.storedId;
				if (taskId) throw new LedgerFailure(failure.code, failure.message + await readBack(sdk, taskId), failure.storedId);
			}
			throw failure;
		}
	}
}

async function readBack(sdk: SdkLedger, id: string): Promise<string> {
	try {
		const task = await sdk.readTask(id);
		return ` Current status of ${task.id}: ${task.status}.`;
	} catch (error) {
		const failure = normalizeError(error);
		if (failure instanceof LedgerFailure && failure.code === "TASK_NOT_FOUND") return ` ${id} is no longer present.`;
		return ` Could not reread ${id}: ${ledgerErrorMessage(failure)}`;
	}
}
