# AI Video Playbook

_2026-12-13 · one place for every way to make AI videos on this machine and in the cloud_

## 0. What this is

Everything about producing AI videos for this project, gathered in one file: the
flavours available, the tools installed where, commands that work, costs, and the
troubleshooting log. Pick a flavour per video instead of reinventing the setup.

Canonical location: `/home/sahil/ai content creation/AI-VIDEO-PLAYBOOK.md` (WSL).
Repo: <https://github.com/sahilstha0007/ai-content-creation>

## 1. Hardware and where things run

- Host: HP Pavilion 15-eh1xxx, Ryzen 7 5700U, ~19.8 GB RAM, Windows 11 + AtlasOS.
- WSL2: Debian. AMD integrated Radeon - **no CUDA**, so no local GPU AI.
- Tools in WSL: Python 3.13, git, ffmpeg, `gh` (logged in), Colab CLI
  (`/home/sahil/.colab-cli/bin/colab`).
- Renderers: GitHub Actions (CPU, free on public repos), Google Colab (free T4 GPU
  available), or rented GPU (paid).

## 2. Flavour menu

| # | Flavour | Looks like | Tool | Runs on | Speed | Best for |
|---|---|---|---|---|---|---|
| 1 | Story-driven 3D blocks | narrated 3D scenes, captions | `3d-science-shorts` kit | Actions | ~20 min/30 s | science shorts, structured stories |
| 2 | Living stills | picture-book stills with subtle motion | kit `alive.py` (OpenCV) | Actions / Colab | fast | illustrated explainers |
| 3 | Clip edit + captions | your own clips, word captions | kit `edit.py` | Actions | fast | footage-driven shorts |
| 4 | Procedural code render | pure code visuals, no assets | numpy + ffmpeg | anywhere | minutes | intros, loops, abstract |
| 5 | Custom Three.js scene | interactive 3D | browser / headless Chrome | Actions | depends | one-off visuals |
| 6 | Blender headless | full 3D engine, realistic | Blender + Cycles | Colab T4 | ~14 s/frame (complex) | high-fidelity 3D |
| 7 | Manim | math/science animations | Manim | Actions / Colab | fast | diagram explainers |
| 8 | Open AI video models | generated cinematic clips | Wan, LTX, HunyuanVideo, CogVideoX | Colab T4 / rented GPU | minutes per clip | b-roll, wow shots |
| 9 | SaaS generators | prompt-to-video | Higgsfield, Runway, Luma, Kling, Veo | their cloud | fast | quick polished b-roll |
| 10 | Hybrid | AI b-roll + kit captions | 8/9 + kit `edit.py` | mixed | - | best quality/effort mix |

Rule of thumb: **structure + narration** from the kit (flavour 1-3), **hero shots**
from AI generation (flavour 8-10) when a story needs something the blocks cannot show.

## 3. The 3D science shorts kit (deep dive)

Located at `3d-science-shorts/` in the repo. Three routes:

- **A. Procedural 3D** (`subject: blocks` or `turtle`): `story.json` drives the
  Three.js renderer. This is what we have used so far.
- **B. Living stills**: you bring PNG stills, `alive.py` adds local motion
  (steam, waves), `edit.py` adds camera moves and captions.
- **C. Edit only**: supply clips in `clips/sNN.mp4`, get the timed edit.

### Layout

```
3d-science-shorts/
  SKILL.md                  the manual - read this first
  scripts/                  setup, voice, render, encode, alive, edit, check, prompts, stills
  renderer/                 Three.js engine + blocks + vendored modules (self-contained)
  reference/                story_format, procedural, moves, edit, plan, stills, alive,
                            coast, crew, machines, clinic, look
  examples/                 turtle (30 s) and harbour (45 s) stories
```

### Pipeline (procedural route)

