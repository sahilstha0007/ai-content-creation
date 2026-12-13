#!/usr/bin/env python3
"""Synthesize per-character narration with Kokoro and build a captioned animatic.

Usage: python scripts/voice_over_video.py [lines.json] [outdir]
"""
import json
import subprocess
import sys
import urllib.request
from pathlib import Path

import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro

ROOT = Path(__file__).resolve().parents[1]
CACHE = Path.home() / '.cache' / 'portrait-voice'
BASE = 'https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/'
FILES = ['kokoro-v1.0.onnx', 'voices-v1.0.bin']
SR = 24000
W, H, FPS = 1920, 1080, 24

# speaker -> rgb hex (converted to ASS &HBBGGRR below)
COLORS = {
    'Bo': '#F9A52D',
    'Mr. Acid': '#E4572E',
    'Villy': '#F27FB1',
    'Bile': '#7AC74F',
    'Gus': '#C9A227',
}


def ass_color(hex_rgb):
    h = hex_rgb.lstrip('#')
    r, g, b = h[0:2], h[2:4], h[4:6]
    return '&H00' + (b + g + r).upper()


def ensure_models():
    CACHE.mkdir(parents=True, exist_ok=True)
    for name in FILES:
        path = CACHE / name
        if not path.is_file() or path.stat().st_size < 1_000_000:
            print('downloading', name, flush=True)
            urllib.request.urlretrieve(BASE + name, path)


def resample(x, rate):
    if rate == SR:
        return x
    n = round(len(x) * SR / rate)
    return np.interp(np.linspace(0, len(x) - 1, n), np.arange(len(x)), x).astype(np.float32)


def ass_time(t):
    h = int(t // 3600)
    m = int(t % 3600 // 60)
    s = t % 60
    return f'{h}:{m:02d}:{s:05.2f}'


def write_ass(path, title, timeline, total):
    lines = [
        '[Script Info]',
        'ScriptType: v4.00+',
        f'PlayResX: {W}',
        f'PlayResY: {H}',
        'WrapStyle: 0',
        '',
        '[V4+ Styles]',
        'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
        'Style: Default,DejaVu Sans,58,&H00FFFFFF,&H000000FF,&H00101010,&H96000000,0,0,0,0,100,100,0,0,1,3,1,2,90,90,100,1',
        'Style: Title,DejaVu Sans,96,&H00FFFFFF,&H000000FF,&H00101010,&H96000000,1,0,0,0,100,100,2,0,1,4,2,5,90,90,60,1',
        '',
        '[Events]',
        'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
        f'Dialogue: 0,{ass_time(0)},{ass_time(min(4.0, total))},Title,,0,0,0,,{title.upper()}',
    ]
    for row in timeline:
        color = ass_color(COLORS.get(row['speaker'], '#FFFFFF'))
        text = '{\\c' + color + '\\b1}' + row['speaker'] + '{\\b0\\c&H00FFFFFF&}: ' + row['text']
        lines.append(f"Dialogue: 0,{ass_time(row['start'])},{ass_time(row['end'])},Default,,0,0,0,,{text}")
    path.write_text('\n'.join(lines) + '\n', encoding='utf-8')


def main():
    lines_path = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / 'episodes/long-way-down/lines.json'
    out = Path(sys.argv[2]) if len(sys.argv) > 2 else Path('out')
    out.mkdir(parents=True, exist_ok=True)
    data = json.loads(lines_path.read_text(encoding='utf-8'))

    ensure_models()
    k = Kokoro(str(CACHE / FILES[0]), str(CACHE / FILES[1]))
    try:
        print('voices:', sorted(k.get_voices())[:12], '...', flush=True)
    except Exception as e:
        print('voice list unavailable:', e, flush=True)

    cursor = 0.0
    chunks = [np.zeros(int(SR * 0.5), dtype=np.float32)]
    cursor += 0.5
    timeline = []
    for line in data['lines']:
        cursor += line.get('pause_before', 0.35)
        try:
            samples, rate = k.create(line['text'], voice=line['voice'], speed=line.get('speed', 1.0))
        except Exception as e:
            print('voice fallback for', line['voice'], ':', e, flush=True)
            samples, rate = k.create(line['text'], voice='af_heart', speed=1.0)
        samples = resample(np.asarray(samples, dtype=np.float32), rate)
        start = cursor
        cursor += len(samples) / SR
        timeline.append({'id': line['id'], 'speaker': line['speaker'],
                         'start': round(start, 3), 'end': round(cursor, 3),
                         'text': line['text']})
        chunks.append(samples)
        print(f"{line['id']}: {start:.2f}-{cursor:.2f}s", flush=True)

    total = cursor + 1.2
    silence = np.zeros(int(SR * 1.2), dtype=np.float32)
    wav = out / 'voice.wav'
    sf.write(wav, np.concatenate(chunks + [silence]), SR)
    (out / 'timeline.json').write_text(json.dumps(timeline, indent=2), encoding='utf-8')

    ass = out / 'captions.ass'
    write_ass(ass, data.get('title', 'Untitled'), timeline, total)

    video = out / 'animatic.mp4'
    subprocess.run([
        'ffmpeg', '-y', '-loglevel', 'error',
        '-f', 'lavfi', '-i', f'color=c=0x0B0D12:s={W}x{H}:r={FPS}:d={total:.3f}',
        '-i', str(wav),
        '-vf', f'subtitles={ass}',
        '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p',
        '-c:a', 'aac', '-b:a', '160k', '-shortest', str(video),
    ], check=True)
    print(f'ANIMATIC_DONE {video} ({total:.1f} s)', flush=True)


if __name__ == '__main__':
    main()
