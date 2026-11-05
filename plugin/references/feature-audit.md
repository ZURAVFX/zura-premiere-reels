## 16 October 2026: series outro and adjustment-layer release

Plugin 1.6.1 bundles MCP 1.25.1. The compact Reels pack now exposes native adjustment-layer placement, playhead positioning, effect application and keyframe creation/readback. The template has no linked media and imports into the open project. Windows Premiere 26.2 template import and layer placement were verified live. Gaussian Blur (Legacy) 0 to 80 over one second was verified beneath the DIT PIT ending overlay, with sharp graphics in the preview. Mac/older Premiere template compatibility remains unverified. Series selection is command-driven against the live shared-drive Templates_For_Automation folders; unknown assets need an artist selection. No client media is bundled.

# Zura Premiere Reels MCP feature audit

Audit updated: 13 October 2026. Scope: source, plugin, setup and a Windows Premiere framing comparison. Earlier caption rendering and Apple Silicon short-speech CI checks remain useful evidence; long-form Mac transcription and a live Mac Premiere edit remain unverified by this audit.

## Capabilities already present

- 397 registered core tools, 395 in the default profile, and 96 additional authenticated UXP operations, based on release metadata. The focused reels catalog advertises 59 tools.
- Native Premiere transcript inspection through the authenticated UXP bridge. Premiere speech-to-text can also be started through UXP on supported versions; Adobe may use cloud services according to Premiere settings.
- Local silence detection, transcript-led dialogue analysis, reviewed derivative sequences, clip and sequence inspection, direct Motion Position and Scale controls, and review-frame exports.
- Sequence export preflight, a single-sequence export operation, and post-export file verification.
- Caption-track creation and a separate Caption Studio workflow that retains arbitrary preset settings and renders overlay sequences.
- Local health diagnostics, no-write repair planning, and a privacy-safe support bundle.
- Protected local bridge-directory validation for Premiere CEP and After Effects CEP.

These areas already have tools. Adding duplicate tools would increase discovery and editing overhead without filling a real gap.

## Latest live findings

- Fixed a static framing batch that read well in JavaScript tests but failed Adobe's ES3 parser because its receipt used the reserved word `static` as an unquoted object key. The key is quoted and syntax tests now reject reserved ES3 keys. The repaired batch was applied and read back in Premiere.
- Added `set_clip_position_path_batch` for explicitly requested tracking comparisons or exceptional short corrections. It preflights continuous shots, refuses Auto Reframe, existing Position/Scale animation and retiming, and reads back every key. Interpolation cannot be read back from Adobe; actual exports remain required evidence.
- Exported identical 16.44-second static and smooth variants in the open Premiere project. Both are 1080x1920 at 25 fps with V4V caption PNG media interpreted at its actual 24 fps. The captions and original speech remain identical. No outro is included. Static framing is the reusable default, with measured head/face centring rather than microphone/torso centring.
- Verified the rendered translation against the measured smooth path across 375 first-shot frames. This verifies the requested crop motion, not universal performer identification or human editorial approval. The client still chooses the preferred comparison.
- Built the exact pinned source archive and started its compact MCP against the current project. The 1.24.1 full source check passed 295 test files and 5,357 tests, with seven skips. Setup tests cover Mac path/sign-in/configuration logic; they are not a live Mac editing benchmark.
- A real Windows plugin setup exposed inherited PowerShell 7 module paths preventing Windows PowerShell from loading SHA-256 hashing. Version 1.5.7 and MCP 1.24.1 prefer the executing host's built-in modules before setup commands. The repair passes a real native hashing regression with a deliberately invalid inherited module path.
- Re-ran the installed 1.5.7 caption command against the live V4V selection and the pilot's editable caption project, outside delivery. The settings hash matched. The warm render finished in 19.1 seconds and produced 395 RGBA frames at 1080x1920, 24 fps. All 395 frames were pixel-identical to the delivered caption sequence. This is a repeatability and warm-caption timing check for one 16.44-second reel, not a full batch or cold-start benchmark.

Reference branding is optional and never permission to add an outro. Preserve the current brief, genuine camera cuts, exact live preset settings and confirmed S2 speaker assignments. A fixed crop cannot keep a moving head exactly on the centre line throughout; inspect the movement envelope instead of adding needless jumps or default tracking.

## Findings and priorities

### 1. Batch reel production still takes many MCP round trips

There is no resumable end-to-end reel-batch operation or multi-sequence export tool. Each reel is assembled, inspected, exported, and verified through separate operations. That makes a 20-reel edit slower and increases repeated context and tool traffic.

Recommended addition: a review-first batch job that accepts an approved moment list, creates one sequence per reel, applies verified static framing by source shot, and renders/verifies each output. It should checkpoint each reel, safely resume after a failure, and never claim the whole batch succeeded when one item failed. Keep the existing per-operation confirmation, readback, and delivery verification boundaries.

### 2. Transcript access depends on the optional UXP bridge

