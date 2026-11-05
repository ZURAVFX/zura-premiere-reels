# Public release validation

Zura Premiere Reels 1.10.2, 5 November 2026.

This release retires the OA Reels channel and uses the public ZURAVFX repositories for installation, updates and the bundled MCP.

## Checks performed

- Complete MCP `npm run check`: 297 test files passed, 5,402 tests passed and seven skipped, including public-channel preference and legacy migration routing.
- Complete Reels Node suite: 41 passed, one optional real-CLI test skipped, no failures. Includes successful migration, failed setup, changing releases and failed legacy removal.
- Windows PowerShell entrypoints passed parser checks. macOS setup and migration orchestration passed simulated-command tests.
- All 457 bundled MCP files match the pinned public source commit, allowing only CRLF/LF differences. The archive contains no paths to the retired private plugins repository.
- Anonymous HTTP checks confirmed public repository files and the public release endpoint are accessible without GitHub authentication.
- The real Codex CLI accepted the retired marketplace with an empty plugin catalogue, confirming that it no longer advertises Reels.

## Distribution changes

The MCP source updater prefers the public Reels channel. When only the retired OA channel is installed, it resolves and verifies a clean public Reels checkout and invokes that public updater. It never executes a cached private updater. Standalone MCP users retain their separate public source installation route.

Windows/macOS bootstraps and the complete public updater remove only `zura-premiere-reels@oa-motion-software`, after successful public setup. A failed public setup preserves the legacy plugin. Other plugins and marketplaces are preserved.

## Limits

Automated checks establish updater and package behaviour. They do not establish live Premiere editing, playback or render quality. macOS orchestration was simulated on Windows; no new live macOS or Premiere benchmark is claimed.

Bundled MCP: **1.28.1**, public source commit `e3775e5ddb03dd30501fc27e7bbbb334591e8d3e`. Archive SHA-256: `b5b521def1b73a5c96dd996b38ca11cb6e5db3ead80f16292930d7ce5cf638c1`; 2,219,080 bytes.
