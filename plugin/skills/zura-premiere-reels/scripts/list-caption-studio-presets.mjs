#!/usr/bin/env node

import { readFile, readdir, stat } from "node:fs/promises";
import { join, resolve } from "node:path";
import { homedir } from "node:os";
import { pathToFileURL } from "node:url";

const args = process.argv.slice(2);
async function validSource(root) {
  try {
    const pkg = JSON.parse(await readFile(join(root, "package.json"), "utf8"));
    await stat(join(root, "scripts", "caption-studio-presets.mjs"));
    return pkg.name === "zura-premiere-mcp";
  } catch { return false; }
}

async function installedSource(dataRoot) {
  const adobeRoot = join(dataRoot, "Adobe");
  const candidates = [];
  for (const name of ["ZuraPremiereMCP", "ZuraPremiereReelsMCP"]) {
    const installRoot = join(adobeRoot, name);
    try {
      const recorded = (await readFile(join(installRoot, "source-root.txt"), "utf8")).trim();
      if (await validSource(recorded)) return recorded;
    } catch { /* Check a newer installed source below. */ }
    try {
      for (const entry of await readdir(installRoot, { withFileTypes: true })) {
        if (!entry.isDirectory() || !entry.name.startsWith("plugin-source-")) continue;
        const path = join(installRoot, entry.name);
        if (await validSource(path)) candidates.push({ path, modified: (await stat(path)).mtimeMs });
      }
    } catch { /* No installation at this location. */ }
  }
  candidates.sort((a, b) => b.modified - a.modified);
  if (candidates.length) return candidates[0].path;
  throw new Error("No installed Zura MCP source contains the Caption Studio preset helper. Run Zura setup once to refresh the bundled MCP source.");
}
const rootFlag = args.indexOf("--source-root");
let sourceRoot;
if (rootFlag >= 0) {
  if (!args[rootFlag + 1]) throw new Error("--source-root needs the bundled MCP source path.");
  sourceRoot = resolve(args[rootFlag + 1]);
  args.splice(rootFlag, 2);
} else {
  const dataRoot = process.platform === "win32" ? process.env.LOCALAPPDATA : join(homedir(), "Library", "Application Support");
  if (!dataRoot) throw new Error("The local application-data folder was not found; run Zura setup once.");
  sourceRoot = await installedSource(dataRoot);
}
try {
  if (!(await validSource(sourceRoot))) throw new Error("The selected source lacks the Zura Caption Studio preset helper. Run Zura setup once.");
  const { runPresetCli } = await import(pathToFileURL(join(sourceRoot, "scripts", "caption-studio-presets.mjs")).href);
  await runPresetCli(args);
} catch (error) { process.stderr.write(`${error.message}\n`); process.exitCode = 1; }
