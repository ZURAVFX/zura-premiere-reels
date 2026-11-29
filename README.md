# Zura Premiere Reels

Reels setup shares the Premiere-owned MCP endpoint with the standalone tool. Open Premiere before using Reels in Codex. After updating from an older version, restart Codex once to close its old tool sessions.

A Codex plugin for editing local footage in Adobe Premiere Pro. Choose strong moments, create vertical reels and other deliverables, add captions, and keep the edit in Premiere.

**Public download and installation. No GitHub account or OA Motion membership is required.**

[Download the latest release](https://github.com/ZURAVFX/zura-premiere-reels/releases/latest) · [Report a problem](https://github.com/ZURAVFX/zura-premiere-reels/issues)

## Install with Codex

You need the Codex app on Windows or macOS and an installed, licensed copy of Adobe Premiere Pro. Paste this into Codex:

```text
Install Zura Premiere Reels from https://github.com/ZURAVFX/zura-premiere-reels.
Read its README and setup skill, detect Windows or macOS, and run the verified
platform bootstrap. Install missing prerequisites and the plugin's bundled
Premiere MCP and panel. This repository is public: do not request GitHub sign-in
or OA Motion membership. Preserve my existing projects and working tools.
Complete setup in this chat, verify the installation, and tell me any remaining
restart steps. Never restart applications automatically.
```

Setup installs missing tools, adds the public Reels plugin marketplace, and installs the bundled MCP and Premiere connection panel. You may need to approve Codex sign-in or native operating-system prompts. Do not share passwords or tokens in chat.

After setup, open a new Codex chat. If Premiere was open during installation, restart it when your work is saved. The panel is under **Window > Extensions > Zura Premiere MCP**.

### Manual bootstrap

Clone this repository into a new folder, or extract the release ZIP. Inspect the setup scripts, then run the command for your platform from that folder.

Windows PowerShell:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\plugin\scripts\bootstrap-zura-premiere-reels.ps1
```

macOS Terminal:

```bash
bash plugin/scripts/bootstrap-zura-premiere-reels.sh
```

Windows uses WinGet for missing prerequisites. On macOS, native Homebrew is needed when dependencies are missing. Setup reuses compatible tools and does not install Premiere itself. See the [setup skill](plugin/skills/setup-zura-premiere-reels/SKILL.md) for platform details and recovery.

If the Codex CLI and prerequisites are already installed, the plugin can also be added with:

```sh
codex plugin marketplace add ZURAVFX/zura-premiere-reels --ref main --sparse .agents/plugins --sparse plugin
codex plugin add zura-premiere-reels@zura-vfx-reels
```

Then ask Codex to set up Zura Premiere Reels to install its bundled MCP and panel. Adding the plugin alone does not complete Premiere setup.

## Use it

Mention **Zura Premiere Reels** in a new Codex chat, provide the local footage and describe the edit. For example:

> Make five vertical reels from this interview, each 20–40 seconds long. Keep the speaker centred and ask me which caption preset to use.

The plugin helps with moment selection, editable timelines, shot framing, captions, exports and organised review packages. It uses the currently open Premiere project and checks results through the local connector.

Transcription can run locally with Parakeet. Caption overlays use the live Caption Studio preset renderer. First use can download transcription models and browser dependencies. Optional online review services and user-supplied series templates are separate from the public plugin; no client footage, branding or outro media is included. Supply your own approved local assets when needed.

## Update

Ask Codex:

> Update Zura Premiere Reels and its bundled Premiere MCP.

Or invoke `$update-zura-premiere-reels`. The [update skill](plugin/skills/update-zura-premiere-reels/SKILL.md) refreshes the public plugin, verifies the source commit and cached files, then installs the pinned MCP and panel. It does not require GitHub sign-in. Updates run when requested, with no scheduled background updater.

This is the current Reels channel: `zura-premiere-reels@zura-vfx-reels`. The private OA release has been retired. Public setup and updates remove `zura-premiere-reels@oa-motion-software` only after the public replacement succeeds, preserving other plugins and marketplaces. To migrate an existing OA installation, use the install prompt above. No access to the old repository is needed.

## Release details

- Plugin: **1.10.3**.
- Bundled [Zura Premiere MCP](https://github.com/ZURAVFX/zura-premiere-mcp): **1.28.2**.
- The pinned source commit, archive size and SHA-256 are recorded in the [bundle manifest](plugin/assets/zura-premiere-mcp-source.manifest.json).
- The plugin metadata declares the MIT licence. The bundled MCP carries its own licence and upstream notices inside its archive.

This release changes public distribution and setup. It does not establish a new live Premiere editing benchmark or guarantee a particular editing time. See [validation](VALIDATION.md) for the checks performed and their limits.
