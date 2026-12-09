# Video production runbook — Ontario Money (for Claude Code on Dan's PC)

**Status: DRAFT — pilot only. Nothing published without Dan seeing it first and explicitly approving it.**
Written 2026-12-08 by Muse, after Dan asked: can the video pipeline run without him in the middle?

## The idea in one paragraph

Muse writes the script and the voiceover. Claude Code, running on Dan's own PC,
reads a job file, drives a real headed browser through the real Ontario Money
tool, records it, assembles video + voiceover + captions with ffmpeg, and writes
the finished file to a fixed folder under a fixed name. Dan's only jobs are the
first-time setup and approving each finished video before it is uploaded. The
pattern repeats per video, so the whole kids cluster can be worked through
systematically — pilot first, batch after the pilot proves the pipeline.

## Why this works (and what it replaces)

- The earlier finding stands: AI video generation is out — it invents footage
  and garbles numbers. A headed browser driving the real tool cannot garble
  anything, because every number on screen is the live calculator.
- The screen recording IS the animation. The compound-interest page races two
  jars year by year; the recording captures that motion. No separate animation
  step is needed.
- Voiceover is AI (Muse's TTS). Dan confirmed 2026-12-08 the AI voiceover is
  "way better than i would do" — his voice is not used.
- Assembly is deterministic: video + audio + captions from the script text.
  Nothing in it needs a human decision per video once the job file is right.

## Tools (first-time setup, on Dan's PC only)

- Node.js 22+ (the site already needs it).
- Playwright (`npm i -D playwright` in the project, then `npx playwright install chromium`).
  Playwright drives the headed browser AND records the viewport to video
  (`video: { mode: 'on', size: { width: 1280, height: 720 } }`). That is the
  recording — no separate screen recorder is needed for the pilot. If a video
  ever needs the mouse cursor visible, fall back to ffmpeg screen capture
  (Windows: `gdigrab`, macOS: `avfoundation`, Linux: `x11grab`) — Playwright's
  built-in video does not reliably show the cursor.
- ffmpeg (install once: Windows `winget install ffmpeg`, macOS `brew install ffmpeg`,
  Linux `apt install ffmpeg`). Used for assembly, captions, and thumbnails.
- The repo: `danoj/OntarioMoney`. Videos do NOT go in git (large binaries).
  Working folder on Dan's PC: `~/OntarioMoney/videos/` (create it first run).
  Voiceover mp3s live in Dan's Google Drive, in the "Ontario Money videos"
  folder, shared anyone-with-link (reader). Each job file carries a
  `voiceover_url` — a permanent Drive download link. Claude downloads it with
  curl into `videos/voiceovers/<job-id>.mp3` before assembling. No manual file
  handling by Dan; no expiry.
  Finished videos go to `videos/finished/<job-id>-720p.mp4`.
  Nothing in this folder is committed to the repo.

## Job file format

One JSON file per video in `videos/jobs/<job-id>.json`:

```json
{
  "id": "compound-interest",
  "title": "Simple vs compound interest: which grows faster?",
  "tool_url": "https://ontariomoney.ca/kids/compound-interest-calculator/",
  "viewport": { "width": 1280, "height": 720 },
  "voiceover": "videos/voiceovers/compound-interest.mp3",
  "voiceover_seconds": 74.7,
  "output": "videos/finished/compound-interest-720p.mp4",
  "youtube_title": "Simple vs Compound Interest: $1,000 at 6% for 20 Years",
  "youtube_description": "Two jars. Same $1,000, same 6% a year. After 20 years one has $2,200 and the other has $3,207. Try it yourself: https://ontariomoney.ca/kids/compound-interest-calculator/",
  "steps": [
    { "at": "0:00", "do": "Open the tool page, kid view, both jars at $1,000, year 0. Hold 3 seconds." },
    { "at": "0:08", "do": "Click 'Wait another year' until the simple jar reaches year 20 ($2,200). Hold on the totals." },
    { "at": "0:20", "do": "Start over. Click 'Wait another year' through the compound jar to year 20 ($3,207), slow enough to see it pull ahead." },
    { "at": "0:45", "do": "Show both totals side by side: $2,200 vs $3,207." },
    { "at": "0:55", "do": "Switch to the borrowing mode ($500 on a credit card at 19.99%). Advance a few years so the debt visibly grows." },
    { "at": "1:05", "do": "Back to the saving view, both jars, end card: ontariomoney.ca." }
  ],
  "captions": "Captions come from the script text below, one sentence per cue. Do not auto-transcribe — the script IS the caption source."
}
```

Rules for every job:
- **Measure the voiceover first, then write timed steps.** Transcribe the
  voiceover with word timestamps (Muse has a local faster-whisper setup in
  `~/workspace/.venv-stt/`) and record the anchor times in the job file's
  `timing_source`. Every step carries an exact `at` time and the `cue` — the
  words spoken at that moment. Playwright sleeps to each timestamp and clicks;
  the voiceover is overlaid at 0:00 in post. The video timeline is authored to
  the voiceover timeline. Do NOT record at a fixed pace and stretch the video
  afterwards — take 1 of the pilot did that and the race was at year 13–15
  while the voice was still saying "Year one".
- **Show the destination first.** When the script states the end result in
  the intro, jump the tool to the end state briefly, hold it while the voice
  says the numbers, then reset (Start over) before the step-by-step part.
  Viewers need to see where the story ends before they care how it gets
  there. Verify the preview frame shows the end totals with a screenshot.
- **House style (one zoom, fades, high-res record).** Record at 1920x1080 and
  deliver at 720p so zooms stay sharp. Fade in 0.5s at the start, fade out
  0.5s at the end. One zoom per video at the key moment (zoompan into the
  element the voice is naming), about 1.4x, easing in over 0.5s. Measure the
  zoom region from a screenshot of the frame; do not guess pixel coordinates
  blind. Keep the effect set small and identical across videos so the batch
  stays repeatable.
- Never type a number into the tool that the script does not say. Never show a
  figure that is not the tool's own output.
- Figures must be the tool's defaults unless the job says otherwise. If a
  tool's defaults change, the job is stale — stop and tell Dan, do not record
  with wrong numbers.
- Captions on every video (kids watch muted; teachers play videos without sound).
- Thumbnail: a still of the key moment (here: the two jars at $2,200 vs $3,207),
  exported with ffmpeg at the frame where both totals are visible.

## Pilot job — compound interest (job id: `compound-interest`)

- Tool: https://ontariomoney.ca/kids/compound-interest-calculator/
  (Simple vs Compound Interest Calculator, Grades 7–9. Defaults: $1,000 at 6%
  for 20 years → $2,200 simple, $3,207 compound; borrowing mode $500 at 19.99%.)
- Voiceover: already made by Muse — download it from the `voiceover_url` in
  `videos/jobs/compound-interest.json` (74.7 seconds) into
  `videos/voiceovers/compound-interest.mp3`. Do not regenerate it.
  > "Two jars. Same thousand dollars. Same six percent a year. After twenty
  > years, one has twenty-two hundred dollars, and the other has three thousand
  > two hundred and seven. Same money, same rate. What's different? The simple
  > jar only earns interest on the thousand dollars you started with. Sixty
  > dollars a year, every year. Twenty years, twelve hundred dollars of interest,
  > twenty-two hundred total. The compound jar earns interest on the interest
  > too. Year one: sixty dollars. Year two: you're earning interest on a thousand
  > and sixty, so sixty-three dollars and sixty cents instead of sixty. It starts
  > slow, and then it takes off. By year twenty: three thousand two hundred and
  > seven dollars. The difference is a thousand and seven dollars, and you didn't
  > add a single dollar. That's why starting early matters. And it works the other
  > way too. Borrow five hundred dollars on a credit card at twenty percent, pay
  > nothing back, and the debt grows the same way, against you. Try it yourself.
  > Race the jars on Ontario Money."
- Steps: as in the job format above.
- Output: `videos/finished/compound-interest-720p.mp4` (1280×720, ~75 seconds).
- Verification (Claude must do this before handing the video over):
  1. `ffprobe` the file: duration ≈ voiceover length, video stream 1280×720,
     audio stream present.
  2. Extract 3 frames (start, middle, end) and check the jars and totals are
     visible and correct ($2,200 / $3,207).
  3. Report the file path, duration, and file size. Do NOT upload anywhere.
- Dan watches it, approves or asks for a re-take, and only then is it uploaded
  (upload is manual in YouTube Studio, or a Muse browser task — not Claude's job).

## After the pilot proves the pipeline

Batch manifest — one video per kids tool (19 pages) plus one explainer per K7
test topic (7 topics: budgeting, interest rates, earning and saving, taxes,
credit and debt, consumer awareness, financial fraud). Each gets a job file in
the same format; Muse writes the script + voiceover for each, Claude records
and assembles. Order: the K7 topic explainers first (they are the gap-feedback
destinations on the practice test), then the grade-banded tools.
Do NOT write all 26 job files now — write the next one after the pilot is
approved, so a pipeline fix only has to be made once.

## Where videos live after finishing

- YouTube: the Ontario Money channel (https://www.youtube.com/@OntarioMoney,
  created 2026-12-08, monetisation off). Upload is a separate step, manual or
  via a Muse browser task — not part of a Claude job.
- On the site: the finished mp4 is embedded SELF-HOSTED on the tool page /
  the test's gap feedback — never a plain YouTube embed on /kids/ pages
  (tracking + possible ads). The site embed and the YouTube upload are the same
  file.
- Shorts (vertical 9:16) are a later variant, not the pilot: the tool page is
  responsive, so a 720×1280 viewport recording is possible, but the jars stack
  vertically — test it as its own job after the landscape pilot works.

## Hard rules

- Real tool only. No AI-generated footage, no stock video, no invented numbers.
- Nothing is published or uploaded without Dan seeing it first and explicitly
  approving publication. A finished file in `videos/finished/` is not approval.
- No personalized ads on /kids/ pages — the video embed follows the same rule.
- If a tool's figures change (rates, minimum wage, tax rules), the job file and
  voiceover are stale — re-record, do not patch the old video.
- If Playwright cannot drive a step (a button moved, a label changed), stop
  that job and report it — do not improvise clicks.
