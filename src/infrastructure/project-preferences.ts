import { createHash } from "node:crypto";
import { mkdir, realpath, stat, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

/** Find the nearest checkout, including worktrees where .git is a file. */
async function gitRoot(cwd: string): Promise<string | undefined> {
	let dir = await realpath(cwd);
	for (;;) {
		const marker = await stat(join(dir, ".git")).catch(ignoreMissing);
		if (marker?.isDirectory() || marker?.isFile()) return dir;
		const parent = dirname(dir);
		if (parent === dir) return undefined;
		dir = parent;
	}
}

function ignoreMissing(error: unknown): undefined {
	if (error instanceof Error && "code" in error && error.code === "ENOENT") return undefined;
	throw error;
}

/** One marker per canonical checkout avoids concurrent read-modify-write of shared settings. */
export function projectPreferences(agentDir: string) {
	const dir = join(agentDir, "pi-tl", "dismissed");
	const marker = (root: string) => join(dir, createHash("sha256").update(root).digest("hex"));
	return {
		gitRoot,
		async dismissed(root: string) {
			return Boolean(await stat(marker(root)).catch(ignoreMissing));
		},
		async dismiss(root: string) {
			await mkdir(dir, { recursive: true });
			await writeFile(marker(root), "");
		},
	};
}
