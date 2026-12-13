#!/usr/bin/env python3
"""Build the INSIDE YOU voice track with Kokoro, using the line map in episodes-lines.json.

Each line is synthesized separately, normalised quieter than the one before where
needed, and placed at its scene start so the VO lands on the visuals.

Output: audio.wav (48 kHz stereo, exactly 90 s, -14 LUFS, -1.5 dBTP)
"""
import json, subprocess, sys
from pathlib import Path

import numpy as np
import soundfile as sf
import imageio_ffmpeg
from kokoro_onnx import Kokoro

HERE = Path(__file__).resolve().parent
SR = 48000
DURATION = 90.0
TOTAL = int(SR * DURATION)
LUFS, TP = -14.0, -1.5

MODEL = Path.home() / ".cache" / "portrait-voice"
tmp = HERE / "build"
tmp.mkdir(exist_ok=True)


def ffmpeg(*args):
    cmd = [imageio_ffmpeg.get_ffmpeg_exe(), "-hide_banner", "-nostdin", "-loglevel", "error", "-y", *args]
    r = subprocess.run(cmd, stderr=subprocess.PIPE, text=True)
    if r.returncode:
        raise SystemExit("ffmpeg failed\n" + r.stderr[-2000:])
    return r.stderr


def resample(path, out):
    ffmpeg("-i", str(path), "-ar", str(SR), "-ac", "2", str(out))
    return np.asarray(sf.read(str(out), always_2d=True)[0], dtype=np.float32)


def main():
    lines = json.loads((HERE / "episodes-lines.json").read_text())
    kokoro = Kokoro(str(MODEL / "kokoro-v1.0.onnx"), str(MODEL / "voices-v1.0.bin"))

    track = np.zeros((TOTAL, 2), dtype=np.float32)
    print(f"{len(lines)} lines, {DURATION:.0f}s track")

    for i, line in enumerate(lines):
        wav = tmp / f"line{i:02d}.wav"
        text = line["text"].replace("I am", "I'm")
        samples, rate = kokoro.create(text, voice=line.get("voice", "am_puck"),
                                      speed=line.get("speed", 1.0), lang="en-us")
        sf.write(str(wav), samples, rate)
        pcm = resample(wav, tmp / f"line{i:02d}-48k.wav")
        start = int(line["at"] * SR)
        end = min(TOTAL, start + len(pcm))
        span = end - start
        if span <= 0:
            print(f"  line {i}: starts past end of track, skipped"); continue
        track[start:end] += pcm[:span] * 0.92
        print(f"  line {i}: {span / SR:5.2f}s at {line['at']:5.1f}s  \"{text[:42]}...\"")

    raw = tmp / "mix-raw.wav"
    sf.write(str(raw), track, SR, subtype="PCM_16")

    # master: compressor + loudnorm, then trim/pad to exactly 90 s
    out = HERE / "audio.wav"
    ffmpeg("-i", str(raw),
           "-af", "acompressor=threshold=-20dB:ratio=4:attack=5:release=100:knee=6,"
                  "alimiter=limit=0.80:attack=5:release=60,"
                  f"loudnorm=I={LUFS}:TP={TP}:LRA=9,"
                  f"aresample={SR},apad=whole_len={TOTAL * 2},atrim=end_sample={TOTAL * 2}",
           "-ac", "2", "-c:a", "pcm_s16le", str(out))

    # verify
    m = subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(), "-hide_banner", "-i", str(out),
                        "-af", "loudnorm=I=-14:TP=-1.5:LRA=9:print_format=json",
                        "-f", "null", "-"], capture_output=True, text=True).stderr
    d = json.loads(m[m.rindex("{"):m.rindex("}") + 1])
    print(f"audio.wav: {out.stat().st_size / 1e6:.1f} MB, "
          f"{float(d['input_i']):.2f} LUFS, {float(d['input_tp']):.2f} dBTP")
    print("done", out)


if __name__ == "__main__":
    main()
