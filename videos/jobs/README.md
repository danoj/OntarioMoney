# Video jobs — one JSON file per video

Each file in this folder is a complete job for one Ontario Money kids video.
Claude Code reads the job file, runs it, and reports back. The runbook
(`videos/README.md`) is the method; the job file is the specific video.

## Fields

- `id` — job id, also the output name stem.
- `title`, `tool_url` — what the video is about, and the real tool page to record.
- `viewport` — record resolution (1920x1080); output is 720p.
- `voiceover_url` — permanent Google Drive download link for the voiceover mp3.
  Voiceovers live in Drive ("Ontario Money videos" folder), never in git.
  Download it with curl into `videos/voiceovers/<id>.mp3` before assembling.
- `voiceover_seconds` — length of the voiceover; the video is the same length.
- `output` — finished file, e.g. `videos/finished/<id>-720p.mp4`. Finished
  videos never go in git.
- `steps` — timed recording steps. Each has `at` (seconds into the voiceover),
  `cue` (the words spoken at that moment), and `do` (the action). Playwright
  sleeps to each timestamp and clicks; the voiceover is overlaid at 0:00.
- `timing_source` — how the `at` times were measured (Whisper word timestamps
  from the voiceover mp3). Do not guess timings.
- `effects` — house style: fade in/out, one zoom at the key moment.
- `script` — the voiceover script; also the caption source.
- `youtube_title`, `youtube_description` — for upload after Dan approves.

## Rules

- Never show a figure that is not the tool's own output.
- If a tool's defaults change, the job is stale — stop and tell Dan.
- Nothing is uploaded or published without Dan seeing the finished video
  first and explicitly approving it.
