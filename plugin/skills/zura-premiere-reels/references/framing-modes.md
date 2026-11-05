# Centred performer framing

## Common requirements

The user's current brief chooses the mode. Static framing remains the default; a request for smooth tracking permits a reviewed native Slower Motion Auto Reframe pass or measured native Motion animation within a continuous shot. Never use camera paths that travel between speakers or animated transitions between source camera shots.

For the default reference style, use a rare short correction only to prevent actual clipping from significant movement when a wider static composition or useful direct cut cannot resolve it. Keep the same performer and shot, hold the crop before and after, and verify the actual render. Do not follow ordinary head motion. A strict no-tracking request disables this exception; continuous tracking still requires an explicit request.

Identify the intended performer in each shot. Use the face/head centreline for horizontal centring, checked against the upper body. Microphones, hands, furniture, another speaker or the whole scene must not pull the centre sideways. Target exactly 50% of output width, with at most 1% measurement/rounding error when establishing a crop. Preserve headroom; horizontal centring does not mean putting the face vertically in the middle of the screen.

Centre the full visible head, not just a face detector's rectangle. On profile and three-quarter views, include the crown and back of the skull when establishing its horizontal midpoint; a nose or facial-feature box can bias the crop. Use face detection for identity and movement, then verify full-head placement in actual rendered pixels with a temporary centreline guide. Do not bake that guide into delivery. Check the start and representative poses through the shot before approving the crop.

Inspect the whole movement envelope, including laughs, leaning forward/back, gestures and head turns. Keep the complete head and important gestures in frame, including the caption safe area. Widen when necessary rather than cutting off the subject or introducing black borders. Changing scale cannot recover pixels outside the original recording.

Use one cached set of source measurements for both variants. Cache camera cuts and performer identity. Analyse only the shortlisted passage, not the full recording again. Do not equate detection confidence, property readback or geometric estimates with visual approval.

## A: static with movement-triggered jump cuts

Hold native Motion Position and Scale constant within each segment. Real camera cuts always establish a new crop. Within one continuous source shot, a large sustained movement or impending loss of the head/important gesture may justify a direct cut to a new centred crop. This is an explicit exception to the default rule against crop-only cuts.

Use natural speech/gesture beats where possible; keep audio continuous and do not remove words merely to make the framing cut. Ignore ordinary small head motion. Do not cut on a timer, make repeated tiny corrective jumps or make two identical adjacent crops. First consider a wider static crop. Choose enough framing change to read as an intentional cut. Check both sides and the full resulting held segments.

A fixed frame cannot keep a moving face exactly on the centreline at every instant. Establish each crop centrally, preserve visibility, measure subsequent drift and disclose it when comparing options. Never label a static result perfectly centred throughout when it is not.

Apply with `set_static_clip_framing_batch`; use supported video splits or source segment assembly. The final effect stack must have no Position keyframes or Auto Reframe.

## B: smooth continuous reframing, only when requested

First trial Premiere's built-in Auto Reframe with Slower Motion. Do not install a custom tracking panel, Python tracker or browser tool. The existing connection panel and bundled MCP already provide the route. A 15-second real Premiere export comparison favoured native Slower Motion over our unreleased custom dead-zone tracker: less crop travel and lower late-shot centring error. This is evidence for the pilot choice, not a guarantee for every shot.

Create a short clean landscape source-shot sequence from original media, preserving the existing edit. Call `auto_reframe_sequence` with its verified `sequence_id`, `motion_preset: "slower"`, target width/height and a distinct name. Activate the returned sequence explicitly. Sequence creation verifies dimensions only; analysis is asynchronous. Review an actual export after analysis, including start/middle/end and large leans, before adopting it. After a timeout, inspect existing sequences before retrying. Build a caption-free tracking pilot before final captions/assembly so graphics are not used as tracking subjects.

If native composition is off-centre, use only its normal static Reframe Offset control with `get_effect_properties` and `set_effect_property`, resolving the returned exact property name/index. Measure a clear face/head frame and the full movement envelope, preserve Y, verify units through rendered pixels and read back the change. On the tested host an offset-X change of 0.05 moved the image about 54 pixels at output width 1080: it is normalised, not a raw pixel value. Never reuse that calibration blindly or pass a pixel error such as 100 directly. Re-export and review centring, bounds and movement peaks. Do not trust a hand-occluded face detection or claim exact continuous centring.

Native Auto Reframe does not guarantee a horizontal-only dead zone, a maximum movement speed, exact centre alignment or reliable subject identity. Reject unwanted vertical movement, wobble, speaker changes, clipping or distracting tracking. A strict horizontal-only requirement cannot be marked verified through ordinary Motion readback; inspect the actual rendered transform. Prefer a wider static view when native tracking fails. If the user explicitly wants a measured custom Motion alternative, use the existing batch below, not a new extension.

Never read/write opaque Generated Keyframes, Hash arb data or Overwrite generated path internals to force a static result. Retain Auto Reframe only in a requested, visually approved tracking variant. Remove/reconstruct it for static delivery. For measured native Motion paths, use the separate clean-source route below.


Follow the same performer within each uninterrupted camera shot. Keep scale fixed unless a separately justified gentle adjustment is needed. Use measured face-centre trajectories and smooth noise in local computation, not a succession of model guesses or per-frame tool calls. Start with sparse measurements, increasing density around significant movement or uncertain identity. Reject detections that switch to another face; review/interpolate short gaps only within the same performer and shot.

Create one continuous native Motion Position path per shot with `set_clip_position_path_batch`. It accepts pixel positions and clip-relative times, converts host units and verifies all stored keys in one request. It refuses existing animated Position and Auto Reframe, so build the variant from a clean source or static duplicate. Do not send vectors to the older scalar `add_keyframe` tool. Readback does not prove smooth motion or interpolation: inspect an actual short video export.

