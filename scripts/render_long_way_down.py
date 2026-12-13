#!/usr/bin/env python3
"""Render 'The Long Way Down' as a stylized vertical reel (procedural 2D).

Reads episodes/long-way-down/{timeline.json, voice.wav}, draws Bo the Bolus
travelling through the digestive tract scene by scene, burns captions and
muxes the narration. Pure numpy + ffmpeg, CPU only.

Usage: python scripts/render_long_way_down.py [episode_dir] [out.mp4]
"""
import json
import subprocess
import sys
from pathlib import Path

import numpy as np

W, H, FPS = 720, 1280, 24
ROOT = Path(__file__).resolve().parents[1]

XX, YY = np.mgrid[0:H, 0:W].astype(np.float32)

PALETTES = {
    "mouth": ([0.16, 0.05, 0.09], [0.05, 0.02, 0.04], [1.0, 0.35, 0.45]),
    "esophagus": ([0.10, 0.05, 0.19], [0.03, 0.02, 0.07], [0.65, 0.45, 1.0]),
    "stomach": ([0.19, 0.06, 0.04], [0.06, 0.02, 0.02], [1.0, 0.45, 0.15]),
    "intestine": ([0.17, 0.05, 0.12], [0.05, 0.02, 0.05], [1.0, 0.42, 0.66]),
    "liver": ([0.05, 0.13, 0.09], [0.02, 0.05, 0.04], [0.4, 0.9, 0.5]),
    "colon": ([0.15, 0.11, 0.06], [0.05, 0.04, 0.02], [0.85, 0.68, 0.3]),
    "outro": ([0.05, 0.06, 0.08], [0.02, 0.02, 0.03], [1.0, 0.75, 0.35]),
}
SCENES = ["mouth", "esophagus", "stomach", "stomach", "intestine", "liver", "colon", "outro"]


# ------------------------------------------------------------------ shapes
def circle(cx, cy, r, soft=1.5):
    d = np.sqrt((XX - cx) ** 2 + (YY - cy) ** 2)
    return np.clip((r - d) / soft + 0.5, 0, 1)


def capsule(x1, y1, x2, y2, r, soft=1.5):
    px, py = XX - x1, YY - y1
    dx, dy = x2 - x1, y2 - y1
    t = np.clip((px * dx + py * dy) / (dx * dx + dy * dy + 1e-6), 0, 1)
    d = np.sqrt((px - t * dx) ** 2 + (py - t * dy) ** 2)
    return np.clip((r - d) / soft + 0.5, 0, 1)


def rrect(cx, cy, w, h, r, soft=1.5):
    qx = np.abs(XX - cx) - (w / 2 - r)
    qy = np.abs(YY - cy) - (h / 2 - r)
    ax, ay = np.maximum(qx, 0), np.maximum(qy, 0)
    d = np.sqrt(ax * ax + ay * ay) + np.minimum(np.maximum(qx, qy), 0) - r
    return np.clip(-d / soft + 0.5, 0, 1)


def over(img, mask, color, alpha=1.0):
    m = (mask * alpha)[..., None]
    img *= 1 - m
    img += m * np.array(color, np.float32)
    return img


def add(img, mask, color, alpha=1.0):
    img += (mask * alpha)[..., None] * np.array(color, np.float32)
    return img


# ------------------------------------------------------------------ scene
def background(scene):
    c1, c2, glow_c = PALETTES[scene]
    g = np.linspace(0, 1, H, dtype=np.float32)[:, None, None]
    img = np.array(c1, np.float32) * (1 - g) + np.array(c2, np.float32) * g
    img = np.broadcast_to(img, (H, W, 3)).copy()
    d = np.sqrt((XX - W / 2) ** 2 + (YY - H * 0.45) ** 2)
    glow = np.clip(1 - d / (H * 0.75), 0, 1)[..., None] ** 2
    return img + glow * np.array(glow_c, np.float32) * 0.10


