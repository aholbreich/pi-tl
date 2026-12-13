import { After, Given } from "@cucumber/cucumber";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";

/** A `tl` stand-in that records any call and fails; it shadows a real CLI for the scenario. */
export type MissingCli = { directory: string; invocationMarker: string; path: string | undefined };

export interface MissingCliWorld {
	missingCli?: MissingCli;
}

Given("the tl CLI is not installed", function (this: MissingCliWorld) {
	const directory = mkdtempSync(join(tmpdir(), "pi-tl-missing-cli-"));
	const invocationMarker = join(directory, "invoked");
	writeFileSync(join(directory, "tl"), `#!/bin/sh\ntouch "${invocationMarker}"\nexit 127\n`);
	chmodSync(join(directory, "tl"), 0o755);
	this.missingCli = { directory, invocationMarker, path: process.env.PATH };
	process.env.PATH = [directory, process.env.PATH].join(delimiter);
});

After(function (this: MissingCliWorld) {
	if (!this.missingCli) return;
	process.env.PATH = this.missingCli.path;
	rmSync(this.missingCli.directory, { recursive: true, force: true });
	this.missingCli = undefined;
});
