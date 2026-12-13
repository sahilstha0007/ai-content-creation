#!/usr/bin/env python3
"""Neon tunnel - procedural 3D POV flight renderer.

Pure numpy + ffmpeg (CPU only). Designed to run in Google Colab, GitHub
Actions or any Linux box with numpy and ffmpeg installed - no GPU needed.

Usage:
    python3 render_neon_tunnel.py out.mp4
    python3 render_neon_tunnel.py out.mp4 --seconds 6 --fps 30 --width 540 --height 960
"""
from __future__ import annotations

import argparse
import os
import subprocess
import sys
import time

import numpy as np

Z_NEAR = 0.5
_VIG_CACHE = {}


# ------------------------------------------------------------------ scene
def build_particles(rng, tunnel_len, ring_spacing, ring_radius,
                    pts_per_ring, dust_count):
    """Particle description of the tunnel.

    z0     : base position along the tunnel axis (wraps around)
    angle  : position on the ring / random angle for dust
    radius : distance from the tunnel axis
    color  : rgb in [0, 1]
    energy : per-particle brightness multiplier
    """
    n_rings = int(tunnel_len / ring_spacing)

    # glowing rings
    ring_id = np.repeat(np.arange(n_rings), pts_per_ring)
    n = ring_id.size
    palette = np.array([
        [0.10, 0.85, 0.75],   # teal
        [0.85, 0.20, 0.70],   # magenta
        [1.00, 0.55, 0.15],   # amber
        [0.35, 0.45, 1.00],   # blue
    ])
    ring_color = palette[ring_id % len(palette)] * rng.uniform(0.75, 1.0, (n, 1))
    ring = dict(
        z0=ring_id * ring_spacing + rng.uniform(-0.12, 0.12, n),
        angle=rng.uniform(0.0, 2.0 * np.pi, n),
        radius=ring_radius * rng.uniform(0.95, 1.05, n),
        color=ring_color,
        energy=rng.uniform(0.55, 1.0, n),
    )

    # floating dust
    m = dust_count
    dust_color = np.tile(np.array([0.60, 0.90, 1.00]), (m, 1))
    amber = rng.random(m) < 0.12
    dust_color[amber] = np.array([1.0, 0.70, 0.35])
    dust = dict(
        z0=rng.uniform(0.0, tunnel_len, m),
        angle=rng.uniform(0.0, 2.0 * np.pi, m),
        radius=ring_radius * rng.uniform(0.15, 2.4, m) ** 0.8,
        color=dust_color * rng.uniform(0.5, 1.0, (m, 1)),
        energy=rng.uniform(0.15, 0.5, m),
    )

    return {k: np.concatenate([ring[k], dust[k]]) for k in ring}


# -------------------------------------------------------------- rendering
def splat(buf, x, y, weight, color, width, height):
    """Additively stamp particles into buf (3, width*height) with bilinear
    sub-pixel weights."""
    x0 = np.floor(x).astype(np.int64)
    y0 = np.floor(y).astype(np.int64)
    fx = x - x0
    fy = y - y0
    for dx, wx in ((0, 1.0 - fx), (1, fx)):
        for dy, wy in ((0, 1.0 - fy), (1, fy)):
            w = weight * wx * wy
            xi = x0 + dx
            yi = y0 + dy
            keep = (w > 1e-6) & (xi >= 0) & (xi < width) & (yi >= 0) & (yi < height)
            if not np.any(keep):
                continue
            idx = yi[keep] * width + xi[keep]
            ww = w[keep]
            for c in range(3):
                buf[c] += np.bincount(idx, weights=ww * color[keep, c],
                                      minlength=width * height)


def box_blur_axis(a, radius, axis):
    """Separable 1D box blur along one axis (cumsum trick, edge padding)."""
    pad = [(0, 0)] * a.ndim
    pad[axis] = (radius, radius)
    ap = np.pad(a, pad, mode="edge")
    cs = np.cumsum(ap, axis=axis, dtype=np.float32)
    zeros = np.zeros_like(np.take(cs, [0], axis=axis))
    cs = np.concatenate([zeros, cs], axis=axis)
    n = 2 * radius + 1
    hi = [slice(None)] * a.ndim
    lo = [slice(None)] * a.ndim
    hi[axis] = slice(n, None)
    lo[axis] = slice(0, -n)
    return (cs[tuple(hi)] - cs[tuple(lo)]) / n


def blur(a, radius):
    return box_blur_axis(box_blur_axis(a, radius, 0), radius, 1)