Use a sufficiently dense, smoothly calculated path with linear interpolation to avoid unintended Bezier overshoot. Bound the crop to the source image. Do not let smoothing produce lag that clips a lean or laughter, or follow every facial twitch. If exact centre alignment and smoothness conflict during a rapid movement, widen and review the trade-off; never claim both guarantees without rendered evidence.

At a genuine camera or performer change, split first and start a new path directly. Never animate the crop from speaker one to speaker two, even in tracking mode.

## Approved large-movement correction mode

When the brief requests the approved very slow tracking, hold the crop through ordinary head movement. Correct only a substantial sustained lean or impending loss of the performer. This is a separate mode from continuous tracking and interval-based snap reframing. Keep Y and Scale fixed; move horizontally only, within the same performer and uninterrupted camera shot. Reset directly at real camera cuts.

Measure movement locally once and calculate the path in a batch. Use a dead zone and sustained-movement check so facial twitches cannot trigger corrections. Plan with look-ahead so the correction begins before a predictable large lean reaches the crop edge. Use a broad ease-in/ease-out with zero velocity at each end, then hold the new position. Do not follow every sample, oscillate back immediately, or use regular one-second position jumps. Thresholds and speed must suit the actual shot and approved pilot, not an unverified universal number.

Apply a measured native Motion path with `set_clip_position_path_batch` on a clean shot. Do not default to Auto Reframe's Slower Motion: it does not enforce the required dead zone or horizontal-only movement. No custom extension is needed for native Motion paths. Verify actual exported motion around the lean, fixed vertical framing, head visibility and image bounds. A static crop or stored keyframe receipt alone is not proof that this mode was delivered.

## A/B comparison

Use the same source ranges, speech edits, audio, dimensions, FPS and captions in both versions. Label sequences and exports clearly. Review opening/middle/end, every real or movement-triggered cut, and the peaks of lean/laughter/gesture. Check actual playback for wobble, drift, late catches, head clipping, black edges, distracting crop jumps and caption collisions.

When approved reference reels are supplied, inspect and record their shot size, face placement, movement, cut timing, typography, highlighted words, speaker colours, caption grouping, safe areas and audio. The current explicit client brief overrides an older reference. Do not claim a match to a URL you could not view. Follow [approved references](approved-references.md).

### Built-in MCP framing helpers

Use `plan_slow_horizontal_correction` for measured, rare horizontal-only corrections within one real shot and subject. Supply pixel coordinates, correction timing and movement reasons; the helper enforces speed limits and holds between corrections. Apply its keys with `set_clip_position_path_batch` after verifying the active project and sequence. Do not rebuild path arithmetic in each chat.

Use `verify_head_centering` on exported full-head measurements at opening/middle/end, movement extremes and cut boundaries. Default settled-target tolerance is 1% of output width. A face detector box is not a full-head measurement. The chosen slow-rare mode permits declared temporary drift during movement, but does not excuse an off-centre settled target. Review actual playback as well as sample errors. Neither helper detects people or approves unseen pixels. If the installed MCP lacks these helpers, report the version gap and update through the supported installer; do not claim they ran.

## Production feedback: establish, hold, protect detail

For V4V, these rules take precedence over older comparisons above:

- Establish the correct centred composition on the FIRST visible frame after every real camera cut. Never animate from an incorrect starting crop into the intended composition. Set that opening position statically; opening drift is not a tracking correction.
- Hold wide cameras still when the performer remains safely framed. A settled head being slightly off centre during ordinary motion is not sufficient reason to move. Do not add movement simply because a later pose is more central. Inspect the full movement envelope before choosing the opening crop.
- Keep rare horizontal correction very slow and subtle, only for a substantial sustained lean threatening visibility or a clearly unusable composition. Hold before and after; keep Y and Scale fixed. The subtle correction on the closer shot around 30 seconds was approved. Do not generalise that approval to unnecessary wide-shot movement.
- Protect actual image detail. A wide camera is not automatically suitable for a tight portrait punch-in. Record the effective source crop dimensions and output/source enlargement ratio, accounting for source prescale and any earlier crop or upscale. More than 1 output pixel per source pixel flags quality review, not a guarantee that lower ratios look sharp. Inspect face detail in the actual export at 100% alongside the source. Codec softness, focus and prior upscaling can fail even below that threshold.
- Prefer a wider centred composition or a useful existing closer camera when a crop looks soft. Do not enlarge a low-detail wide shot just to match another angle's head size. A blurred-background layout or other changed design requires an approved reference or user choice; do not silently add it. Never sacrifice head visibility or invent missing detail to achieve a numeric target.
- Rare extreme laughs or large movements may need stronger tracking. Offer that as an explicit artist instruction for the affected passage. Do not make stronger or faster tracking the batch default. Review its actual playback for dizziness, clipping and identity errors.
- Captions must not use em dashes. Replace punctuation-only em dashes cleanly without changing spoken wording, word timings, palette roles or the exact preset. Read captions once for punctuation and transcription errors before rendering.

Record opening framing, movement reason (or static), crop-quality evidence and any explicit tracking override per shot. This is reusable production guidance, not proof that an existing export has been corrected.


During finishing, review the opening speaker, reaction shots and footage beneath end graphics as ordinary shots: establish the full head centrally at every genuine camera cut. Camera changes, including before blur and under an outro, are allowed. Check composition and continuity rather than rejecting the cut itself. Widen a safe static crop before adding tracking to repair a lean; do not use continuous tracking to mask speech jump cuts. Use an intentional centred scale change or an approved whoosh for an eligible same-shot join, then inspect actual playback. Ordinary movement within an established crop is not by itself an off-centre failure.
