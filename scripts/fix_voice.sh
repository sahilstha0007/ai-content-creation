#!/usr/bin/env bash
# fix_voice.sh - voice chain from the Atlas vault note "Mic Setup"
# Optimized 2026-12-13 from deep research: denoise -> de-ess -> tone EQ -> comp -> loudness -> denoise -> limiter
#
# usage: fix_voice.sh input.wav reel|content|acoustic [outdir]
# writes: <name>_<mode>.wav, .flac, .mp3 (320k)
set -euo pipefail

input=${1:?usage: fix_voice.sh input.wav reel|content|acoustic [outdir]}
mode=${2:?mode required: reel|content|acoustic}
outdir=${3:-$(dirname "$input")}
base=$(basename "$input")
base=${base%.*}

# Nepal mains hum: 50 Hz grid, Q=16
notches="bandreject=f=50:width_type=q:w=16,bandreject=f=100:width_type=q:w=16,bandreject=f=150:width_type=q:w=16"

case "$mode" in
  reel)      # short-form vertical video (Reels/TikTok/Shorts): voice-forward, -14 LUFS, -1 dBTP
    filter="highpass=f=90,${notches},afftdn=nr=36:nf=-50,deesser=i=0.4:m=0.6,equalizer=f=300:t=q:w=1:g=-2,equalizer=f=3500:t=q:w=0.8:g=2,acompressor=threshold=-18dB:ratio=2.5:attack=8:release=150,loudnorm=I=-14:TP=-1:LRA=11,afftdn=nr=28,alimiter=limit=0.891:level=disabled"
    ;;
  content)   # talking / video: strong denoise, 3:1 comp, -16 LUFS (podcast/YouTube long-form)
    filter="highpass=f=95,${notches},afftdn=nr=36:nf=-48,deesser=i=0.4:m=0.6,equalizer=f=300:t=q:w=1:g=-2,equalizer=f=3500:t=q:w=0.8:g=1.5,acompressor=threshold=-18dB:ratio=3:attack=10:release=120,loudnorm=I=-16:TP=-2:LRA=11,afftdn=nr=30,alimiter=limit=0.794:level=disabled"
    ;;
  acoustic)  # light singing: gentle denoise, soft comp, no gate, -14 LUFS (music platforms)
    filter="highpass=f=75,${notches},afftdn=nr=30:nf=-50,deesser=i=0.3:m=0.5,equalizer=f=250:t=q:w=1.2:g=-1.5,equalizer=f=3000:t=q:w=0.8:g=1.5,acompressor=threshold=-20dB:ratio=1.5:attack=20:release=200,loudnorm=I=-14:TP=-1.5:LRA=11,afftdn=nr=25,alimiter=limit=0.841:level=disabled"
    ;;
  *)
    echo "unknown mode '$mode' (use reel|content|acoustic)" >&2
    exit 1
    ;;
esac

out="$outdir/${base}_${mode}"
ffmpeg -hide_banner -loglevel error -y -i "$input" -af "$filter" -ar 48000 -c:a pcm_s16le "${out}.wav"
ffmpeg -hide_banner -loglevel error -y -i "$input" -af "$filter" -ar 48000 -c:a flac     "${out}.flac"
ffmpeg -hide_banner -loglevel error -y -i "$input" -af "$filter" -ar 48000 -c:a libmp3lame -b:a 320k "${out}.mp3"

echo "done: ${out}.{wav,flac,mp3}"
