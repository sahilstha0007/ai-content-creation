#!/usr/bin/env python3
"""Edit the Long Way Down reel from Flow keyframes + voice track.

Reads episodes/long-way-down/{stills/s01..s08, timeline.json, voice.wav},
adds slow camera moves, burns captions, muxes the narration.
Pure ffmpeg + stdlib, CPU only.

Usage: python scripts/edit_long_way_down.py [episode_dir] [out.mp4]
"""
import json
import subprocess
import sys
import tempfile
from pathlib import Path

FPS = 24
W, H = 1080, 1920
OFFSET = 3.0          # cold-open intro before the narration starts
TAIL = 1.2
ROOT = Path(__file__).resolve().parents[1]

# narration line id -> still (the stomach image serves both stomach lines)
LINE_IMAGE = {
    "bo1": "s02", "bo2": "s03", "acid": "s04", "bo3": "s04",
    "villy": "s05", "bile": "s06", "gus": "s07", "bo4": "s08",
}
COLORS = {"Bo": "#F9A52D", "Mr. Acid": "#E4572E", "Villy": "#F27FB1",
          "Bile": "#7AC74F", "Gus": "#C9A227"}


def ass_color(hex_rgb):
    h = hex_rgb.lstrip("#")
    return "&H00" + (h[4:6] + h[2:4] + h[0:2]).upper()


def ass_time(t):
    m = int(t // 60)
    return f"0:{m:02d}:{t % 60:05.2f}"


def write_ass(path, timeline, title, offset):
    head = [
        "[Script Info]", "ScriptType: v4.00+", f"PlayResX: {W}", f"PlayResY: {H}",
        "WrapStyle: 0", "",
        "[V4+ Styles]",
        "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
        "Style: Default,DejaVu Sans,50,&H00FFFFFF,&H000000FF,&H00101010,&H96000000,1,0,0,0,100,100,0,0,1,3,1,2,70,70,290,1",
        "Style: Title,DejaVu Sans,92,&H00FFFFFF,&H000000FF,&H00101010,&H96000000,1,0,0,0,100,100,2,0,1,4,3,5,70,70,90,1",
        "", "[Events]",
        "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
        f"Dialogue: 0,{ass_time(0)},{ass_time(min(offset - 0.2, offset))},Title,,0,0,0,,{title.upper()}",
    ]
    for row in timeline:
        c = ass_color(COLORS.get(row["speaker"], "#FFFFFF"))
        text = "{\\c" + c + "}" + row["speaker"] + "{\\c&H00FFFFFF&}: " + row["text"]
        head.append(f"Dialogue: 0,{ass_time(row['start'] + offset)},{ass_time(row['end'] + offset)},Default,,0,0,0,,{text}")
    path.write_text("\n".join(head) + "\n", encoding="utf-8")


def ffmpeg(*args):
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", *args], check=True)


def clip(image, duration, index, out):
    frames = max(2, round(duration * FPS))
    if index % 2:
        z = f"1.11-0.10*on/{frames}"
    else:
        z = f"1.001+0.10*on/{frames}"
    drift = 120 if index % 2 else -120
    x = f"(iw-iw/zoom)/2+{drift}*(on/{frames}-0.5)"
    y = f"(ih-ih/zoom)/2+{drift // 3}*(on/{frames}-0.5)"
    ffmpeg("-i", str(image),
           "-vf", f"scale=2160:3840,zoompan=z='{z}':x='{x}':y='{y}':d={frames}:s={W}x{H}:fps={FPS},format=yuv420p",
           "-frames:v", str(frames),
           "-c:v", "libx264", "-preset", "medium", "-crf", "18", str(out))


def main():
    ep = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "episodes/long-way-down"
    out = Path(sys.argv[2]) if len(sys.argv) > 2 else Path("out/long-way-down.mp4")
    out.parent.mkdir(parents=True, exist_ok=True)
    timeline = json.loads((ep / "timeline.json").read_text(encoding="utf-8"))
    stills = ep / "stills"

    total = OFFSET + timeline[-1]["end"] + TAIL
    scenes = [("s01", 0.0, OFFSET)]
    for i, row in enumerate(timeline):
        start = OFFSET + row["start"]
        end = OFFSET + (timeline[i + 1]["start"] if i + 1 < len(timeline) else row["end"] + TAIL)
        scenes.append((LINE_IMAGE[row["id"]], start, end))

    with tempfile.TemporaryDirectory() as tmp:
        tmp = Path(tmp)
        parts = []
        for i, (name, start, end) in enumerate(scenes):
            path = tmp / f"c{i:02d}.mp4"
            clip(stills / f"{name}.jpg", end - start, i, path)
            parts.append(path)
        listing = tmp / "list.txt"
        listing.write_text("".join(f"file '{p}'\n" for p in parts), encoding="utf-8")
        concat = tmp / "visual.mp4"
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0",
                        "-i", str(listing), "-c", "copy", str(concat)], check=True)

        ass = out.parent / "long-way-down.ass"
        write_ass(ass, timeline, "The Long Way Down", OFFSET)

        ffmpeg("-i", str(concat), "-i", str(ep / "voice.wav"),
               "-vf", f"subtitles={ass}",
               "-af", f"adelay={int(OFFSET * 1000)}|{int(OFFSET * 1000)},aresample=48000",
               "-c:v", "libx264", "-preset", "medium", "-crf", "19", "-pix_fmt", "yuv420p",
               "-c:a", "aac", "-b:a", "160k", "-shortest",
               "-t", f"{total:.3f}", str(out))
    print("EDIT_DONE", out, f"{total:.1f}s", flush=True)


if __name__ == "__main__":
    main()
