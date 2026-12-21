#!/usr/bin/env python3
"""
High-precision branch-free standing watercolor cutout utility with border-connected flood fill,
alpha color decontamination, and precise bottom-foot baseline alignment.

Usage:
  python scripts/cutout-watercolor.py <day-source.jpg> <night-source.jpg>
"""
import json
import os
import sys
from collections import deque
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

REPO_ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = REPO_ROOT / "plugins" / "mist-lake-owl" / "assets" / "companion"


def extract_standing(img_path, bg_rgb, hard_thresh, soft_thresh, out_size=(768, 576), foot_y_ratio=0.93):
    im = Image.open(img_path).convert("RGB")
    arr = np.asarray(im, dtype=np.float32)
    h, w, _ = arr.shape
    bg = np.array(bg_rgb, dtype=np.float32)

    dist = np.linalg.norm(arr - bg[None, None, :], axis=2)

    # Border-connected flood fill preserves interior white plumage / black pupils
    bg_seed_mask = dist <= soft_thresh
    visited = np.zeros((h, w), dtype=bool)
    q = deque()
    for x in range(w):
        if bg_seed_mask[0, x]: visited[0, x] = True; q.append((0, x))
        if bg_seed_mask[h - 1, x]: visited[h - 1, x] = True; q.append((h - 1, x))
    for y in range(h):
        if bg_seed_mask[y, 0] and not visited[y, 0]: visited[y, 0] = True; q.append((y, 0))
        if bg_seed_mask[y, w - 1] and not visited[y, w - 1]: visited[y, w - 1] = True; q.append((y, w - 1))

    while q:
        cy, cx = q.popleft()
        for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
            if 0 <= ny < h and 0 <= nx < w and not visited[ny, nx] and bg_seed_mask[ny, nx]:
                visited[ny, nx] = True
                q.append((ny, nx))

    alpha = np.ones((h, w), dtype=np.float32)
    ramp = np.clip((dist - hard_thresh) / max(1.0, (soft_thresh - hard_thresh)), 0.0, 1.0)
    alpha[visited] = ramp[visited]

    pure_bg = dist <= (hard_thresh * 0.78)
    leg_pockets = pure_bg & (~visited) & (np.arange(h)[:, None] > int(h * 0.72))
    alpha[leg_pockets] = ramp[leg_pockets]

    a_img = Image.fromarray(np.clip(alpha * 255.0, 0, 255).astype(np.uint8), mode="L")
    a_smooth = np.asarray(a_img.filter(ImageFilter.GaussianBlur(radius=0.55)), dtype=np.float32) / 255.0
    edge_band = (alpha > 0.01) & (alpha < 0.99)
    alpha = np.where(edge_band | (a_smooth < 0.96), np.minimum(alpha, a_smooth), alpha)
    alpha[alpha < 0.03] = 0.0

    # Alpha Color Decontamination on semi-transparent boundary rim
    a_safe = np.maximum(alpha, 0.14)[..., None]
    decont = (arr - (1.0 - alpha[..., None]) * bg[None, None, :]) / a_safe
    rim_weight = np.clip((0.92 - alpha) / 0.85, 0.0, 1.0)[..., None]
    rgb_clean = np.clip(arr * (1.0 - rim_weight) + decont * rim_weight, 0, 255)
    rgb_clean[alpha <= 0.001] = 0

    rgba = np.dstack([rgb_clean, alpha * 255.0]).astype(np.uint8)
    cut = Image.fromarray(rgba, mode="RGBA")

    ys, xs = np.where(alpha > 0.15)
    y0, y1 = int(ys.min()), int(ys.max())
    x0, x1 = int(xs.min()), int(xs.max())
    cropped = cut.crop((x0, y0, x1 + 1, y1 + 1))

    tw, th = out_size
    max_w, max_h = int(tw * 0.84), int(th * 0.84)
    cw, ch = cropped.size
    scale = min(max_w / cw, max_h / ch)
    nw, nh = max(1, int(round(cw * scale))), max(1, int(round(ch * scale)))
    resized = cropped.resize((nw, nh), Image.Resampling.LANCZOS)

    canvas = Image.new("RGBA", (tw, th), (0, 0, 0, 0))
    ox = (tw - nw) // 2
    oy = max(int(th * 0.06), int(round(th * foot_y_ratio)) - nh)
    canvas.paste(resized, (ox, oy), resized)
    return canvas


def main():
    if len(sys.argv) < 3:
        print("Usage: python scripts/cutout-watercolor.py <day-source-image> <night-source-image>")
        sys.exit(1)

    day_src, night_src = Path(sys.argv[1]), Path(sys.argv[2])
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    day_cut = extract_standing(day_src, bg_rgb=(255, 255, 255), hard_thresh=16.0, soft_thresh=44.0)
    night_cut = extract_standing(night_src, bg_rgb=(0, 0, 0), hard_thresh=14.0, soft_thresh=42.0)

    day_out = OUT_DIR / "titmouse-cutout.webp"
    night_out = OUT_DIR / "owl-cutout.webp"
    day_cut.save(day_out, "WEBP", quality=92, method=6)
    night_cut.save(night_out, "WEBP", quality=92, method=6)

    print(json.dumps({
        "day_out": str(day_out),
        "day_kb": round(os.path.getsize(day_out) / 1024, 1),
        "night_out": str(night_out),
        "night_kb": round(os.path.getsize(night_out) / 1024, 1),
    }, indent=2))


if __name__ == "__main__":
    main()
