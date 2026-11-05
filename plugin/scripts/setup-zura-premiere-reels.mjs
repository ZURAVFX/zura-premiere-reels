import { readFile, mkdir, access } from "node:fs/promises";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { homedir } from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";
import { configurePluginMcp, readInstalledRuntime } from "./configure-plugin-mcp.mjs";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const runChecked = (run, command, args, options) => {
  const result = run(command, args, options);
  if (result.error || result.status !== 0) throw new Error(`${command} failed: ${result.error?.message || `exit ${result.status}`}. No automatic retry was performed.`);
};

export async function verifyBundle(pluginRoot) {
  const bundle = join(pluginRoot, "assets", "zura-premiere-mcp-source.zip");
  const manifest = JSON.parse(await readFile(join(pluginRoot, "assets", "zura-premiere-mcp-source.manifest.json"), "utf8"));
  const bytes = await readFile(bundle);
  const hash = createHash("sha256").update(bytes).digest("hex");
  if (manifest.source_repository !== "https://github.com/ZURAVFX/zura-premiere-mcp" || !/^[a-f0-9]{40}$/.test(manifest.source_commit) || manifest.bundled_source_sha256 !== hash || manifest.bundled_source_bytes !== bytes.length) throw new Error("The bundled source does not match its pinned repository/commit, size and SHA-256 manifest. Do not install a replacement package.");
  return { bundle, manifest, hash };
}

export async function setupPlugin({ platform = process.platform, pluginRoot = root, home = homedir(), run = spawnSync, configure = configurePluginMcp, readRuntime = readInstalledRuntime } = {}) {
  if (platform === "win32") {
    runChecked(run, "powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", join(pluginRoot, "scripts", "setup-zura-premiere-reels.ps1")], { stdio: "inherit", windowsHide: true });
    return;
  }
  if (platform !== "darwin") throw new Error("Zura Premiere Reels setup supports Windows and macOS only.");
  const { bundle, manifest, hash } = await verifyBundle(pluginRoot);
  const sourceRoot = join(home, "Library", "Application Support", "Adobe", "ZuraPremiereReelsMCP", `plugin-source-${hash.slice(0, 16)}`);
  try { await access(join(sourceRoot, "package.json")); }
  catch (error) {
    if (error.code !== "ENOENT") throw error;
    await mkdir(sourceRoot, { recursive: true, mode: 0o700 });
    runChecked(run, "/usr/bin/ditto", ["-x", "-k", bundle, sourceRoot], { stdio: "inherit" });
  }
  const pkg = JSON.parse(await readFile(join(sourceRoot, "package.json"), "utf8"));
  if (pkg.name !== "zura-premiere-mcp" || pkg.version !== manifest.source_package_version) throw new Error("The extracted bundled package name/version does not match its manifest.");
  const installer = join(sourceRoot, "scripts", "install-zura-premiere-mcp.sh");
  await access(installer);
  runChecked(run, "/bin/bash", [installer, "--plugin-managed"], { stdio: "inherit", env: { ...process.env, HOME: home } });
  await configure({ pluginRoot, runtime: await readRuntime("darwin", home) });
  console.log("Codex's effective Zura MCP registration is verified with absolute runtime paths. No manual registration is needed; open a new Codex chat. Restart Premiere only if it was already open.");
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  setupPlugin().catch(error => { console.error(error.message); process.exitCode = 1; });
}
