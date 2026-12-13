import type { Priority } from "../../domain/task.js";
import { storedTaskId } from "../ledger-errors.js";
import type { LedgerPort } from "../ledger-port.js";
import { definedOnly } from "./fields.js";

export type NewTaskInput = {
	title: string;
	description?: string | undefined;
	priority?: Priority | undefined;
	type?: string | undefined;
	tags?: readonly string[] | undefined;
	references?: readonly string[] | undefined;
	depends_on?: readonly string[] | undefined;
};

/** @testonly */
export type BatchLinkResolution =
	| { kind: "resolved"; targets: string[] }
	| { kind: "skipped"; reference: string };

/** Resolve `#N` references against IDs created earlier in this batch; plain IDs pass through.
 * @testonly */
export function resolveBatchLinks(dependsOn: readonly string[], created: ReadonlyArray<string | undefined>): BatchLinkResolution {
	const targets: string[] = [];
	for (const reference of dependsOn) {
		const match = /^#(\d+)$/.exec(reference);
		if (!match) {
			targets.push(reference);
			continue;
		}
		const target = created[Number(match[1]) - 1];
		if (!target) return { kind: "skipped", reference };
		targets.push(target);
	}
	return { kind: "resolved", targets };
}

export type CreateOneOutcome =
	| { kind: "skipped"; reference: string }
	| { kind: "not-created"; message: string }
	| {
			kind: "created";
			id: string;
			createDone: string[];
			linkDone: string[];
			historyEventFailed?: string;
			linkFailure?: { step: string; message: string };
			warnings: string[];
		};

/** Create one task, then link it. A task stored without its history event is created, not replayed. */
export async function createOne(
	ledger: Pick<LedgerPort, "writeSteps">,
	cwd: string,
	actor: string,
	input: NewTaskInput,
	created: ReadonlyArray<string | undefined>,
): Promise<CreateOneOutcome> {
	const links = resolveBatchLinks(input.depends_on ?? [], created);
	if (links.kind === "skipped") return { kind: "skipped", reference: links.reference };

	let id: string | undefined;
	const { priority, ...rest } = input;
	delete rest.depends_on;
	// Pi's StringEnum schema is typed loosely; the schema itself restricts the values.
	const fields = { ...rest, priority };
	const report = await ledger.writeSteps(cwd, undefined, [{
		describe: "created",
		run: async (ledger) => {
			try {
				id = (await ledger.create({ actor, ...definedOnly(fields), title: input.title })).id;
			} catch (error) {
				// Stored without its history event: the task exists and must not be created again.
				id = storedTaskId(error);
				throw error;
			}
		},
	}]);
	if (!id) return { kind: "not-created", message: report.failed?.message ?? "" };

	const createdId = id;
	const linkReport = await ledger.writeSteps(cwd, createdId, links.targets.map((target) => ({
		describe: `depends on ${target}`,
		run: (ledger) => ledger.addDependency(createdId, target, { actor }),
	})));
	return {
		kind: "created",
		id: createdId,
		createDone: report.done,
		linkDone: linkReport.done,
		...(report.failed ? { historyEventFailed: report.failed.message } : {}),
		...(linkReport.failed ? { linkFailure: linkReport.failed } : {}),
		warnings: [...report.warnings, ...linkReport.warnings],
	};
}
