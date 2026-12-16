import { initLedger } from "@aholbreich/tl-sdk";
import { appendFileSync, mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CREATED_AT = "2025-01-01T00:00:00Z";
const ACTIVE_UNTIL = "2099-01-01T00:00:00Z";
const EXPIRED_AT = "2025-01-01T00:01:00Z";

function yamlString(value) {
	return JSON.stringify(value);
}

function yamlList(name, values) {
	if (!values?.length) return [];
	return [`${name}:`, ...values.map((value) => `  - ${yamlString(value)}`)];
}

function taskDocument(task) {
	const status = task.status === "stale" ? "in_progress" : (task.status ?? "open");
	const lines = [
		"---",
		`id: ${task.id}`,
		`title: ${yamlString(task.title ?? task.id)}`,
		`status: ${status}`,
		`priority: ${task.priority ?? "medium"}`,
		"type: task",
		`created_at: ${CREATED_AT}`,
		"created_by: test-suite",
		...yamlList("depends_on", task.depends_on),
		...yamlList("references", task.references),
		...yamlList("tags", task.tags),
	];
	if (status === "in_progress") {
		const expiresAt = task.stale || task.status === "stale" ? EXPIRED_AT : ACTIVE_UNTIL;
		lines.push(
			"claim:",
			`  actor: ${task.actor ?? "test-suite"}`,
			`  claimed_at: ${CREATED_AT}`,
			`  expires_at: ${expiresAt}`,
			`  heartbeat_at: ${CREATED_AT}`,
		);
	}
	if (status === "pending_human") {
		lines.push(
			"pending:",
			`  question: ${yamlString(task.question ?? "What should happen next?")}`,
			"  requester: test-suite",
			`  requested_at: ${CREATED_AT}`,
		);
	}
	lines.push("---", "", "## Description", "", task.description ?? `${task.id} full details`, "");
	return lines.join("\n");
}

async function initializeLedger(cwd, tasks = []) {
	await initLedger(cwd);
	for (const task of tasks) {
		writeFileSync(join(cwd, ".tl", "tasks", `${task.id}.md`), taskDocument(task));
	}
	return cwd;
}

export function recordFixtureEvent(root, id, event) {
	const record = { time: CREATED_AT, event, task_id: id, actor: "test-suite" };
	appendFileSync(join(root, ".tl", "events.jsonl"), `${JSON.stringify(record)}\n`);
}

export async function createLedgerFixture(tasks = [], options = {}) {
	const root = mkdtempSync(join(tmpdir(), options.prefix ?? "pi-tl-ledger-test-"));
	await initializeLedger(root, tasks);
	const cwd = options.child ? join(root, "packages", "worker") : root;
	if (options.child) mkdirSync(cwd, { recursive: true });
	return {
		root,
		cwd,
		cleanup: () => rmSync(root, { recursive: true, force: true }),
	};
}

export function createDirectoryFixture(options = {}) {
	const root = mkdtempSync(join(tmpdir(), options.prefix ?? "pi-tl-directory-test-"));
	const cwd = options.child ? join(root, "packages", "worker") : root;
	if (options.child) mkdirSync(cwd, { recursive: true });
	return {
		root,
		cwd,
		cleanup: () => rmSync(root, { recursive: true, force: true }),
	};
}

export function makeInvalidLedger(cwd) {
	mkdirSync(join(cwd, ".tl"), { recursive: true });
	writeFileSync(join(cwd, ".tl", "config.yaml"), "version: [\n");
}

export function makeUnsupportedLedger(cwd) {
	mkdirSync(join(cwd, ".tl"), { recursive: true });
	writeFileSync(join(cwd, ".tl", "config.yaml"), "version: 999\n");
}
