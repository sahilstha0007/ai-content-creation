# AI Content Creation

_2026-12-13 · WSL project folder (`/home/sahil/ai content creation`)_

3D video made with code - authored here, rendered in the cloud (Colab / GitHub Actions).

## Hardware reality check

- Host: HP Pavilion 15-eh1xxx, Ryzen 7 5700U (8c/16t), ~19.8 GB RAM, Windows 11.
- WSL2: Debian, AMD integrated Radeon GPU (no CUDA; D3D12 passthrough only).
- **Conclusion:** local rendering is CPU-only. Author locally, render in the cloud.

## What's here

### 1. 3D science shorts kit (`3d-science-shorts/`)

The main pipeline, imported from `output/imports/3d-science-shorts.zip`.
It turns a `story.json` into a vertical science explainer:

1. **Kokoro** records the narration locally (no API key).
2. **faster-whisper** (tiny.en) times the words.
3. The **Three.js renderer** (`renderer/`) draws every frame in headless Chrome
   (WebGL via SwiftShader when there is no GPU).
4. **ffmpeg** encodes and loudness-normalises the final mp4.

Docs: `3d-science-shorts/SKILL.md`, `reference/` (story format, procedural 3D workflow,
camera moves, editing). Examples: `examples/turtle` (30 s, 10 shots) and `examples/harbour`.

The working episode lives in `episode/` at the repo root - the scripts refuse to
write inside the kit folder. `new_story.py` creates it from an example.

Pipeline commands (from `3d-science-shorts/`):

```bash
python scripts/setup.py --install        # deps + Kokoro voice + word timer
python scripts/new_story.py ../episode    # copy the turtle example
python scripts/voice.py ../episode        # narration + word times
python scripts/render.py ../episode stills
python scripts/render.py ../episode frames   # headless Chrome
python scripts/encode.py ../episode       # -> ../episode/out/short.mp4
```

Cloud runners:

- **GitHub Actions**: `.github/workflows/3d-science-short.yml`
  (manual dispatch, uploads `short.mp4` + story/script/sources as artifact).
- **Colab**: `notebooks/3d_science_shorts_colab.ipynb`.

Notes:

- Chrome or Edge is required for the renderer. In Colab (root user) `render.py`
  passes `--no-sandbox` automatically.
- Python 3.10+ (3.11 preferred by the kit).

### 2. Neon tunnel demo (`scripts/render_neon_tunnel.py`)

A small self-contained renderer: numpy perspective projection of a particle
tunnel piped straight into ffmpeg. Three.js look-alike preview in
`scenes/neon-tunnel.html`. Runs in Colab via `notebooks/render_neon_tunnel.ipynb`
or in Actions via `.github/workflows/render.yml`.

## Push to GitHub

```bash
cd "/home/sahil/ai content creation"
git init -b main
git add .
git commit -m "3d video pipelines"
# create the repo (web UI or: gh repo create ai-content-creation --public --source .),
# then:
git remote add origin git@github.com:sahilstha0007/ai-content-creation.git
git push -u origin main
```

Replace `sahilstha0007` in the notebook clone cells afterwards.

## Cloud options (short version)

| Option | Role |
|---|---|
| GitHub Actions (CPU) | full pipeline runs, artifacts - free for public repos |
| Google Colab | the same pipeline interactively, free T4 if a future step needs CUDA |
| RunPod / Vast.ai | rented GPUs for heavier models |

## Notes

- Debian's pip is PEP 668 "externally managed" - always use a venv.
- Tools present in WSL: Python 3.13, git, ffmpeg. No node/npm, no Blender.
- Files here may be synced by OneDrive on the Windows side - keep big renders in
  `output/` (git-ignored) or native WSL.