```bash
cd 3d-science-shorts
python scripts/setup.py --install          # deps + Kokoro voice + word timer (cached in ~/.cache/portrait-voice)
python scripts/new_story.py ../episode     # copy turtle; or --example harbour
python scripts/voice.py ../episode         # narration + word-level timing
python scripts/render.py ../episode stills # spot-check frames
python scripts/render.py ../episode frames # all frames in headless Chrome
python scripts/encode.py ../episode        # -> ../episode/out/short.mp4 (loudness mastered)
```

Sharded render (added here): `render.py ... frames --shard 2/4 --resume`, and
`--meta-only` to write the frames meta after merging shards.

### Story format cheat sheet (`subject: blocks`)

- Top level: `title`, `blocks[]`, `shots[]`, optional `tail`.
- `blocks[]`: `{id, type, options?, position?, yaw?, scale?}`.
- `shots[]`: contiguous `at`/`end`, unique `id`, `voice` (one line), optional `groups`
  (caption phrase lengths, sum = word count), `scene` (hero block id), `view`,
  `layers[]`, `state`, `move`, `transition`.
- Views and options come from the block catalog below - an invalid view fails at
  page load with "Bad view X for Y".

### Block catalog (30 types, 110 views)

| Type | Views | Useful options |
| --- | --- | --- |
| town | street, rooftops, facade | count, paint, roofs, windows, damage |
| harbour | quay, entrance, basin | count, beacon, wall, water, storm |
| volcano | cone, crater, slope | rockColor, glow, eruption, smoke |
| lavaFlow | edge, track, overhead | shape, heat, advance, steam |
| sea | surface, overhead, horizon | color, storm |
| waves | breakers, swell, overhead | storm, foam, wall |
| boat | broadside, bow, deck | travel, color, water, fisherman |
| fisherman | portrait, rail, full | coat, cap, deck, rail |
| coast | approach, aerial, quay, surge, burial, cooling, entrance, basalt, breakers, sail, return, aftermath | houses, boats |
| firefighters | team, lead, grip | count, coat, helmets, action |
| fireTruck | cab, broadside, panel | paint, beacon, distance |
| hose | coupling, spray, side | height, reach, stand, action |
| ship | broadside, bow, pump, deck | hull, sea, jet, valve, worker, action |
| valve | turn, fitting | wheel, flange, worker, action |
| plane | rear, nose, ramp | paint, ramp, action |
| pumps | line, socket | count, casing, distance, action |
| airfield | apron, hangar, tanker | hangar, tanker, handlers, town |
| crew | haul, nozzle, wall, dredge, unload | count, handlers, pumpCount, town |
| bulldozer | drive, carry, tighten, tow, parked | paint, terrain, guides, load |
| pipeMount | mount, tighten | boltCount, boltIndex, turnRadians |
| wrench | turn, tighten, loosen | coupling, hand, mount settings |
| pipes | compare, flow, empty, single | casing, count, damage, fill, heat |
| coolingCutaway | cooling, section | sweep, nozzle, steam, heat, growth |
| nozzle | spray, grip | brass, sleeve, hand, spray, pressure |
| steam | plume, smoke | count, color, wind, rise, opacity |
| machines | cooling, carry, tighten, tow, compare, flow | combined machine presets |
| clinic | room, table, monitor, lamp, cart | room furnishings |
| vet | exam, hands, shoulder, wire | coat, role, patient |
| turtle | profile, face, walk, fracture, clasp, wheels, tracker | shell/mark/skin colours, damage |
| organCutaway | section, heart, gut, rim | withShell, organ colours |

### Episodes made here

- `episodes/storm-surge/` - "The storm that climbed into the harbour" (my own
  script, 10 shots, storm surge explainer, sources: NOAA/NWS).
- Turtle and harbour examples come from the kit.

## 4. Cloud runners

### GitHub Actions (the default render farm)

- Repo: `sahilstha0007/ai-content-creation` (public -> unlimited minutes).
- Workflows: `3d-science-short.yml` (kit: prepare -> 4 shards -> encode),
  `render.yml` (neon tunnel demo), plus other project workflows in the repo.
