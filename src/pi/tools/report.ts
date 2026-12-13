import type { StepReport } from "../../application/ledger-port.js";

export function reportText(subject: string, report: StepReport): string {
	const lines = [...report.warnings];
	if (report.done.length) lines.push(`${subject}: ${report.done.join("; ")}.`);
	if (report.failed) {
		lines.push(`${subject}: ${report.failed.step} failed, nothing after it was attempted. ${report.failed.message}`);
	}
	return lines.join("\n") || `${subject}: nothing to do.`;
}