Premiere's native transcript export and speech-to-text routes require the authenticated UXP bridge. The default CEP setup does not install or authenticate UXP. Premiere speech-to-text may use Adobe cloud services; it is not an offline guarantee.

For a local-first fallback, the Zura skill runs the bundled command against the source path and writes a word-level SRT. It tries MLX on native Apple Silicon, then uses ONNX if MLX installation or inference fails. Windows and Intel Macs use ONNX directly. After a Mac report showed a bad cached MLX environment and an ONNX process with null exit status, the command now creates a fresh versioned environment when the cached Python is incompatible, reports termination signals, and processes long ONNX sources in three-minute chunks to bound memory use. It remembers a failed MLX attempt and reuses a completed transcript before package setup. The Windows command also reuses a known existing Parakeet runtime when present. The bootstrap checks Python and FFmpeg once; the Parakeet package and model install only when a transcript is needed. A future installer could offer UXP transcript access as an explicit optional component, with the Adobe data-handling behaviour explained before transcription starts. Do not make UXP tokens or cloud transcription a hidden prerequisite.

### 3. Caption Studio export is now a one-command batch

The skill reads the live public preset names once and preserves the selected project's full settings. A bundled command loads all editable reel project JSON files into the linked Caption Studio renderer in one scripted browser session, exports transparent PNG sequences, checks contiguous frame numbering, consistent dimensions and RGBA format, and writes a per-overlay FPS/frame-count/duration receipt. The MCP's focused reels pack previously hid its existing footage-interpretation controls and caption overwrite operation, which caused an agent to use Computer Use for a 24-versus-25-fps mismatch. They are now exposed. Image-sequence import accepts the receipt's frame rate and verifies the project item before timeline placement. There is no Computer Use, manual browser file picker or repeated agent UI loop for routine caption finishing. The MCP itself still does not call a stable Caption Studio API or render presets. The browser driver is cached per user and uses the site's own renderer, so site changes can still affect it.

The current live site catalogue was read on the audit date and returned OA_bouncy_final_2, OE_bouncy_final_2, and V4V_EM_v4. This is evidence that the live reader works, not a permanent list. Browser-local custom presets are outside the public catalogue.

### 4. Sequence and export recovery stays in MCP

The focused reels pack now exposes read-only sequence-preset discovery, export-preset discovery, and guarded timeline removal. The skill reads a created sequence's actual timebase, finds a matching installed `.sqpreset` if needed, and verifies the corrected sequence before assembly. The preset scan is bounded and reports when results are incomplete. It searches built-in Premiere installations and an explicit preset override, not every custom user folder. Sequence assembly still uses verified subclips and placement; the experimental QE batch insert is not promoted as a reliable speed shortcut.

Recommended addition: a small, documented read-only catalogue endpoint and supported headless render interface from Caption Studio. That would remove the remaining dependency on its UI structure and avoid needing a browser engine for the export. Keep custom browser-only presets explicitly separate.

### 4. Workflow efficiency and remaining risk

The efficient path is one project read, one complete transcript, one scored shortlist, one framing pilot, batched Premiere assembly, one caption project build, one caption render command and verified exports. Use MCP tools for project mutations and frame reads. Reuse source IDs, transcript and preset selection rather than rediscovering them per reel. Keep summaries and paths in chat; leave full word data and PNGs on disk. Do not launch another Premiere project in the background.

The remaining highest cost is Premiere round trips per reel and visual QA at real camera cuts. A resumable batch MCP operation would reduce these calls, but must preserve readback and per-shot framing checks. Caption export currently relies on a deployed site and a browser engine under a single local command. A Mac user reported that the pinned MLX install failed, so this release adds an automatic ONNX fallback and package-install CI coverage. Full-source transcription and longer caption batches on an actual user Mac still need host verification.

### 5. The connection panel cannot prove Codex-client connectivity

The Premiere panel can report its bridge state and whether a project and active sequence are open. It has no evidence that a particular Codex chat has called the MCP, so it must not display a false “Codex connected” state. The simplified panel now explains how to connect from Codex and places path details and logs under Advanced settings.

## Changes made from this audit

- The built-in shorts-cutdown recipe now routes through static native Motion Position and Scale per shot and review frames. It no longer recommends Auto Reframe.
- The Zura reels skill explicitly prohibits Auto Reframe and Position keyframes between speakers or scene areas. At real camera cuts it uses a direct cut and a new static crop.
- The CEP panel no longer checks npm or offers an updater that could install the upstream premiere-pro-mcp package. MCP and panel updates now come through the Zura Codex plugin.
- The default Windows bridge folder is under the user's Adobe application data, with the same path used by the MCP and CEP panel.

## Deferred

A batch reel job is the highest-value feature addition, but it needs a resumable operation model and licensed-host verification before implementation. Caption Studio API work should be coordinated with that application's owner. The current package remains useful with the existing tools and skill workflow.
