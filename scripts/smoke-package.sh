#!/usr/bin/env bash
# Exercise the npm artifact outside the checkout, not the development source tree.
set -euo pipefail
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
archive=$(npm pack --silent --pack-destination "$work")
# Match the peer versions exercised by this checkout's locked test suite.
peer_specs=$(node --input-type=commonjs -e 'for (const name of Object.keys(require("./package.json").peerDependencies)) console.log(name + "@" + require("./package-lock.json").packages["node_modules/" + name].version)')
peers=()
while IFS= read -r spec; do peers+=("$spec"); done <<< "$peer_specs"
cd "$work"
printf '{"name":"pi-tl-smoke","private":true,"type":"module"}\n' > package.json
npm install --no-audit --no-fund --ignore-scripts "./$archive" "${peers[@]}"
PI_CODING_AGENT_DIR="$work/agent" node --input-type=module <<'JS'
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { mkdir, writeFile } from 'node:fs/promises';
import { DefaultResourceLoader } from '@earendil-works/pi-coding-agent';
const loader = new DefaultResourceLoader({
  cwd: process.cwd(), agentDir: process.env.PI_CODING_AGENT_DIR,
  additionalExtensionPaths: [resolve('node_modules/@aholbreich/pi-tl')],
  noContextFiles: true, noSkills: true, noThemes: true, noPromptTemplates: true,
});
await loader.reload();
const { extensions, errors } = loader.getExtensions();
assert.deepEqual(errors, []);
const board = extensions.find(extension => extension.commands.has('tl-board'))?.commands.get('tl-board');
assert.ok(board, 'Expected the packed extension to register /tl-board');
await mkdir('.tl/tasks', { recursive: true });
await writeFile('.tl/config.yaml', 'version: 1\n');
const notices = [];
process.env.PATH = ''; // Exercise the installed read path without access to tl.
await board.handler('', { cwd: process.cwd(), ui: { notify: (...args) => notices.push(args) } });
assert.deepEqual(notices, [['No task ledger tasks found.', 'info']]);
console.log('Packed extension read an empty ledger with /tl-board');
JS