def draw_bo(img, x, y, r, t, squash=1.0, lean=0.0):
    y = y + 4 * np.sin(t * 3.1)
    rx, ry = r * (1 + (1 - squash) * 0.5), r * squash
    body = circle(x, y, max(rx, ry))
    shade = circle(x, y + r * 0.22, r * 0.92)
    over(img, body, [0.96, 0.60, 0.20])
    over(img, shade, [0.75, 0.38, 0.10], 0.5)
    blink = 1.0 if (t % 3.4) > 0.12 else 0.15
    for dx in (-0.34, 0.34):
        ex, ey = x + dx * r + lean * r * 0.2, y - 0.22 * r
        over(img, circle(ex, ey, r * 0.20), [1, 1, 1])
        over(img, circle(ex + lean * r * 0.08, ey + r * 0.02, r * 0.095 * blink), [0.08, 0.06, 0.05])
    over(img, capsule(x - 0.16 * r, y + 0.28 * r, x + 0.16 * r, y + 0.24 * r, r * 0.045), [0.2, 0.08, 0.04])
    pack = rrect(x + r * 0.85, y + r * 0.05, r * 0.55, r * 0.62, r * 0.14)
    strap = capsule(x + r * 0.45, y - r * 0.35, x + r * 0.85, y - r * 0.1, r * 0.06)
    over(img, pack, [0.42, 0.27, 0.14])
    over(img, strap, [0.30, 0.18, 0.09])
    over(img, rrect(x + r * 0.85, y - r * 0.05, r * 0.3, r * 0.16, r * 0.05), [0.55, 0.38, 0.2])


def scene_mouth(img, u, t):
    for i, x in enumerate(np.linspace(60, W - 60, 7)):
        drop = 18 * np.sin(t * 2 + i)
        over(img, rrect(x, 140 + drop, 82, 150, 26), [0.93, 0.88, 0.82])
        over(img, rrect(x, H - 150 - drop, 82, 130, 26), [0.93, 0.88, 0.82])
    for i in range(6):
        px = (i * 137 + t * 60) % (W + 80) - 40
        py = 380 + ((t * 140 + i * 90) % 700)
        over(img, circle(px, py, 9), [0.5, 0.75, 1.0], 0.5)
    draw_bo(img, W / 2, H * 0.52, 95, t, squash=0.82 + 0.18 * np.abs(np.sin(t * 2.4)))


def scene_esophagus(img, u, t):
    for side in (-1, 1):
        pts = [(W / 2 + side * (250 + 26 * np.sin(y / 90 + t * 2)), y) for y in range(0, H, 90)]
        for (x1, y1), (x2, y2) in zip(pts, pts[1:]):
            over(img, capsule(x1, y1, x2, y2, 26), [0.55, 0.35, 0.75], 0.75)
    for k in range(6):
        y = ((t * 170 + k * 210) % H)
        ring = np.abs(np.sqrt((XX - W / 2) ** 2) - 240) < 14
        band = ring & (np.abs(YY - y) < 16)
        over(img, band.astype(np.float32), [0.75, 0.55, 1.0], 0.35)
    slide = H * 0.25 + (H * 0.45) * (0.5 - 0.5 * np.cos(u * np.pi * 2))
    draw_bo(img, W / 2 + 30 * np.sin(t * 2), slide, 85, t, squash=0.9)


def scene_stomach(img, u, t):
    for k in range(4):
        base = 420 + k * 170
        amp = 34 * (1 + k * 0.2)
        for x in range(0, W, 60):
            y1 = base + amp * np.sin(x / 110 + t * 2.2 + k)
            y2 = base + amp * np.sin((x + 60) / 110 + t * 2.2 + k)
            over(img, capsule(x, y1, x + 60, y2, 16), [1.0, 0.42, 0.12], 0.35 - k * 0.05)
    for i in range(9):
        bx = (i * 83 + 30 * np.sin(t * 1.7 + i)) % W
        by = H - ((t * 120 + i * 120) % H)
        over(img, circle(bx, by, 8 + (i % 3) * 4), [1.0, 0.6, 0.2], 0.4)
    mx, my = W * 0.76, H * 0.32
    drop = circle(mx, my, 62)
    over(img, drop, [0.85, 0.25, 0.15])
    over(img, circle(mx - 14, my - 12, 8), [1, 1, 1])
    over(img, circle(mx + 16, my - 12, 8), [1, 1, 1])
    over(img, capsule(mx - 30, my + 22, mx, my + 10, 7), [0.25, 0.08, 0.05])
    over(img, capsule(mx, my + 10, mx + 30, my + 22, 7), [0.25, 0.08, 0.05])
    draw_bo(img, W / 2 - 20, H * 0.6, 90, t, squash=0.92 + 0.08 * np.sin(t * 5), lean=np.sin(t * 3))


