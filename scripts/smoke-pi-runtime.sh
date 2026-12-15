#!/usr/bin/env bash
# Run the extension's write path inside the installed `pi` binary (a Bun build),
# where native Node addons can crash the process. Skips when pi is not installed.
set -euo pipefail
if ! command -v pi >/dev/null; then echo "pi not on PATH; skipping"; exit 0; fi
root=$(cd "$(dirname "$0")/.." && pwd)
work=$(mktemp -d)
# The probe lives in the checkout so modules resolve exactly as when Pi loads the extension.
probe="$root/.pi-runtime-probe.ts"
trap 'rm -rf "$work" "$probe"' EXIT
mkdir "$work/project"
cat > "$probe" <<TS
import extension from "./src/index.ts";
export default async function () {
  const tools = new Map<string, any>();
  const commands = new Map<string, any>();
  const fake: any = {
    on() {}, registerShortcut() {},
    registerTool: (tool: any) => tools.set(tool.name, tool),
    registerCommand: (name: string, command: any) => commands.set(name, command),
    exec: () => { throw new Error("the extension must not run processes"); },
  };
  extension(fake);
  const ui = { custom() {}, notify() {}, confirm: async () => true, setStatus() {}, setWidget() {}, theme: { fg: (_c: string, t: string) => t } };
  await commands.get("tl-board").handler("", { mode: "tui", cwd: "$work/project", hasUI: true, ui });
  const ctx = { cwd: "$work/project", sessionManager: { getSessionId: () => "runtime" } };
  const call = (name: string, params: object) => tools.get(name).execute("probe", params, undefined, undefined, ctx);
  const created = await call("tl_create", { tasks: [{ title: "Runtime probe" }] });
  const [id] = created.details.created;
  const updated = await call("tl_update", { id, note: "written inside pi" });
  if (!id || updated.isError) throw new Error(updated.content[0].text);

  console.error("PI-RUNTIME-OK " + id);
}
TS
output=$(cd "$work/project" && pi --no-extensions -e "$probe" --list-models 2>&1 || true)
echo "$output" | grep -E "symbol lookup" || true
if ! grep -q PI-RUNTIME-OK <<<"$output"; then
  echo "$output" | tail -20
  echo "pi runtime smoke test failed" >&2
  exit 1
fi
echo "Extension wrote to a ledger inside $(pi --version) without crashing"
