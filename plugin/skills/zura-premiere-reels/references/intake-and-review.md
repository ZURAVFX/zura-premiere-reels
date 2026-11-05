# Intake and artist review

## Resolve the brief before editing

Read the supplied brief and existing answers first. Return a short summary of the required deliverables: distinguish the YouTube episode, social cut-downs and standalone reels, their counts, durations and aspect ratios. A named caption preset opts into captions. Never ask the user to repeat an answer already given.

Use a guided questionnaire in compact groups (up to three questions per tool call). Prefill the facts from the brief and ask only unresolved choices. Finish the questionnaire before expensive transcription, assembly or rendering; independent read-only project inspection can continue while awaiting answers. Do not scatter optional creative questions throughout the edit.

1. **Deliverables and selection:** confirm only missing counts/lengths/platforms. Ask whether to produce exactly the requested number or **twice as many distinct candidates** for artist selection. Explain the total, for example “6 candidates to choose 3 reels”. Oversupply applies to standalone clips, not automatically to full episodes or cut-downs. Never pad with weak or repeated moments; report a source limitation.
2. **Options for each video:** one version (recommended), or two named options. When options are wanted, resolve which dimension changes: opening hook, pacing, framing or caption treatment. Keep the core meaning intact. Separate an alternate treatment of the same moment from a different candidate. State the resulting count across all deliverable types before starting; doubling candidates and creating two options means four times as many exports, not twice. Do not silently multiply a long-form episode.
3. **Finish:** captions on which deliverables; exact available style; framing preference; any required branding, music, outro and audible censorship. Retrieve a missing caption catalogue once before presenting its choice. V4V defaults apply only to a V4V workflow request, not selection of its caption preset alone. Respect existing answers and supplied brand assets.
4. **Content boundaries:** required topics/lines, exclusions, sensitive names or phrases, and any reference edit. Let “Follow the brief” be a valid answer. Do not make the user invent creative instructions just to progress.
5. **Handoff:** artist’s local delivery folder and whether they want a local package only or explicitly want the selected exports uploaded to OA Clip Review. Reviewers can be selected on the site. Uploading footage is a separate external transfer; do not treat a local folder request or a review URL as upload authorisation. Never send messages to reviewers without explicit instruction.

Offer a single “Use these defaults and continue” route: exact brief counts, one treatment per video, supplied finish and existing preferences, local review package, artist selection before management. Record resolved answers in the work ledger. If optional questions receive no answer, state these defaults and proceed when the question tool’s rules permit it. Missing essential source information remains an actual blocker; an unanswered optional preference is not.

After the questionnaire, work through assembly, captions, export and technical QA without unnecessary interruptions. Collect uncertain transcript phrases and creative decisions into one compact artist review note with exact file/time references. Do not pretend a transcription is a listening pass, but do not stop repeatedly for a phrase the artist can check during the explicitly requested artist review. Correct confirmed wording in the editable caption project and re-render before claiming a corrected export.

## Delivery contract for OA Clip Review

Export to this structure, with full-quality files clearly separated by purpose:

```text
<Project>/
  <Project>.prproj
  Caption Studio Projects/                 # when used
  Overlay Videos/                       # keep all linked MOV files
  Audio Assets/                            # when generated and linked
  Review/
    01 YouTube/
      Project_YouTube_01_Episode_Option-A_v01.mp4
    02 Social Cut-downs/
      Project_SocialCutDown_01_Title_Option-A_v01.mp4
    03 Reels/
      Project_Reel_01_Title_Option-A_v01.mp4
    04 Options/                            # surplus candidates or alternate treatments
      03 Reels/
        Project_Reel_04_Title_Option-A_v01.mp4
        Project_Reel_01_Title_Option-B_v01.mp4
    review-package.json
    START HERE.md
```

Omit unused folders. The Review folder contains finished reviewable exports and their index, not raw media, overlays, scripts, autosaves or intermediate renders. An export is still pending artist approval. Never call a file artist-approved or management-approved based on technical checks alone. Keep the editable project and generated linked assets outside Review. Do not copy original footage by default.

Use stable deliverable numbers, descriptive titles, an option letter and a revision number. Keep the same slot number when replacing a version. Use the matching sequence title in Premiere so the artist can find the corresponding edit. Do not put a full YouTube episode in a folder named Final Reels. Old Final Reels packages remain importable on the site; create new packages using Review.

For an existing verified batch, build a work manifest:

```json
{"project":"Duffy","deliverables":[
 {"file":"/absolute/verified-export.mp4","kind":"youtube","title":"Interview","number":1,"option":"A","version":1},
 {"file":"/absolute/verified-reel.mp4","kind":"reel","title":"Losing my accent","number":3,"option":"A","version":1}
]}
```

Run `node <skill folder>/scripts/prepare-review-package.mjs --manifest <work manifest.json> --output-dir <delivery folder>` for a plan, then add `--apply` to copy verified exports into the structured package. It checks existing-file collisions, verifies copied bytes and writes a relative-path index. It never overwrites exports, edits a Premiere project, copies original source media, uploads videos or signs off a review. Newly exported files may already use the planned destinations; those are verified in place. Use `candidate:true` for surplus candidates; option B and later automatically go into Options. Copying is intentional for an existing delivery; remove superseded run-owned duplicates only after verifying references and preserving needed user links.

Select the master folder or Review on https://oa-clip-review.vercel.app/new-review.html. The importer discovers all four groups and excludes source/project assets. On the site:

1. **Artist review:** uploader or administrator watches each candidate, chooses Approved or Don’t use, leaves private reminders and replaces videos. Replacements create a new version and require a new decision. Notes on old versions remain in private history. Nothing reaches assigned management until the artist explicitly signs off.
2. **Management review:** only the approved versions are passed on. Management retains Approve / Needs changes / Don’t use and time-stamped comments. Artist notes stay private. The stage bar remains visible at the top of the UI.

The site can make smaller review copies; keep the local full-quality files and the editable project as the durable delivery. Never automatically upload client footage or manufacture artist approval to complete the workflow.

The final chat handoff must list every deliverable group with counts/durations and direct links, led by the full YouTube episode when requested. Link the master Review folder and editable project as well. State technical QA and any remaining artist playback checks separately. Do not finish by linking only the last revised reel.
