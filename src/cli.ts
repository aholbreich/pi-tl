import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";

const DEFAULT_TIMEOUT_MS = 30_000;
const VERSION_TIMEOUT_MS = 2_000;

/** Stable compatibility floor; development suffixes are not part of the minimum. */
export const MIN_TL_VERSION = "0.9.0";

export type TlRun = {
	args: string[];
	command: string[];
	cwd: string;
	exitCode: number;
	killed?: boolean;
	stdout: string;
	stderr: string;
	json?: unknown;
	jsonParseError?: string;
};

type TlColor = "auto" | "never" | "always";

type RunTlOptions = {
	parseJson?: boolean;
	timeoutMs?: number;
	/** Keep agent tools color-free; allow human UI commands to opt into color. */
	color?: TlColor;
};

function stringifyError(error: unknown): string {
	if (error instanceof Error) return error.message;
	return String(error);
}

/**
 * Run the real `tl` executable through Pi's process helper.
 *
 * `pi.exec("tl", args, ...)` avoids shell parsing and lets Pi cancel/timeout the
 * process using the current turn's AbortSignal.
 */
export async function runTl(
	pi: ExtensionAPI,
	ctx: Pick<ExtensionContext, "cwd" | "signal">,
	args: string[],
	options: RunTlOptions = {},
): Promise<TlRun> {
	const color = options.color ?? "never";
	const fullArgs = ["--color", color, ...args];
	const result = await pi.exec("tl", fullArgs, {
		cwd: ctx.cwd,
		...(ctx.signal && { signal: ctx.signal }),
		timeout: options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
	});

	const run: TlRun = {
		args,
		command: ["tl", ...fullArgs],
		cwd: ctx.cwd,
		exitCode: result.code ?? 1,
		killed: result.killed,
		stdout: result.stdout ?? "",
		stderr: result.stderr ?? "",
	};

	if (options.parseJson && run.stdout.trim() !== "") {
		try {
			run.json = JSON.parse(run.stdout);
		} catch (error) {
			run.jsonParseError = stringifyError(error);
		}
	}

	return run;
}

/** Browsing needs no CLI; explain a missing executable only when the user requests a write. */
export async function runBoardWrite(pi: ExtensionAPI, ctx: Pick<ExtensionContext, "cwd" | "signal" | "ui">, args: string[]): Promise<TlRun | undefined> {
	try {
		return await runTl(pi, ctx, args);
	} catch (error) {
		ctx.ui.notify(`Cannot run tl ${args[0]}. Task changes require the tl CLI on PATH: ${stringifyError(error)}`, "error");
		return undefined;
	}
}

/** Probe once per call so setup flows can retry after installing/upgrading tl. */
async function probeTlVersion(pi: ExtensionAPI, ctx: Pick<ExtensionContext, "cwd" | "signal">): Promise<string | null> {
	try {
		const run = await runTl(pi, ctx, ["--version"], { timeoutMs: VERSION_TIMEOUT_MS });
		return run.exitCode === 0 && !run.killed ? run.stdout.trim() : null;
	} catch {
		// Missing executable, spawn failure, cancellation, or timeout.
		return null;
	}
}

/** Availability means the executable runs successfully, even if its version is unknown. */
export async function isTlAvailable(pi: ExtensionAPI, ctx: Pick<ExtensionContext, "cwd" | "signal">): Promise<boolean> {
	return (await probeTlVersion(pi, ctx)) !== null;
}

/**
 * Read a semantic version without the CLI label or optional v prefix.
 * Preserve prerelease/build metadata; return null for failed probes or unknown
 * formats (including unversioned development builds). This does not enforce
 * MIN_TL_VERSION: callers decide how to handle older versions.
 */
export async function getTlVersion(pi: ExtensionAPI, ctx: Pick<ExtensionContext, "cwd" | "signal">): Promise<string | null> {
	return parseTlVersion(await probeTlVersion(pi, ctx));
}

const CORE_VERSION_RE = /^(?:0|[1-9]\d*)(?:\.(?:0|[1-9]\d*)){2}$/;
const IDENTIFIERS_RE = /^[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*$/;

/** Split at the first separator; the tail is undefined when there is none. */
function splitOnce(text: string, separator: string): [string, string | undefined] {
	const at = text.indexOf(separator);
	return at === -1 ? [text, undefined] : [text.slice(0, at), text.slice(at + 1)];
}

function parseTlVersion(output: string | null): string | null {
	const version = output === null ? undefined : /^(?:tl(?:\s+version)?\s+)?v?(\S+)$/.exec(output)?.[1];
	if (version === undefined) return null;

	const [release, build] = splitOnce(version, "+");
	const [core, prerelease] = splitOnce(release, "-");
	if (!CORE_VERSION_RE.test(core)) return null;
	if (build !== undefined && !IDENTIFIERS_RE.test(build)) return null;
	if (prerelease === undefined) return version;
	if (!IDENTIFIERS_RE.test(prerelease)) return null;
	// Semver permits leading zeros in build metadata, but not numeric prerelease identifiers.
	if (prerelease.split(".").some((part) => /^0\d+$/.test(part))) return null;
	return version;
}

/** Compare against the stable minimum, accounting for tl's Git build version format. */
export function isTlVersionCompatible(version: string): boolean {
	const parsed = parseTlVersion(version);
	if (parsed === null) return false;
	const [release = ""] = parsed.split("+");
	const [core = "", ...suffixParts] = release.split("-");
	const suffix = suffixParts.join("-");
	const installed = core.split(".").map(BigInt);
	const minimum = MIN_TL_VERSION.split(".").map(BigInt);
	for (const [i, required] of minimum.entries()) {
		const actual = installed[i] ?? 0n;
		if (actual !== required) return actual > required;
	}
	// tl's Makefile stamps source builds as TAG-COMMIT_COUNT-COMMIT_HASH.
	// These are builds at/after the release tag, not SemVer prereleases.
	// Only recognize that exact suffix shape; rc/beta tags remain prereleases.
	return suffix === "" || /^(?:0|[1-9]\d*)-[0-9a-f]{4,64}$/i.test(suffix);
}
