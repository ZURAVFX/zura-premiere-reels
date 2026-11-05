---
name: update-zura-premiere-reels
description: Update the complete public Zura Premiere Reels integration, bundled Premiere MCP and Adobe panel when asked to update Zura Premiere Reels, the Premiere MCP or the Zura Premiere plugin.
---

# Update Zura Premiere Reels

Treat “update Zura Premiere Reels”, “update the Premiere MCP” and `/update` with this plugin mentioned as a request for the complete Zura integration update. `/update` is conversational shorthand, not a registered Codex built-in command. The explicit skill is `$update-zura-premiere-reels`.

1. Read `codex plugin list --json` (prefer `codex.cmd` on Windows). Select exactly one enabled `zura-premiere-reels@zura-vfx-reels` and its current `source.path`. Do not use an old versioned cache. If missing, follow [setup](../setup-zura-premiere-reels/SKILL.md) for installation and prerequisites.
2. Run `node <source.path>/scripts/update-zura-premiere-reels.mjs` once. Wait on that process. It checks Codex sign-in and anonymous public repository access, verifies the remote main commit, refreshes only this marketplace, reinstalls only this plugin even if its version is unchanged, compares every tracked public plugin file against the installed cache, and runs the newly installed setup. LFS skipping applies only to marketplace add/upgrade. All other plugins and projects are preserved.
3. The current setup verifies the pinned source ZIP and installs its MCP and Premiere panel. The updater verifies the installed runtime, exact absolute-path Zura registration, reels tool schemas and remote public commit again. It writes a receipt at `$CODEX_HOME/zura/premiere-reels-update.json` (default `~/.codex`). Report the public source commit, plugin and MCP versions. A successful marketplace refresh alone is not a complete update.
4. Ask only for actual sign-in or native security prompts. Never request tokens, install the upstream npm MCP, substitute a newer public MCP for the pinned bundle, or restart apps. On failure, report the exact stage and retain the distinction between installed and verified latest. Do not loop retries. A new Codex chat loads refreshed tools and skills; Premiere needs a restart if it was open when its panel was updated. Installation verification alone does not prove a live Premiere connection.

Releases are published to the public ZURAVFX/zura-premiere-reels repository. Users pull them through this update action without a GitHub account or organisation membership. Do not install scheduled background updates or claim publisher-side remote installation. Changes to the public MCP must be bundled and released in the public Reels plugin before this updater distributes them.

The OA Reels channel is retired. Use only this public repository for setup and updates. Public bootstraps and the complete updater remove the known retired Reels plugin after successful public setup; they preserve other OA plugins and marketplaces. Never run an updater from the retired channel.
