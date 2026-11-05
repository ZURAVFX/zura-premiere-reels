# Social pacing and Morph Cut

Remove excessive dead space before captions or censor timings are finalised. The objective is an engaging natural delivery, with small edits hard to notice. Do not strip all breaths, meaningful pauses, reactions or emphasis.

## One pacing pass

- Review the selected passage's word timings and audio once. Gaps above approximately 0.8 seconds are review candidates, not automatic deletions. Shorter gaps may still be dead space; long pauses may carry meaning. Preserve turn-taking, laughter and the setup/payoff.
- For an unneeded pause, start by retaining around 0.2–0.35 seconds between words or 0.4–0.6 seconds at sentence/idea boundaries. These are editable starting points, not mandatory limits. Never overlap words or clip consonants. Use `plan_pause_tightening` with the actual FPS where available, then verify proposed removals in context.
- Record exact source keep ranges and assemble linked picture/dialogue together. Recalculate final caption, speaker and censor timings from those ranges. Do not leave captions or beeps on the old timeline.
- Prefer fewer purposeful edits. A retained natural pause is better than a distracting chain of cuts. Never cut merely because silence detection found a breath.

## Morph Cut eligibility

Consider Morph Cut only for a new same-shot jump created by trimming dead space: the same person, locked camera, unchanged static crop/scale, similar head position, static background and enough source handles. Inspect both sides before applying. Reject camera/speaker changes, reframing cuts, large gestures, moving objects/backgrounds, occlusions, large facial pose changes, different crops or insufficient handles. Never add it to every camera cut.

Apply to the underlying picture clips before caption overlays. Do not morph rendered caption text, censor overlays or graphics. Do not morph audio: keep the speech edit clean and use only a short supported audio fade where needed to prevent clicks without overlapping words.

## Apply and verify

1. Use a run-owned sequence/checkpoint. Discover the supported transition operation. `add_transition` accepts `transition_name: "Morph Cut"`, `track_index`, `cut_point_seconds` and `duration_seconds`; it uses experimental QE on CEP. Prefer a documented supported route when the active host exposes one. Do not invent a transition name or use raw scripting.
2. Start with 3 frames, expressed as `3 / actual_sequence_fps` seconds. Use at most 4 frames unless the user explicitly requests a longer transition. This is the user-selected social edit style and overrides Adobe's broader 10–20-frame starting suggestion. Respect source handles and the actual retained shot lengths; never stretch a clip or repeat frames to manufacture handles.
3. Read the transition back. A successful placement receipt does not establish analysis completion, good interpolation or an invisible cut. Do not assume a fixed sleep means analysis has finished. Use a supported status surface if available; otherwise render a short local preview and inspect consecutive frames through the entire transition, plus playback. Check eyes, mouth, teeth, face outline, hands, microphone and background for doubling, melting, freezes and jumps. Treat any analysis banner, incomplete preview or uncertain result as unverified.
4. Allow one justified duration/cut-point adjustment and re-render. Moving or changing Morph Cut retriggers analysis. If it still warps or cannot finish, remove only that run-owned transition through a supported operation, or reconstruct that run-owned segment from the saved clean plan. Use a clean cut or genuine reaction/alternate view, or retain a little more pause. Never hide a bad Morph Cut with another effect.
5. Verify speech continuity, unchanged intended duration and caption/censor sync. Record actual transition duration, cut, preview path and review outcome. Do not call it invisible based on transition metadata or a single still.

References: [Adobe Morph Cut overview](https://helpx.adobe.com/ie/premiere/desktop/add-video-effects/apply-video-transitions/morph-cut-overview.html), [Adobe tips and techniques](https://blog.adobe.com/en/publish/2015/06/18/morph-cut-tips-tricks-for-best-results).