def scene_intestine(img, u, t):
    for i in range(14):
        x = 40 + i * (W - 80) / 13
        wave = 40 * np.sin(t * 2.2 + i * 0.7)
        top = 260 + (i % 3) * 40
        for seg in range(5):
            y1 = top + seg * 130
            over(img, capsule(x + 10 * np.sin(seg + t * 1.5), y1, x + wave * 0.3, y1 + 130, 13), [0.95, 0.55, 0.7], 0.55)
    for i in range(8):
        nx = (i * 97 + t * 40) % W
        ny = 380 + ((i * 151 + t * 90) % 620)
        over(img, circle(nx, ny, 6), [1.0, 0.85, 0.4], 0.8)
    draw_bo(img, W * 0.35 + 60 * np.sin(u * np.pi), H * 0.5, 80, t, squash=0.95)


def scene_liver(img, u, t):
    for k in range(3):
        x, y = W * (0.3 + 0.2 * k), H * 0.3 + 30 * k
        over(img, rrect(x, y, 220 - k * 30, 130 - k * 20, 50), [0.35, 0.6, 0.35], 0.75)
    for i in range(10):
        dx = W * 0.62 + 60 * np.sin(t + i)
        dy = (t * 180 + i * 130) % H
        over(img, circle(dx, dy, 11), [0.45, 0.95, 0.45], 0.75)
        over(img, circle(dx - 3, dy - 3, 4), [0.75, 1.0, 0.75], 0.9)
    glx, gly = W * 0.64, H * 0.42
    over(img, circle(glx, gly, 55), [0.35, 0.75, 0.35])
    over(img, rrect(glx - 22, gly - 6, 34, 16, 6), [0.05, 0.08, 0.05])
    over(img, rrect(glx + 22, gly - 6, 34, 16, 6), [0.05, 0.08, 0.05])
    over(img, capsule(glx - 38, gly - 6, glx - 6, gly - 6, 2), [0.05, 0.08, 0.05])
    draw_bo(img, W * 0.32, H * 0.58, 75, t, squash=1.0)


def scene_colon(img, u, t):
    for i in range(9):
        bx = 60 + i * (W - 120) / 8
        by = H * (0.3 + 0.45 * ((i * 37) % 100) / 100) + 20 * np.sin(t + i)
        ang = t * 1.5 + i
        dx, dy = 18 * np.cos(ang), 18 * np.sin(ang)
        over(img, capsule(bx, by, bx + dx, by + dy, 9), [0.85, 0.7, 0.45], 0.8)
        over(img, capsule(bx + dx * 0.3, by + dy * 0.3, bx + dx * 0.7, by + dy * 0.7, 4), [0.5, 0.4, 0.25], 0.7)
    for i in range(12):
        wx = (i * 71 + t * 50) % W
        wy = H - ((t * 160 + i * 90) % H)
        over(img, circle(wx, wy, 7), [0.6, 0.8, 1.0], 0.6)
    draw_bo(img, W * 0.4 + 40 * np.sin(u * np.pi), H * 0.62, 78, t, squash=0.92)


def scene_outro(img, u, t):
    path = [(W * (0.5 + 0.28 * np.sin(k * 0.9)), 120 + k * (H - 260) / 16) for k in range(17)]
    for (x1, y1), (x2, y2) in zip(path, path[1:]):
        over(img, capsule(x1, y1, x2, y2, 7), [1.0, 0.7, 0.3], 0.35)
    draw_bo(img, W / 2, H * 0.5, 110, t, squash=1.0)


SCENE_FN = {"mouth": scene_mouth, "esophagus": scene_esophagus, "stomach": scene_stomach,
            "intestine": scene_intestine, "liver": scene_liver, "colon": scene_colon,
            "outro": scene_outro}


