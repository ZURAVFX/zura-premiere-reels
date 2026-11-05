import { readFile, access, mkdir } from "node:fs/promises";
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
  const path = join(pluginRoot, ".mcp.json");
  const config = JSON.parse(await readFile(path, "utf8"));
  const server = config.mcpServers?.["zura-premiere-mcp"];
  if (!server) throw new Error("The plugin's Zura MCP declaration is missing.");
  await mkdir(codexHome, { recursive: true, mode: 0o700 });
  const execute = (args, capture = false) => {
    // PowerShell's literal array avoids cmd.exe quoting of spaces and shell metacharacters.
    const script = `$ErrorActionPreference='Stop'; $ProgressPreference='SilentlyContinue'; $cli=Get-Command codex.cmd -ErrorAction SilentlyContinue; if(-not $cli){$cli=Get-Command codex -ErrorAction Stop}; & $cli.Source @(${args.map(arg => `'${arg.replace(/'/g, "''")}'`).join(",")}); exit $LASTEXITCODE`;
    const command = process.platform === "win32" ? "powershell.exe" : "codex";
    const commandArgs = process.platform === "win32" ? ["-NoProfile", "-NonInteractive", "-EncodedCommand", Buffer.from(script, "utf16le").toString("base64")] : args;
    const result = run(command, commandArgs, { env: { ...process.env, CODEX_HOME: codexHome }, windowsHide: true, timeout: 45000, ...(capture ? { encoding: "utf8" } : { stdio: "inherit" }) });
    if (result.error || result.status !== 0) throw new Error(`Codex ${args.slice(0, 2).join(" ")} failed; no automatic retry performed: ${result.error?.message || `exit ${result.status}`}.`);
    return result;
  };
  let standalone = "";
  try { standalone = await readFile(join(codexHome, "config.toml"), "utf8"); }
  catch (error) { if (error.code !== "ENOENT") throw error; }
  for (const name of ["zura-premiere-reels", "premiere-reels", "premiere-pro-leancoderkavy", "premiere-pro-mcp"]) {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (!new RegExp(`^\\s*\\[mcp_servers\\.(?:"|')?${escaped}(?:"|')?(?:\\.|\\])`, "m").test(standalone)) continue;
    execute(["mcp", "remove", name]);
  }
  // The command is an absolute Node path. Passing the inherited Windows PATH
  // through `codex mcp add --env` can exceed cmd.exe's command limit on systems
  // with many installed tools and prevent registration altogether.
  const env = { ...server.env, PREMIERE_MCP_TOOL_PACKS: "reels" };
  // User configuration overrides the cached plugin declaration under the same name.
  execute(["mcp", "add", "zura-premiere-mcp", ...Object.entries(env).flatMap(([key, value]) => ["--env", `${key}=${value}`]), "--", runtime.node, runtime.entrypoint]);
  const effective = JSON.parse(execute(["mcp", "list", "--json"], true).stdout).filter(item => item.name === "zura-premiere-mcp");
  const transport = effective[0]?.transport;
  if (effective.length !== 1 || !effective[0].enabled || transport?.type !== "stdio" || transport.command !== runtime.node || transport.args?.length !== 1 || transport.args[0] !== runtime.entrypoint || transport.env?.PREMIERE_MCP_TOOL_PACKS !== "reels") {
    throw new Error("Codex did not resolve exactly one enabled Zura MCP with the verified absolute runtime. Setup is not complete.");
  }
  return { node: transport.command, entrypoint: transport.args[0] };
}

export async function readInstalledRuntime(platform = process.platform, home = homedir(), localAppData = process.env.LOCALAPPDATA) {
  if (platform === "darwin") return JSON.parse(await readFile(join(home, "Library", "Application Support", "Adobe", "ZuraPremiereMCP", "runtime.json"), "utf8"));
  if (platform !== "win32" || !localAppData) throw new Error("Only Windows and macOS runtimes are supported.");
  const sourceRoot = (await readFile(join(localAppData, "Adobe", "ZuraPremiereMCP", "source-root.txt"), "utf8")).trim();
  return { node: process.execPath, entrypoint: join(sourceRoot, "dist", "index.js") };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const pluginRoot = process.argv[2];
  if (!pluginRoot) throw new Error("Pass the current installed plugin root.");
  configurePluginMcp({ pluginRoot, runtime: await readInstalledRuntime() }).then(() => {
    console.log("Verified Codex's effective Zura MCP registration with absolute Node/server paths. Open a new Codex chat; no repeated installation is needed.");
  }).catch(error => { console.error(error.message); process.exitCode = 1; });
}
