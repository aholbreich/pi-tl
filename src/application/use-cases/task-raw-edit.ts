import type { Priority, Task } from "../../domain/task.js";
import type { EditChange } from "./task-edits.js";
import { dependencyProblem, metadataChange, metadataOf, type TaskMetadata } from "./task-metadata.js";

/** What the developer changed in the raw document: the metadata fields and the description. */
export type RawTaskEdit = { metadata: TaskMetadata; description: string };

/** The parsed edit, or every problem that keeps it from being saved. */
export type RawTaskParse = { edit: RawTaskEdit } | { errors: string[] };

const PRIORITIES: readonly string[] = ["high", "medium", "low"];
const EDITABLE_FIELDS = ["title", "priority", "type", "tags", "depends_on", "references"] as const;
const DELIMITER = "---";

/** The task as an editable document: read-only facts as comments, YAML front matter, then the description. */
export function rawTaskDocument(task: Task): string {
	const readOnly = Object.entries(readOnlyFields(task)).map(([key, value]) => `# ${key}: ${value}`);
	const front = [
		`title: ${scalar(task.title)}`,
		`priority: ${task.priority}`,
		`type: ${scalar(task.type ?? "")}`,
		`tags: ${flowList(task.tags ?? [])}`,
		`depends_on: ${flowList(task.depends_on ?? [])}`,
		`references: ${flowList(task.references)}`,
	];
	return [DELIMITER, "# Read-only (changing these is rejected):", ...readOnly, ...front, DELIMITER, "", task.description.trim(), ""].join("\n");
}

/** `text` with `errors` as comment lines above the front matter, replacing any earlier ones. */
export function withProblemComments(text: string, errors: readonly string[]): string {
	const lines = text.split("\n");
	const start = lines.findIndex((line) => line.trim() === DELIMITER);
	const problems = errors.map((error) => `# PROBLEM: ${error}`);
	return [...problems, ...lines.slice(Math.max(start, 0))].join("\n");
}

/** Parse and validate the edited document against the task and the ledger's other tasks. */
export function parseRawTaskEdit(text: string, task: Task, inventory: readonly Task[]): RawTaskParse {
	const document = splitDocument(text);
	if ("error" in document) return { errors: [document.error] };
	const fields = readFields(document.front);
	const errors = [...fields.errors, ...fieldProblems(fields.values, task)];
	const metadata = metadataFrom(fields.values, task, inventory, errors);
	return errors.length ? { errors } : { edit: { metadata, description: document.body } };
}

/** The ledger write for the edit, as one refine plus dependency changes; undefined when nothing differs. */
export function rawEditChange(task: Task, edit: RawTaskEdit): EditChange | undefined {
	const changed = edit.description !== task.description.trim();
	return metadataChange(task.id, metadataOf(task), edit.metadata, changed ? edit.description : undefined);
}

function readOnlyFields(task: Task): Record<string, string> {
	const claim = task.claim?.actor ? { claim: `${task.claim.actor} until ${task.claim.expires_at ?? "released"}` } : {};
	return { id: task.id, status: task.status, ...claim };
}

/** Split the document into the front matter lines and the trimmed body. */
function splitDocument(text: string): { front: string[]; body: string } | { error: string } {
	const lines = text.replace(/\r\n/g, "\n").split("\n");
	const open = lines.findIndex((line) => line.trim() !== "" && !line.trim().startsWith("#"));
	if (open < 0 || lines[open]!.trim() !== DELIMITER) return { error: `The document must start with "${DELIMITER}" followed by the fields.` };
	const close = lines.findIndex((line, index) => index > open && line.trim() === DELIMITER);
	if (close < 0) return { error: `The fields must end with a closing "${DELIMITER}" line.` };
	return { front: lines.slice(open + 1, close), body: lines.slice(close + 1).join("\n").trim() };
}

function readFields(front: readonly string[]): { values: Map<string, string>; errors: string[] } {
	const values = new Map<string, string>();
	const errors: string[] = [];
	for (const line of front.map((entry) => entry.trim()).filter((entry) => entry && !entry.startsWith("#"))) {
		const match = /^([a-z_]+):(.*)$/.exec(line);
		if (!match) errors.push(`Cannot read "${line}"; expected "field: value".`);
		else if (values.has(match[1]!)) errors.push(`The field "${match[1]}" appears twice.`);
		else values.set(match[1]!, match[2]!.trim());
	}
	return { values, errors };
}

/** Unknown fields, and read-only ones whose value differs from the task's. */
function fieldProblems(values: ReadonlyMap<string, string>, task: Task): string[] {
	const readOnly = readOnlyFields(task);
	return [...values].flatMap(([key, value]) => {
		if ((EDITABLE_FIELDS as readonly string[]).includes(key)) return [];
		if (key in readOnly) return unquote(value) === readOnly[key] ? [] : [`"${key}" is read-only and cannot be changed.`];
		return [`Unknown field "${key}".`];
	});
}

/** The edited metadata; problems found on the way are added to `errors`. */
function metadataFrom(values: ReadonlyMap<string, string>, task: Task, inventory: readonly Task[], errors: string[]): TaskMetadata {
	const before = metadataOf(task);
	const text = (key: string) => unquote(values.get(key) ?? "");
	const list = (key: string) => parseList(values.get(key) ?? "", key, errors);
	const title = text("title");
	const priority = text("priority");
	const type = text("type");
	const dependencies = list("depends_on");

	if (!title) errors.push("The title cannot be empty.");
	if (!PRIORITIES.includes(priority)) errors.push(`The priority must be one of ${PRIORITIES.join(", ")}.`);
	if (!type && before.type) errors.push("The type cannot be emptied.");
	const dependencyError = dependencyProblem(task.id, dependencies.filter((id) => !before.dependencies.includes(id)), inventory);
	if (dependencyError) errors.push(dependencyError);

	return { title, priority: priority as Priority, type, tags: list("tags"), dependencies, references: list("references") };
}

/** A flow list such as `[a, "b, c"]`, or bare comma-separated items; the result has no duplicates. */
function parseList(value: string, key: string, errors: string[]): string[] {
	const trimmed = value.trim();
	const opens = trimmed.startsWith("[");
	const closes = trimmed.endsWith("]");
	if (opens !== closes) errors.push(`The brackets of "${key}" do not match.`);
	const inner = trimmed.slice(opens ? 1 : 0, closes ? -1 : trimmed.length);
	const items = (inner.match(/"(?:[^"\\]|\\.)*"|[^,]+/g) ?? []).map((item) => unquote(item)).filter(Boolean);
	return [...new Set(items)];
}

function unquote(value: string): string {
	const trimmed = value.trim();
	if (!trimmed.startsWith('"')) return trimmed;
	try {
		return String(JSON.parse(trimmed));
	} catch {
		return trimmed;
	}
}

const scalar = (value: string) => value.startsWith('"') ? JSON.stringify(value) : value;

const flowList = (items: readonly string[]) =>
	`[${items.map((item) => /[,"[\]]|^\s|\s$/.test(item) ? JSON.stringify(item) : item).join(", ")}]`;