# ------------------------------------------------------------------ captions
COLORS = {"Bo": "#F9A52D", "Mr. Acid": "#E4572E", "Villy": "#F27FB1",
          "Bile": "#7AC74F", "Gus": "#C9A227"}


def ass_color(hex_rgb):
    h = hex_rgb.lstrip("#")
    return "&H00" + (h[4:6] + h[2:4] + h[0:2]).upper()


def ass_time(t):
    m = int(t // 60)
    return f"0:{m:02d}:{t % 60:05.2f}"


def write_ass(path, timeline, title, total):
    head = [
        "[Script Info]", "ScriptType: v4.00+", "PlayResX: 1080", "PlayResY: 1920", "WrapStyle: 0", "",
        "[V4+ Styles]",
        "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
        "Style: Default,DejaVu Sans,52,&H00FFFFFF,&H000000FF,&H00101010,&H96000000,1,0,0,0,100,100,0,0,1,3,1,2,70,70,300,1",
        "Style: Title,DejaVu Sans,86,&H00FFFFFF,&H000000FF,&H00101010,&H96000000,1,0,0,0,100,100,2,0,1,4,2,5,70,70,80,1",
        "", "[Events]",
        "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
        f"Dialogue: 0,{ass_time(0)},{ass_time(min(3.2, total))},Title,,0,0,0,,{title.upper()}",
    ]
    for row in timeline:
        c = ass_color(COLORS.get(row["speaker"], "#FFFFFF"))
        text = "{\\c" + c + "}" + row["speaker"] + "{\\c&H00FFFFFF&}: " + row["text"]
        head.append(f"Dialogue: 0,{ass_time(row['start'])},{ass_time(row['end'])},Default,,0,0,0,,{text}")
    path.write_text("\n".join(head) + "\n", encoding="utf-8")


# ------------------------------------------------------------------ main
def main():
    ep = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "episodes/long-way-down"
    out = Path(sys.argv[2]) if len(sys.argv) > 2 else Path("out/reel.mp4")
    out.parent.mkdir(parents=True, exist_ok=True)

    timeline = json.loads((ep / "timeline.json").read_text(encoding="utf-8"))
    total = timeline[-1]["end"] + 1.2
    n_frames = int(total * FPS)

    ass = out.parent / "reel.ass"
    write_ass(ass, timeline, "The Long Way Down", total)

    silent = out.parent / "reel_silent.mp4"
    cmd = ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24",
           "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
           "-c:v", "libx264", "-preset", "medium", "-crf", "19", "-pix_fmt", "yuv420p", str(silent)]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)

    starts = [row["start"] for row in timeline]
    for f in range(n_frames):
        t = f / FPS
        idx = max(0, min(len(timeline) - 1, int(np.searchsorted(starts, t, side="right") - 1)))
        scene = SCENES[idx]
        u = (t - starts[idx]) / max(1e-3, timeline[idx]["end"] - starts[idx])
        u = min(u, 1.0)
        img = background(scene)
        SCENE_FN[scene](img, u, t)
        # scene fade-in
        local = t - starts[idx]
        if idx and local < 0.35:
            img *= local / 0.35
        # vignette
        d = np.sqrt(((XX - W / 2) / (W / 2)) ** 2 + ((YY - H / 2) / (H / 2)) ** 2)
        img *= np.clip(1.08 - 0.32 * d * d, 0, 1)[..., None]
        frame = (np.clip(img, 0, 1) ** (1 / 1.6) * 255).astype(np.uint8)
        proc.stdin.write(frame.tobytes())
        if (f + 1) % 120 == 0:
            print(f"frame {f + 1}/{n_frames}", flush=True)
    proc.stdin.close()
    proc.wait()
    if proc.returncode:
        sys.exit("frame encode failed")

    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(silent),
                    "-i", str(ep / "voice.wav"),
                    "-vf", f"subtitles={ass},scale=1080:1920:flags=lanczos",
                    "-c:v", "libx264", "-preset", "medium", "-crf", "19", "-pix_fmt", "yuv420p",
                    "-c:a", "aac", "-b:a", "160k", "-shortest", str(out)], check=True)
    print("REEL_DONE", out, f"{total:.1f}s", flush=True)


if __name__ == "__main__":
    main()
