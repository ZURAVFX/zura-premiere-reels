# Zura Talking Head, initial style

Use when the user requests Zura Talking Head. This is the approved Comfy contest layout translated into a reusable recipe. It is not a one-click mask generator.

## Composition

- Canvas: 1080 x 1920, square pixels. Choose and verify the sequence frame rate from the source.
- Large screen demonstration above the presenter. Reference mockup screen region: x 8, y 5, width 1064, height 925. Preserve important controls and button presses; crop incidental desktop chrome before shrinking useful content.
- Rounded webcam panel below: reference x 36, y 1215, width 1008, extending to the bottom. Approximate top corner radius 110 px. Scale these measurements proportionally for other 9:16 resolutions.
- Presenter head cutout extends above the panel. Track order bottom to top: screen, webcam base, rounded frame treatment, captions, masked presenter duplicate. Webcam base and duplicate must use identical source ranges, timing, Motion and colour correction.
- Captions occupy the space between screen and webcam, centred near x 540, y 1020. Resolve the exact OE preset from Caption Studio. These are visible text coordinates, not necessarily the imported overlay's Motion position. Measure the rendered text bounds before positioning. The masked head can overlap captions occasionally, but never obscure essential words or eyes.
- Optional full-screen webcam outro uses separate caption placement with clear face and mouth visibility. Do not carry the split-layout caption position into it.

## Grade and mask

Use MCP color_correct for webcam clips only. The reference grade was temperature +28.33, exposure +0.583, contrast +15.83, saturation 121.67, whites +28.33, other basic controls zero. These are a reference for that recording, not universal defaults. Start neutral for new footage and compare rendered frames.

Copy only Lumetri Color to the head duplicate with copy_effects_between_clips. Do not copy Opacity or Motion as part of colour matching: the duplicate owns its tracked mask. Read all written controls back, then compare a render. Already graded supplied footage should not receive the grade again.

Check live mask capabilities. A mask-presence detector does not create or track masks. Preserve an existing tracked native mask. If creation is unsupported, report that precise limitation; never fabricate an API, change opaque mask data, or silently use ComfyUI. Computer use is a last resort for the essential unsupported operation only.

## Editorial and delivery contract

1. Keep one authoritative frame-based edit map for picture, dialogue, captions, music and SRT. Apply pause changes before mask tracking wherever possible. A post-export trim requires identical time mapping for all derivatives and an explicit project/export discrepancy record.
2. Preserve the start and end of every spoken word. Inspect adjacent source words at each cut, including words intentionally excluded. Never leave the onset of the next word in an outro.
3. Preserve action context: for each demonstrated stage change, retain the button press and enough of the resulting screen to explain the transition. Protect those intervals from pause shortening.
4. Check dialogue continuity and sync around every edit, replacement VO boundary and outro. Levelling cannot recover speech missing from a recording; use an alternate take or supplied replacement.
5. Derive export range from the final intended picture and dialogue endpoints. Verify the last spoken word, final visible frame and tail. Inspect playback across cuts, not only contact sheets. Export SRT from the final mapped word timings and export dialogue separately when requested.

## Automation backlog

Priority: verified batch Lumetri writes with duplicate-layer parity; native mask creation/tracking with capability probes and progress; linked frame-accurate range removal preserving mask/keyframe time; a reusable native rounded-panel recipe; action-aware editorial review; final word/end-range checks; one-command audio/SRT handoff. Ship each with failure receipts and live-host evidence. Mock tests alone do not prove Adobe compatibility.

## Executable helpers

Run scripts/zura-talking-head.mjs with an input JSON containing webcamNodeId, headNodeId, optional width/height and grade, followed by a new output JSON path. It validates and scales the layout plan; it does not apply it to Premiere. The final-caption-timing.mjs module exports mapCaptionWords and toSrt for a shared retained-frame map. It refuses edits crossing spoken words.


## Automated local cutout

Use render_person_matte on the webcam-only source, with verified source FPS and a continuous-shot frame range. The Zura installer supplies its Node runtime and downloads the checksum-verified model automatically. Import the returned first_frame as an image sequence at receipt fps. Place this cutout above captions with the same Motion and source timing as the webcam base. Keep the base rounded panel below. Inspect hair, hands and temporal edges before delivery. This is person matting, not an API for Adobe's native Object Mask. No separate Python, ComfyUI or manual model setup is required.
