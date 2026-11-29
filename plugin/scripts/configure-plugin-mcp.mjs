import { readFile, access, realpath } from "node:fs/promises";
import { constants } from "node:fs";
import { spawnSync } from "node:child_process";
import { join, dirname, isAbsolute, resolve } from "node:path";
import { homedir } from "node:os";
import { pathToFileURL } from "node:url";

export async function configurePluginMcp({ pluginRoot, runtime, codexHome = process.env.CODEX_HOME || join(homedir(), ".codex"), run = spawnSync }) {
  const manifest = JSON.parse(await readFile(join(pluginRoot, ".codex-plugin", "plugin.json"), "utf8"));
  if (manifest.name !== "zura-premiere-reels") throw new Error("Refusing to configure another plugin.");
  if (!isAbsolute(runtime.node) || !isAbsolute(runtime.entrypoint)) throw new Error("The MCP runtime must use absolute Node and server paths.");
  await access(runtime.node, constants.X_OK);
  await access(runtime.entrypoint);
  const pkg = JSON.parse(await readFile(join(dirname(dirname(runtime.entrypoint)), "package.json"), "utf8"));
  if (pkg.name !== "zura-premiere-mcp") throw new Error("The installed entrypoint is not Zura Premiere MCP.");
  const settings = JSON.parse(await readFile(join(runtime.launcherDirectory, "local-mcp.json"), "utf8"));
  const sameFile = async (first, second) => typeof second === "string" &&
    await realpath(first) === await realpath(second).catch(() => null);
  if (!(await sameFile(runtime.node, settings.node)) || !(await sameFile(runtime.entrypoint, settings.entrypoint)) ||
      settings.env?.PREMIERE_MCP_TOOL_PACKS !== "reels") {
    throw new Error("The Premiere connector is not configured for the bundled Reels runtime.");
  }
  const execute = (args, capture = false) => {
    // PowerShell's literal array avoids cmd.exe quoting of spaces and shell metacharacters.
    const script = `$ErrorActionPreference='Stop'; $ProgressPreference='SilentlyContinue'; $cli=Get-Command codex.cmd -ErrorAction SilentlyContinue; if(-not $cli){$cli=Get-Command codex -ErrorAction Stop}; & $cli.Source @(${args.map(arg => `'${arg.replace(/'/g, "''")}'`).join(",")}); exit $LASTEXITCODE`;
    const command = process.platform === "win32" ? "powershell.exe" : "codex";
    const commandArgs = process.platform === "win32" ? ["-NoProfile", "-NonInteractive", "-EncodedCommand", Buffer.from(script, "utf16le").toString("base64")] : args;
    const result = run(command, commandArgs, { env: { ...process.env, CODEX_HOME: codexHome }, windowsHide: true, timeout: 45000, ...(capture ? { encoding: "utf8" } : { stdio: "inherit" }) });
    if (result.error || result.status !== 0) throw new Error(`Codex ${args.slice(0, 2).join(" ")} failed; no automatic retry performed: ${result.error?.message || `exit ${result.status}`}.`);
    return result;
  };
  const servers = JSON.parse(execute(["mcp", "list", "--json"], true).stdout)
    .filter(item => item.name === "zura-premiere-mcp");
  const transport = servers[0]?.transport;
  if (servers.length !== 1 || !servers[0].enabled || transport?.type !== "streamable_http" ||
      transport.url !== "http://127.0.0.1:" + settings.port + "/mcp" || !transport.http_headers_helper) {
    throw new Error("Codex did not resolve one authenticated Premiere-owned endpoint. Setup is not complete.");
  }
  return runtime;
}

export async function readInstalledRuntime(platform = process.platform, home = homedir(), localAppData = process.env.LOCALAPPDATA) {
  if (platform === "darwin") {
    const installDir = join(home, "Library", "Application Support", "Adobe", "ZuraPremiereMCP");
    const runtime = JSON.parse(await readFile(join(installDir, "runtime.json"), "utf8"));
    return { ...runtime, entrypoint: join(dirname(runtime.entrypoint), "http-server.js"), launcherDirectory: join(installDir, "mcp") };
  }
  if (platform !== "win32" || !localAppData) throw new Error("Only Windows and macOS runtimes are supported.");
  const sourceRoot = (await readFile(join(localAppData, "Adobe", "ZuraPremiereMCP", "source-root.txt"), "utf8")).trim();
  return {
    node: process.execPath,
    entrypoint: join(sourceRoot, "dist", "http-server.js"),
    launcherDirectory: join(localAppData, "Adobe", "ZuraPremiereReelsMCP", "bridge"),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const pluginRoot = process.argv[2];
  if (!pluginRoot) throw new Error("Pass the current installed plugin root.");
  configurePluginMcp({ pluginRoot, runtime: await readInstalledRuntime() }).then(() => {
    console.log("Verified Codex's shared Premiere-owned endpoint. Open Premiere Pro, then start a new Codex chat.");
  }).catch(error => { console.error(error.message); process.exitCode = 1; });
}
