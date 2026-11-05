import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { homedir } from "node:os";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

export function bootstrapMac({ platform = process.platform, home = homedir(), run = spawnSync } = {}) {
  if (platform !== "darwin") throw new Error("Use the Windows bootstrap on Windows; this route is macOS only.");
  const execute = (command, args, capture = false, env = process.env) => run(command, args, { env, windowsHide: true, ...(capture ? { encoding: "utf8", timeout: 45000 } : { stdio: "inherit" }) });
  const checked = (command, args, capture = false, env) => {
    const result = execute(command, args, capture, env);
    if (result.error || result.status !== 0) throw new Error(`${command} ${args.slice(0, 2).join(" ")} failed: ${result.error?.message || `exit ${result.status}`}. No automatic retry was performed.`);
    return result;
  };
  const json = (args, env) => JSON.parse(checked("codex", args, true, env).stdout);
  const updateCodex = () => checked("npm", ["install", "--global", "--prefix", join(home, ".local"), "@openai/codex@latest", "--no-audit", "--no-fund"]);
  if (execute("codex", ["plugin", "marketplace", "list", "--json"], true).status !== 0) {
    updateCodex();
    checked("codex", ["plugin", "marketplace", "list", "--json"], true);
  }
  console.log("[2/4] Checking Codex sign-in and public repository access...");
  if (execute("codex", ["login", "status"], true).status !== 0) {
    console.log("Approve Codex device sign-in yourself; this process resumes afterwards. Never paste credentials.");
    checked("codex", ["login", "--device-auth"]);
  }
  const access = execute("git", ["ls-remote", "https://github.com/ZURAVFX/zura-premiere-reels.git", "refs/heads/main"], true);
  if (access.error || access.status !== 0 || !/^[a-f0-9]{40}\s+refs\/heads\/main\s*$/.test((access.stdout || "").trim())) throw new Error("Cannot reach the public Zura Premiere Reels repository. Check connectivity; GitHub sign-in is not required.");
  console.log("[3/4] Refreshing only the public Zura Reels marketplace and Zura plugin...");
  const env = { ...process.env, GIT_LFS_SKIP_SMUDGE: "1" };
  const marketplaces = json(["plugin", "marketplace", "list", "--json"]);
  if (marketplaces.marketplaces?.some(item => item.name === "zura-vfx-reels")) checked("codex", ["plugin", "marketplace", "upgrade", "zura-vfx-reels"], false, env);
  else checked("codex", ["plugin", "marketplace", "add", "ZURAVFX/zura-premiere-reels", "--ref", "main", "--sparse", ".agents/plugins", "--sparse", "plugin"], false, env);
  const plugins = json(["plugin", "list", "--json"]);
  if (plugins.installed?.some(item => item.pluginId === "zura-premiere-reels@zura-vfx-reels")) checked("codex", ["plugin", "remove", "zura-premiere-reels@zura-vfx-reels"]);
  checked("codex", ["plugin", "add", "zura-premiere-reels", "--marketplace", "zura-vfx-reels"]);
  const installed = json(["plugin", "list", "--json"]).installed?.filter(item => item.pluginId === "zura-premiere-reels@zura-vfx-reels" && item.enabled) || [];
  if (installed.length !== 1 || !installed[0].source?.path) throw new Error("Expected exactly one enabled installed Zura plugin.");
  console.log("[4/4] Running the current installed plugin's verified bundled-source setup...");
  checked("/bin/bash", [join(installed[0].source.path, "scripts", "setup-zura-premiere-reels.sh")]);
  if (plugins.installed?.some(item => item.pluginId === "zura-premiere-reels@oa-motion-software")) {
    checked("codex", ["plugin", "remove", "zura-premiere-reels@oa-motion-software"]);
  }
  console.log("Zura setup completed. No application was restarted automatically. Open a new Codex chat; restart Premiere only if it was already open.");
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try { bootstrapMac(); } catch (error) { console.error(error.message); process.exitCode = 1; }
}