- Trigger: `gh workflow run "3D science short" -f example=harbour` or
  `-f story_path=episodes/storm-surge`, or Actions tab -> Run workflow.
- Result: mp4 in the run's Artifacts; `gh run download <id> -n 3d-science-short -D dir`.
- Limits: CPU only, 6 h per job, logs of running steps are not readable.

### Google Colab (free GPU when needed)

- CLI installed in WSL: `/home/sahil/.colab-cli/bin/colab` (official, Linux/macOS only).
- Flow: `colab auth` (once) -> `colab new` (add `--gpu T4` for GPU) ->
  `colab exec -s ID -f script.py --timeout 0` -> `colab download -s ID remote local` ->
  `colab stop -s ID`.
- Use it for: GPU AI models (flavour 8), Blender GPU renders, quick experiments.
- CPU Colab is much slower than the Actions runners for WebGL rendering
  (measured ~80 s per 1080x1920 still).

## 5. AI video models (2026 landscape)

Open source, best current: LTX 2.3 (fastest), Wan 2.1/2.2 (versatile, 8 GB+),
HunyuanVideo 1.5 (8.3B, 14 GB floor, cinematic), CogVideoX (T4-friendly 2B),
Mochi 1 (motion), AnimateDiff (SD-based, 8 GB). A free T4 (~15 GB) can run
CogVideoX-2B end to end; HunyuanVideo-1.5 is at the edge.

Where to run: Colab T4 (free), Kaggle (~30 GPU h/week), HF Spaces (short jobs),
RunPod/Vast.ai (~USD 0.2-0.7/h T4/RTX class).

SaaS: Higgsfield, Runway, Luma, Kling, Veo (prompt-to-video, paid, no setup).

Typical output: 5-10 s silent clips - use them as b-roll inside a kit edit
(flavour 10), not as the whole explainer.

## 6. Other flavours - quick notes

- **Blender headless**: `blender -b scene.blend -E CYCLES -o out/frame_##### -a`.
  GPU on Colab T4 works with OptiX/CUDA; EEVEE needs a display or slow software GL.
- **Manim**: pip install manim; renders with ffmpeg. Great for equations/diagrams.
- **Procedural numpy/ffmpeg**: see `scripts/render_neon_tunnel.py` - raw RGB frames
  piped into ffmpeg; zero dependencies beyond numpy.

## 7. Costs

| Thing | Cost |
|---|---|
| GitHub Actions, public repo | free |
| Colab free tier (CPU + T4 when available) | free |
| Kokoro voice, Three.js, Blender, Manim, open models | free |
| Colab Pro GPU / rented GPU / SaaS video | paid |

## 8. Troubleshooting log (what actually bit us)

| Symptom | Cause | Fix |
|---|---|---|
| WebGL context lost mid-render, restart from frame 1 | long single Chrome session | shard into 4 jobs + `--resume` retry |
| `TimeoutError` on one frame | 60 s per-frame timeout too tight on SwiftShader | raised to 180 s |
| Chrome refuses to start in Colab | runs as root | add `--no-sandbox --disable-dev-shm-usage` |
| `Bad view wall for port` | used an option name as a view | only documented views; fails at page load |
| Encode: `AAC level check failed ... -15.x LUFS` | true-peak ceiling capped the gain | compress+limit before loudnorm, TP target -1.3 |
| `ffmpeg: No such file or directory` on runner | not preinstalled | `apt-get install ffmpeg` step |
| SwiftShader vs llvmpipe | benchmarked on Colab | no meaningful win (~81 vs ~86 s); Actions CPU is faster |

## 9. Links

- Repo: <https://github.com/sahilstha0007/ai-content-creation>
- First successful run: <https://github.com/sahilstha0007/ai-content-creation/actions/runs/49089169243>
- Kit manual: `3d-science-shorts/SKILL.md` + `reference/`
- NOAA storm surge sources: see `episodes/storm-surge/sources.md`
