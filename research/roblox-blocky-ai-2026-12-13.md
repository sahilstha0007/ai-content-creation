# Roblox Blocky AI Video — Full Research
Date: 2026-12-13. Sources checked with Agent Reach (yt-dlp YouTube backend), GitHub search, vault notes, and local files.

## 1. Reference videos (fetched, not guessed)
### Ref 1 — "Say Please" (Blocko)
- URL: https://www.youtube.com/shorts/R2xC39x02kM — 146s, 4,234,191 views, 78,503 likes, 182 comments, uploaded 2026-12-08, channel Blocko (309k subs).
- Auto-captions downloaded (`/tmp/ref/R2xC39x02kM.en-orig.vtt`, not verified line-by-line). Story: people are born with a "3" on the chest; each "please" costs one from the speaker and forces exact compliance only. Hero finds loopholes in badly worded commands, saves the street from Mr. Sharp / bulldozers, final perfect "please" banishes them. Ends taking the trash out anyway and leaving it there.
- Visuals (contact sheet, 36 panels): word captions bottom, numbered "3" badges, police / town / house / classroom scenes.
- Comments: mostly jokes and idea variations.
- Do NOT copy: name "Blocko", Mr. Sharp, chant lines, "please" rule verbatim.

### Ref 2 — "Balloon Picked the WRONG Guy!" (LONE STUDIO)
- URL: https://www.youtube.com/shorts/D33fsz1EULs — 10s, 24,638 views, 6 comments, uploaded 2026-12-07. No subtitle track (silent/visual only).
- Visuals (10 panels): grass field at sunset; boy offers pink heart balloon to blonde girl; balloon/twist to blushing brown-haired boy; girl angry.
- Lesson: silent 10s twist works, but low views vs narrated format. Long narrated format wins for views.

## 2. Trend (ytsearch via yt-dlp)
"In This Town / In This World Roblox Animation" trend: Cocajola, RandomAI, Nafay 3D, Cash Kali tutorials; compilations up to ~971k views (JA8MKcAVt-s). Examples seen: Ucnu6MlhHo0, OG0Ki3N0JKw, RjovnAJ-Fh0, uIqUz_-RrlQ (260k), xYR6AItHfFI, ZjevJcMNo4Y.

## 3. GitHub (searched)
- enraidev/roblox-animation-free-skill (42★): Three.js + Remotion TikTok 9:16, `/roblox-story` skill.
- Hyant4/Roblox-Blender-Animation-Skill (39★); evaera/roblox-animation-transfer (54★); HitanshG07/AI-Vid benchmarks; Jeff9James/skills Blender R6 workflow.
- Decision: reuse user's own proven local engine instead of adopting a new repo (see §5).

## 4. Vault (Atlas Obsidian: `/home/sahil/Documents/Notes/Atlas`)
Folder `04 - Resources/Short-Form Video/` (29 MD files). Key files read:
- `Programmatic 3D Video Generation.md`, `Production Stacks.md`, `Format Teardowns - 3D and AI Video.md`, `TikTok Reference Teardown - Blox Dai Kichkandi.md` (129.5s Nepali, median shot 1.65s).
- `BLOCKY_STORY_REELS_PROMPT.md` (in `3D-Styles-Pack/roblox-style-story-reels/` + 36 ref jpgs): measured format — 30–45s, 3.6 w/s, shots HOME_WIDE / CHANT_MCU / TWIST_ECU etc., captions 1–3 words at 69% height, yellow karaoke, film.json schema, QA checklist.
- Vault has NO mp4 attachments (notes only).

## 5. Local files found (user's own assets — reuse these)
Repo: `/home/sahil/ai content creation` (remote `sahilstha0007/ai-content-creation`, gh logged in, repo+workflow scopes).
- 35 MP4s outside node_modules: `output/deliver/` (short.mp4 54M 30.25s 1080×1920, harbour, storm-surge, etna-zafferana, long-way-down*, the-three-day-blackout), `output/renders/`, `output/imports/colab-test/` (roblox-reel-final.mp4 7.7M 18s 1080×1920, gh-artifact/reel-11/nepali_tole_reel.mp4).
- **Proven Roblox reel engine** `output/imports/colab-test/roblox-reel/`: three.js RoundedBox avatars, canvas face decals, town sets, grade shader, caption chunks 1–3 words; `timeline.json` 18s/30fps/540 frames; `render.mjs` puppeteer-core → frames + `audio_mix.wav` → MP4. Already rendered locally and via GitHub artifact reel-11. ← THIS is the render path for the new video (copied to tracked `roblox-reel/`).
- `3D-Styles-Pack/` 8 packs incl. roblox-style-story-reels. Episodes: demo, etna-zafferana, inside-you, lamplighter, long-way-down(-3d/-code), momo-umbrella, night-harbour, storm-surge, the-three-day-blackout, umbrella. Only voice wav: `episodes/long-way-down/voice.wav`.
- Tooling: ffmpeg 7.1.6 present; no Blender binary; no CUDA; Ryzen 7 5700U.

## 6. New original video (this build)
- Title/script: "Half Cup. Full Respect." — Tapri vs Dhaba chant war. Hook: "In this town, you are a Tapri or a Dhaba guy." Rule of three (chant battle), secret friendship under the bridge, Aunty drags Sita away, both armies march, heroes hold hands and say a new word, sign changes to TAPRI-DHABA, silence beat, twist ECU ("DHABA DHABA, TAPRI?"), CTA vote for Part 2.
- No copied names/chants/lines from references. Voice: edge-tts en-US-GuyNeural +12%, sped to 48.3s (1449 frames, 30fps, 1080×1920).
- Render: GitHub Actions (`.github/workflows/roblox-reel.yml`, mode preview/full/still), static ffmpeg + Playwright Chromium swiftshader, artifact upload. No paid tools, no YouTube upload.

## 7. Known limits
- Local stills fail: Chromium needs `libatk-1.0.so.0` (missing on this box) — render on GitHub instead.
- Reference transcripts are YouTube auto-captions; exact music/voice identity not confirmed. Ref 2 has no subtitles.
- `python3 scripts/check.py` needs Pillow (not installed locally); CI installs deps.
