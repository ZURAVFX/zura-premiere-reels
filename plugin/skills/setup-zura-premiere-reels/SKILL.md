---
name: setup-zura-premiere-reels
description: Install or repair the local Zura Premiere Reels MCP and Premiere connector when the user asks to set up Zura Premiere Reels.
---

# Set up Zura Premiere Reels

For an already installed plugin, requests to update or get the latest version use [the complete update skill](../update-zura-premiere-reels/SKILL.md). Running setup alone does not refresh plugin skills, assets or the marketplace. First-time installation and repair follow this skill.

Run this setup when the user asks to install, set up, or repair Zura Premiere Reels, including during the one-prompt GitHub install. Detect Windows versus macOS first. Run the corresponding packaged installer; do not switch to the upstream npm package or use Computer Use for installation. Adobe Premiere Pro must already be installed and licensed.

The editing skill bundles command-driven local Parakeet transcription and scripted Caption Studio preset rendering. Python and FFmpeg are prerequisites; model and browser-driver packages install on first use into a per-user cache. No interactive browser file selection or Computer Use is needed. Follow the editing skill's Caption Studio reference; do not reinstall the MCP just because the caption runtime has not been prepared yet.

## macOS

- Inspect `git`, `codex`, `node`, `npm`, `ffmpeg` and `ffprobe` once. Before installing any package, distinguish Intel hardware from Apple Silicon running a translated shell: check `uname -m` and `/usr/sbin/sysctl -in sysctl.proc_translated` (1 means Rosetta; an absent flag is not translated). Select `/opt/homebrew/bin/brew` on Apple Silicon or `/usr/local/bin/brew` on Intel. If under Rosetta, use `/usr/bin/arch -arm64 /bin/bash` for Homebrew/bootstrap execution with native `/opt/homebrew/bin` and `/opt/homebrew/opt/node@24/bin` ahead of the Intel paths. Preserve working tools and existing Intel Homebrew; do not uninstall it or edit unrelated shell profiles. Respect `CODEX_HOME`, paths containing spaces and `$HOME/.local/bin`. Do not use WinGet, `%APPDATA%`, PowerShell or Windows drive letters on Mac. See [Homebrew prefixes](https://docs.brew.sh/FAQ#why-should-i-install-homebrew-in-the-default-location) and [Apple's Rosetta flag](https://developer.apple.com/documentation/apple-silicon/about-the-rosetta-translation-environment).
- If native Homebrew is required but absent, download and inspect its official installer from `https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh`, then launch that absolute script path interactively in Terminal with `osascript` and safe quoting. Use an ARM64 shell on Apple Silicon. Ask the user only to handle the visible native administrator/password/automation prompts, never to send credentials. Do not start with unattended mode when administrator approval is needed or delegate copying/running the command to the user. If automated Terminal launch is denied or unavailable, report that exact limitation and then give the official manual fallback. Wait on the same installation and verify native `brew --prefix` before resuming. Homebrew's initial admin approval is separate from the per-user MCP/npm installation; do not use sudo for the latter or bypass Gatekeeper, privacy controls or company policy.
- When the plugin is not yet available, install Git if needed and clone `https://github.com/ZURAVFX/zura-premiere-reels.git` into a new user-writable directory. Resolve and verify `main` with `git ls-remote` and `git rev-parse HEAD`, then inspect `plugin/scripts/bootstrap-zura-premiere-reels.sh`, `macos-path.sh` and `bootstrap-zura-premiere-reels.mjs` at that commit. This repository is public: no GitHub CLI, GitHub sign-in or organisation membership is required. Preserve any existing checkout and local modifications.
- For first-time bootstrap or marketplace repair, run the verified `bootstrap-zura-premiere-reels.sh` once with the selected native Homebrew PATH. It installs missing tools, uses a user prefix for the official Codex CLI without sudo, checks sign-ins, skips unrelated LFS downloads and reinstalls only the target plugin. Do not manually perform all its stages and then repeat them through the bootstrap. Preserve the working bundled official Codex CLI; one official update is needed only if absent or missing marketplace support. Compatible Node.js 20.19+ with npm is reused; `node@24` is the choice when installing missing/incompatible Node, not a mandatory replacement for working Node. Report actual versions. If a dependency enters lengthy source compilation, inspect/reconcile only the setup job you started and report the architecture/OS/bottle limitation before another attempt. Do not silently compile for hours, force unsupported installs or kill unrelated jobs.
- Once installed, select the current enabled public Zura plugin from `codex plugin list --json`, not an old versioned cache path. Run `bash <that source.path>/scripts/setup-zura-premiere-reels.sh`. For a deterministic lookup after Node is available:

  ```bash
  plugin_root="$(codex plugin list --json | node -e 'let input=""; process.stdin.on("data",x=>input+=x); process.stdin.on("end",()=>{const p=JSON.parse(input).installed.filter(x=>x.pluginId==="zura-premiere-reels@zura-vfx-reels"&&x.enabled);if(p.length!==1)process.exit(1);process.stdout.write(p[0].source.path);});')" || exit 1
  bash "$plugin_root/scripts/setup-zura-premiere-reels.sh"
  ```

- Setup verifies the pinned ZIP hash/size, extracts with native `ditto` under `~/Library/Application Support/Adobe/ZuraPremiereReelsMCP`, and installs the bundled MCP and CEP panel per user. It reuses matching dependencies/builds, runs `codex mcp add zura-premiere-mcp` with verified absolute Node/server paths and the reels environment, then checks `codex mcp list --json` resolves exactly one enabled server with those paths. This same-name user override takes precedence over the plugin's cached declaration; do not remove it, mutate plugin caches, add differently named duplicates or set system-wide launch environment variables. Finder does not need Terminal's PATH. Run current setup once after an update to refresh the source path.
- Budget five minutes of active setup excluding downloads and user approval. Wait for the current process; permit one diagnostic and one justified retry, then report the exact error. Never loop installs or restart apps automatically. Restart Premiere only if it was open; open a new Codex chat to load the updated MCP. A successful local install is not proof of a live Premiere connection.

## Windows

### Prerequisites and bounded recovery

- Inspect `winget`, `git`, `codex`, `node` and `npm` once. Refresh this shell's PATH from the machine/user PATH and installed Git, Node and `%APPDATA%\npm` folders before deciding a command is missing. Prefer `codex.cmd` and `npm.cmd` to avoid PowerShell shim-policy failures. Never download Codex from an unofficial package.
- For first-time bootstrap or marketplace repair, run `scripts/bootstrap-zura-premiere-reels.ps1` from this verified public Zura plugin source. It handles the required tools, one official CLI update if marketplace commands are missing, Codex sign-in, public repository access, one targeted plugin reinstall and bundled-source setup. Wait for its existing process; do not duplicate it. Guide the user only for App Installer installation, sign-in approval or an actual Windows prompt.
- Before marketplace add/upgrade, set `GIT_LFS_SKIP_SMUDGE=1` for that process. The sparse plugin includes the MCP ZIP as a normal tracked source asset; unrelated root/software installers must not block Git checkout. Restore the previous environment value afterwards. Never remove another marketplace or plugin.
- If the shell fails before running with `MXC launcher: enumerate MXC volume` and `os error 1265`, retry one read-only prerequisite check outside the failing sandbox launcher through the normal approval mechanism, then use that approved execution path for this setup. Do not claim prerequisites are missing, reset credentials, change network drives, or send the user back to the beginning. If that path is denied, report the exact approval rejection.
- Once the plugin is installed, use the installed record below to select its current setup script. The installer reports five stages, verifies the Node version, fingerprints build inputs and reuses a successful matching build. Do not rebuild, reinstall Node, run setup repeatedly, or wait indefinitely when it already succeeded.
- Budget five minutes of active setup work excluding required downloads and time the user spends approving sign-in/Windows prompts. If a stage is taking longer, report the stage and pending process; poll it with bounded waits. Allow one diagnostic check and one justified retry, then report the exact unresolved error. A timed-out or unknown process must be reconciled before retrying. Do not restart Premiere or Codex automatically.

### Install the bundled MCP

1. Use the installed plugin record to find its setup script, so an older cached copy cannot be selected after an update. Run this PowerShell command:

   ```powershell
   $codex = Get-Command codex.cmd -ErrorAction SilentlyContinue
   if (-not $codex) { $codex = Get-Command codex -ErrorAction SilentlyContinue }
   if (-not $codex) { throw "Codex CLI was not found on PATH." }
   $pluginList = (& $codex.Source plugin list --json | ConvertFrom-Json)
   if ($LASTEXITCODE -ne 0) { throw "Could not read the installed Codex plugin list." }
   $installed = @($pluginList.installed | Where-Object { $_.name -eq "zura-premiere-reels" -and $_.enabled })
   $publicPlugin = @($installed | Where-Object { $_.marketplaceName -eq "zura-vfx-reels" })
   if ($publicPlugin.Count -eq 1) { $plugin = $publicPlugin[0] }
   elseif ($installed.Count -eq 1) { $plugin = $installed[0] }
   else { throw "Enable one installed Zura Premiere Reels plugin before running setup." }
   $setup = Join-Path $plugin.source.path "scripts\setup-zura-premiere-reels.ps1"
   if (-not (Test-Path -LiteralPath $setup -PathType Leaf)) { throw "The installed Zura plugin setup script was not found at $setup." }
   & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $setup
   if ($LASTEXITCODE -ne 0) { throw "Zura Premiere Reels setup failed with exit code $LASTEXITCODE." }
   ```

2. Wait for the installer to finish. It uses the MCP source bundled in this plugin, installs Node.js LTS with `winget` only if needed, builds and installs the local MCP, installs and auto-starts the CEP panel, and removes only known old differently named Zura registrations. It runs `codex mcp add zura-premiere-mcp` with verified absolute Node/server paths and checks the effective configuration with `codex mcp list --json`. Keep this same-name user override; it avoids duplicate servers and desktop PATH dependence without rewriting a cached plugin declaration.
3. Confirm the installer reports success and `zura-premiere-mcp` is available on PATH. Do not claim Codex is connected until a fresh chat successfully calls the MCP.
4. Do not restart Premiere or Codex automatically. Tell the user if Premiere must be restarted to load the panel and if Codex must be restarted because Node.js was installed during setup. Do not ask them to repeat the installation.

If PowerShell or Windows raises a security prompt, stop and ask the user to resolve it directly. Do not click through security prompts. If setup fails, report the failing step and exact error, then stop rather than installing the upstream package.

The OA Reels channel is retired. Use only this public repository for setup and updates. Public bootstraps and the complete updater remove the known retired Reels plugin after successful public setup; they preserve other OA plugins and marketplaces. Never run an updater from the retired channel.
