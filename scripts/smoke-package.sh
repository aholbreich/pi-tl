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
process.env.PATH = ''; // Everything below must work without the tl CLI.
const notices = [];
const statuses = new Map();
const ui = { notify: (...args) => notices.push(args), confirm: async () => true, setStatus: (key, text) => statuses.set(key, text), setWidget: () => {}, theme: { fg: (_color, text) => text } };
const commands = extensions.find(extension => extension.commands.has('tl-init')).commands;
await commands.get('tl-init').handler('', { cwd: process.cwd(), hasUI: true, ui });
assert.deepEqual(notices.at(-1), [`Initialized task ledger in ${process.cwd()}.`, 'info']);
assert.equal(statuses.get('pi-tl'), 'tl: 0r', 'Expected the task summary to read the new ledger without tl');
await board.handler('', { cwd: process.cwd(), ui });
assert.deepEqual(notices.at(-1), ['No task ledger tasks found.', 'info']);
console.log('Packed extension initialized a ledger and read it with /tl-board');

// Full agent workflow through the packed tools, still without tl on PATH:
// create and link, discover, claim, note, hand off, close and history.
const extension = extensions.find(entry => entry.tools.has('tl_create'));
const tool = name => extension.tools.get(name).definition;
const ctx = { cwd: process.cwd(), sessionManager: { getSessionId: () => 'smoke' } };
const call = async (name, params) => {
  const result = await tool(name).execute('smoke', params, undefined, undefined, ctx);
  assert.ok(!result.isError, `${name}: ${result.content[0].text}`);
  return result;
};
const created = await call('tl_create', { tasks: [
  { title: 'Add SSO configuration', tags: ['auth'] },
  { title: 'Switch login to SSO', depends_on: ['#1'] },
] });
const [config, login] = created.details.created;
assert.deepEqual((await call('tl_find', {})).details.ids, [config]);
await call('tl_claim', { id: config });
await call('tl_update', { id: config, note: 'Configured the provider', status: 'pending_human', reason: 'Which tenant?' });
await call('tl_update', { id: config, status: 'resolved', reason: 'Use the staging tenant' });
await call('tl_claim', { id: config });
await call('tl_update', { id: config, status: 'done' });
assert.deepEqual((await call('tl_find', {})).details.ids, [login]);
const history = (await call('tl_task', { id: config, history: true })).content[0].text;
for (const event of ['created', 'claimed', 'note_added', 'pending_requested', 'pending_resolved', 'closed']) {
  assert.match(history, new RegExp(`${event} by pi:smoke`));
}
console.log('Packed agent tools ran create, link, find, claim, note, hand-off, close and history without tl');
JS
