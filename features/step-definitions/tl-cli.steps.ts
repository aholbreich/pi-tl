import { After, Given } from "@cucumber/cucumber";

interface CliWorld { originalPath?: string }

Given("the tl CLI is not installed", function (this: CliWorld) {
	this.originalPath = process.env.PATH;
	process.env.PATH = "";
});

After({ tags: "@without-cli" }, function (this: CliWorld) {
	if (!("originalPath" in this)) return;
	if (this.originalPath === undefined) delete process.env.PATH;
	else process.env.PATH = this.originalPath;
});
