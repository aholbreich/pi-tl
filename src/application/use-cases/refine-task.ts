import type { Priority } from "../../domain/task.js";
import type { WriteStep } from "../ledger-port.js";
import { definedOnly } from "./fields.js";

export type RefineInput = {
	title?: string | undefined;
	description?: string | undefined;
	priority?: Priority | undefined;
	type?: string | undefined;
	addTags?: readonly string[] | undefined;
	removeTags?: readonly string[] | undefined;
	addReferences?: readonly string[] | undefined;
	removeReferences?: readonly string[] | undefined;
};

/** Ordered `tl_refine` writes: field edits first, then dependency changes. */
export function buildRefineSteps(
	id: string,
	fields: RefineInput,
	addDependsOn: readonly string[],
	removeDependsOn: readonly string[],
	actor: string,
): WriteStep[] {
	const steps: WriteStep[] = [];
	if (Object.values(fields).some((value) => value !== undefined)) {
		steps.push({ describe: "fields updated", run: (ledger) => ledger.refine(id, { actor, ...definedOnly(fields) }) });
	}
	for (const target of addDependsOn) steps.push({ describe: `now depends on ${target}`, run: (ledger) => ledger.addDependency(id, target, { actor }) });
	for (const target of removeDependsOn) steps.push({ describe: `no longer depends on ${target}`, run: (ledger) => ledger.removeDependency(id, target, { actor }) });
	return steps;
}
