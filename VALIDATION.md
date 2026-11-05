# Public release validation

Zura Premiere Reels 1.10.1, 5 November 2026.

This release makes the Reels plugin available from its own public repository and marketplace. Windows and macOS bootstraps and the complete-plugin updater use public Git access. GitHub CLI, GitHub authentication and OA Motion repository membership are no longer prerequisites for this channel.

## Checks performed

- Node plugin test suite: 37 passed, one skipped, no failures. Includes updater failure handling, source/cache verification, macOS orchestration, bundle integrity, caption/movie validation and real FFmpeg export checks.
- Public updater and macOS bootstrap tests exercise installation without any GitHub CLI calls. Network failures stop before marketplace mutations.
- The real Codex CLI accepted the standalone marketplace and installed plugin 1.10.1 in an isolated workspace configuration without GitHub authentication. The user's normal plugin installation was not changed.
- Windows PowerShell scripts passed parser checks. Bash setup entrypoints passed syntax checks.
- All 457 files in the bundled MCP archive match the pinned public source commit, allowing only CRLF/LF differences in 16 files. The original archive SHA-256 and byte count remain unchanged.
- The public plugin was checked for common embedded credential patterns. Internal template drive paths and client reference review history were removed; no client media is included.

## Limits

The optional real-CLI MCP registration test is skipped unless explicitly enabled. This release did not run the native installers against a live Premiere installation or perform a new Windows/macOS editing benchmark. macOS orchestration tests run with simulated host commands. Existing bundled MCP host-validation notes describe their own scope.

The public release retains MCP 1.28.0 from commit `b8f63b9bd6d541f84e1d6c5d902a3b2130011e53`, with archive SHA-256 `e800fe52b798e2b54ae575ec96b29eb385de445ecf335d0dfad8211f1c629a7d` (2,219,610 bytes).
