# AI Content Creation

_2026-12-13 · WSL project folder (`/home/sahil/ai content creation`)_

Produce 3D vertical videos **without rendering on the laptop**. Author here, render in the cloud.

Two kits live in `kits/`, both driven by a headless browser (WebGL 2 / SwiftShader on CPU):

| Kit | What it makes | Entry point |
|---|---|---|
| `kits/astra-edits` | Royalty-style 3D film and clip remixes, 1080×1920@60 | `node render.mjs`, `node remix.mjs ./clips` |
| `kits/3d-science-shorts` | Narrated 3D explainers (Kokoro voice, captions), 1080×1920@30 | `python scripts/render.py EP frames` → `encode.py` |

## Render in the cloud

**GitHub Actions** (`.github/workflows/`)
- `astra-render.yml` — manual: mode `preview | full | still | remix`; artifact = `output/`.
- `3d-science-short.yml` — renders `episode/` from the turtle example; artifact = `episode/out/short.mp4`.
- `render.yml` — the older pure-numpy neon tunnel renderer.

**Colab** — `notebooks/colab_render.ipynb`, pick the kit and mode, hit run. Free CPU runtime is enough;
the T4 is not used because these renderers are WebGL-on-CPU + ffmpeg.

## Render locally (CPU only, slow but works)

```sh
scripts/render-astra.sh --still 500     # single frame, ~40 s
scripts/render-astra.sh --preview       # 432×768 film
```

`scripts/render-astra.sh` points at the Playwright Chromium and the extra Debian libs unpacked in
`/tmp/chromelibs` (no sudo needed). Rebuild those libs with `apt-get download` + `dpkg-deb -x`
if `/tmp` is cleared.

## Layout

```
ai content creation/
├── kits/astra-edits/        # new 3D film + remix kit
├── kits/3d-science-shorts/  # narrated explainer kit
├── episodes/demo/           # working copy of the turtle example
├── notebooks/               # Colab
├── workflows/               # (kept) YAML drafts; live ones are in .github/workflows
├── scripts/                 # fix_voice.sh, render-astra.sh, neon tunnel
├── scenes/  output/         # sources / renders (output is git-ignored)
└── README.md
```

## Toolchain in WSL

Node 22+/26, npm, ffmpeg 7.1 (libx264), Python 3.13 (+3.11 wanted for the science kit),
git, gh (logged in as `sahilstha0007`). No local GPU — SwiftShader only.

## Hardware

Host: HP Pavilion 15-eh1xxx, Ryzen 7 5700U, ~19.8 GB RAM, Windows 11, WSL2 Debian.
AMD iGPU, no CUDA. Colab T4 / GH Actions CPU are the render targets.