def vignette(width, height):
    key = (width, height)
    if key not in _VIG_CACHE:
        yy, xx = np.mgrid[0:height, 0:width].astype(np.float32)
        dx = (xx - width / 2) / (width / 2)
        dy = (yy - height / 2) / (height / 2)
        d = np.sqrt(dx * dx + dy * dy)
        _VIG_CACHE[key] = np.clip(1.15 - 0.50 * d * d, 0.0, 1.0)[..., None]
    return _VIG_CACHE[key]


def render_frame(t, particles, width, height, focal, speed, tunnel_len,
                 fps, subframes):
    buf = np.zeros((3, height * width), dtype=np.float32)

    for s in range(subframes):
        ts = t + s / (subframes * fps)
        z = np.mod(particles["z0"] - speed * ts, tunnel_len) + Z_NEAR

        # camera sway and roll
        cx = 0.55 * np.sin(0.8 * ts)
        cy = 0.35 * np.sin(0.6 * ts + 1.3)
        roll = 0.10 * np.sin(0.5 * ts)

        ang = particles["angle"] + 0.15 * ts
        px = particles["radius"] * np.cos(ang) - cx
        py = particles["radius"] * np.sin(ang) - cy
        cr, sr = np.cos(roll), np.sin(roll)
        px, py = px * cr - py * sr, px * sr + py * cr

        sx = width / 2 + focal * px / z
        sy = height / 2 + focal * py / z

        w = particles["energy"] * (3.0 / z) ** 1.5 * np.clip(z / 2.5, 0.2, 1.0)
        splat(buf, sx, sy, w, particles["color"], width, height)

    img = np.moveaxis(buf.reshape(3, height, width), 0, -1) / subframes

    # glow: soft bloom around the bright parts
    bright = np.clip(img - 0.5, 0.0, None)
    img = img + (blur(bright, 5) * 0.8 + blur(bright, 14) * 0.5)

    img *= vignette(width, height)

    # tonemap + gamma
    out = 1.0 - np.exp(-img * 1.8)
    out = np.clip(out, 0.0, 1.0) ** (1.0 / 2.2)
    return (out * 255.0 + 0.5).astype(np.uint8)


# ------------------------------------------------------------------- main
def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("output", nargs="?", default="output/neon-tunnel.mp4")
    ap.add_argument("--seconds", type=float, default=6.0)
    ap.add_argument("--fps", type=int, default=30)
    ap.add_argument("--width", type=int, default=540)
    ap.add_argument("--height", type=int, default=960)
    ap.add_argument("--seed", type=int, default=7)
    ap.add_argument("--speed", type=float, default=6.0)
    ap.add_argument("--subframes", type=int, default=2)
    ap.add_argument("--crf", type=int, default=18)
    args = ap.parse_args(argv)

    rng = np.random.default_rng(args.seed)
    ring_spacing = 3.0
    ring_radius = 2.6
    tunnel_len = ring_spacing * 26
    particles = build_particles(rng, tunnel_len, ring_spacing, ring_radius,
                                pts_per_ring=160, dust_count=2200)

    focal = args.width * 0.95
    n_frames = int(round(args.seconds * args.fps))
    out_dir = os.path.dirname(args.output)
    if out_dir:
        os.makedirs(out_dir, exist_ok=True)

    cmd = [
        "ffmpeg", "-y", "-loglevel", "error",
        "-f", "rawvideo", "-pix_fmt", "rgb24",
        "-s", f"{args.width}x{args.height}", "-r", str(args.fps),
        "-i", "-",
        "-c:v", "libx264", "-preset", "medium", "-crf", str(args.crf),
        "-pix_fmt", "yuv420p", "-movflags", "+faststart",
        args.output,
    ]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    t0 = time.time()
    try:
        for f in range(n_frames):
            frame = render_frame(f / args.fps, particles, args.width,
                                 args.height, focal, args.speed, tunnel_len,
                                 args.fps, args.subframes)
            proc.stdin.write(frame.tobytes())
            if (f + 1) % 30 == 0 or f == n_frames - 1:
                print(f"frame {f + 1}/{n_frames}  ({time.time() - t0:.1f}s)",
                      flush=True)
    finally:
        proc.stdin.close()
        proc.wait()
    if proc.returncode != 0:
        sys.exit(f"ffmpeg failed with exit code {proc.returncode}")
    print(f"done -> {args.output}")


if __name__ == "__main__":
    main()
