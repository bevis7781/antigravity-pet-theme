#!/usr/bin/env python3
"""
Sprite sheet slicer, pure-white border flood-fill cutout, edge decontamination,
and uniform foot-baseline normalizer for humanoid Pet Packs.

Usage:
  python scripts/process-pet-sprites.py \
    --run <run_sheet.jpg> --walk <walk_sheet.jpg> \
    --sit <sit_sheet.jpg> --react <react_sheet.jpg> \
    --out-dir plugins/mist-lake-owl/assets/pets/gemini-chan \
    [--qa-out scratch/qa_sprites.png]
"""
import argparse
import os
from collections import deque
import numpy as np
from PIL import Image


def remove_white_bg_floodfill(im: Image.Image, thresh: int = 236, soft: int = 26) -> Image.Image:
    """Border-connected flood-fill white background removal with alpha color decontamination."""
    rgba = im.convert("RGBA")
    arr = np.array(rgba, dtype=np.float32)
    h, w, _ = arr.shape
    rgb = arr[:, :, :3]
    lum = 0.299 * rgb[:, :, 0] + 0.587 * rgb[:, :, 1] + 0.114 * rgb[:, :, 2]
    sat = np.max(rgb, axis=2) - np.min(rgb, axis=2)

    # Candidate background pixels: very bright and low saturation
    bg_cand = (lum >= thresh - soft) & (sat <= 26)

    visited = np.zeros((h, w), dtype=bool)
    q = deque()
    for x in range(w):
        if bg_cand[0, x]:
            visited[0, x] = True
            q.append((0, x))
        if bg_cand[h - 1, x] and not visited[h - 1, x]:
            visited[h - 1, x] = True
            q.append((h - 1, x))
    for y in range(h):
        if bg_cand[y, 0] and not visited[y, 0]:
            visited[y, 0] = True
            q.append((y, 0))
        if bg_cand[y, w - 1] and not visited[y, w - 1]:
            visited[y, w - 1] = True
            q.append((y, w - 1))

    while q:
        cy, cx = q.popleft()
        for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
            if 0 <= ny < h and 0 <= nx < w and not visited[ny, nx] and bg_cand[ny, nx]:
                visited[ny, nx] = True
                q.append((ny, nx))

    alpha = np.ones((h, w), dtype=np.float32)
    # Soft ramp on border-connected background pixels
    bg_hard = visited & (lum >= thresh) & (sat <= 16)
    alpha[bg_hard] = 0.0

    # Feather transition band strictly inside visited region
    bg_soft = visited & (~bg_hard)
    if np.any(bg_soft):
        t = np.clip((thresh - lum[bg_soft]) / max(1.0, float(soft)), 0.0, 1.0)
        alpha[bg_soft] = np.clip(t * 0.75, 0.0, 1.0)

    # One-pixel fringe decontamination on pixels touching transparent background
    trans = alpha < 0.05
    padded = np.pad(trans, 1, mode="constant", constant_values=True)
    near_bg = (
        padded[:-2, 1:-1] | padded[2:, 1:-1] | padded[1:-1, :-2] | padded[1:-1, 2:]
        | padded[:-2, :-2] | padded[:-2, 2:] | padded[2:, :-2] | padded[2:, 2:]
    )
    fringe = near_bg & (~trans) & (lum > 185) & (sat < 48)
    if np.any(fringe):
        a_est = np.clip((255.0 - lum[fringe]) / 90.0, 0.12, 1.0)
        alpha[fringe] = np.minimum(alpha[fringe], a_est)
        # Un-premultiply white halo: C_true = (C_obs - (1 - a)*255) / a
        for c in range(3):
            arr[:, :, c][fringe] = np.clip(
                (arr[:, :, c][fringe] - (1.0 - alpha[fringe]) * 255.0) / np.maximum(alpha[fringe], 0.18),
                0.0,
                255.0,
            )

    arr[:, :, 3] = np.clip(alpha * 255.0, 0.0, 255.0)
    return Image.fromarray(arr.astype(np.uint8), "RGBA")


def trim_and_place(cell_rgba: Image.Image, target_w: int, target_h: int,
                   max_content_h_ratio: float = 0.86, foot_y_ratio: float = 0.94) -> Image.Image:
    """Trim transparent margins and align feet squarely to foot_y_ratio inside target_w x target_h."""
    arr = np.array(cell_rgba)
    mask = arr[:, :, 3] > 20
    ys, xs = np.where(mask)
    if len(ys) == 0:
        return Image.new("RGBA", (target_w, target_h), (0, 0, 0, 0))

    # Drop isolated tiny specks far outside the main character silhouette
    y0, y1 = int(ys.min()), int(ys.max()) + 1
    x0, x1 = int(xs.min()), int(xs.max()) + 1
    cropped = cell_rgba.crop((x0, y0, x1, y1))
    cw, ch = cropped.size

    max_h = int(target_h * max_content_h_ratio)
    max_w = int(target_w * 0.90)
    scale = min(max_h / max(1, ch), max_w / max(1, cw))
    nw = max(1, int(round(cw * scale)))
    nh = max(1, int(round(ch * scale)))
    resized = cropped.resize((nw, nh), Image.Resampling.LANCZOS)

    canvas = Image.new("RGBA", (target_w, target_h), (0, 0, 0, 0))
    px = (target_w - nw) // 2
    py = int(round(target_h * foot_y_ratio)) - nh
    py = max(2, min(target_h - nh, py))
    canvas.paste(resized, (px, py), resized)
    return canvas


def slice_grid(sheet_path: str, cols: int, rows: int, frame_w: int = 236, frame_h: int = 204,
               height_ratio: float = 0.86, foot_y_ratio: float = 0.94):
    im = Image.open(sheet_path).convert("RGB")
    sw, sh = im.size
    cell_w = sw / cols
    cell_h = sh / rows
    frames = []
    for r in range(rows):
        for c in range(cols):
            # Inset slightly (1.5%) to skip any accidental cell-edge bleed
            pad_x = cell_w * 0.015
            pad_y = cell_h * 0.015
            box = (
                int(round(c * cell_w + pad_x)),
                int(round(r * cell_h + pad_y)),
                int(round((c + 1) * cell_w - pad_x)),
                int(round((r + 1) * cell_h - pad_y)),
            )
            cell = im.crop(box)
            cut = remove_white_bg_floodfill(cell)
            norm = trim_and_place(cut, frame_w, frame_h, height_ratio, foot_y_ratio)
            frames.append(norm)
    return frames


def save_strip(frames, out_path: str):
    fw, fh = frames[0].size
    strip = Image.new("RGBA", (fw * len(frames), fh), (0, 0, 0, 0))
    for i, f in enumerate(frames):
        strip.paste(f, (i * fw, 0), f)
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    strip.save(out_path, "WEBP", quality=92, method=6)
    print(f"[sprite] {os.path.basename(out_path)} -> {strip.size} ({os.path.getsize(out_path)/1024:.1f} KiB)")


def make_qa_sheet(all_groups, qa_path: str):
    """Render every extracted frame over BOTH light (#f5f4fa) and dark (#151624) backgrounds for visual QA."""
    max_cols = max(len(g[1]) for g in all_groups)
    thumb_w, thumb_h = 140, 122
    pad = 8
    rows = len(all_groups) * 2
    W = max_cols * (thumb_w + pad) + pad
    H = rows * (thumb_h + pad) + pad
    sheet = Image.new("RGB", (W, H), (28, 30, 44))
    y_cursor = pad
    for name, frames in all_groups:
        for bg in ((245, 244, 250), (21, 22, 36)):
            x_cursor = pad
            for fr in frames:
                tile = Image.new("RGBA", (thumb_w, thumb_h), bg + (255,))
                # Draw subtle baseline guide at foot_y=0.94
                t_arr = np.array(tile)
                bl_y = int(thumb_h * 0.94)
                t_arr[bl_y:bl_y + 1, :, :3] = (149, 167, 255) if bg[0] < 100 else (80, 91, 181)
                tile = Image.fromarray(t_arr, "RGBA")
                scaled = fr.resize((thumb_w, thumb_h), Image.Resampling.LANCZOS)
                tile.alpha_composite(scaled)
                sheet.paste(tile.convert("RGB"), (x_cursor, y_cursor))
                x_cursor += thumb_w + pad
            y_cursor += thumb_h + pad
    os.makedirs(os.path.dirname(qa_path), exist_ok=True)
    sheet.save(qa_path)
    print(f"[qa] Saved dual-background QA sheet: {qa_path} ({W}x{H})")


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--run", required=True)
    p.add_argument("--walk", required=True)
    p.add_argument("--sit", required=True)
    p.add_argument("--react", required=True)
    p.add_argument("--out-dir", required=True)
    p.add_argument("--qa-out", default="")
    p.add_argument("--frame-w", type=int, default=448)
    p.add_argument("--frame-h", type=int, default=392)
    args = p.parse_args()

    # Crisp 2x HiDPI frames for 224x196 display box
    fw, fh = args.frame_w, args.frame_h
    run_f = slice_grid(args.run, 3, 2, fw, fh, height_ratio=0.86, foot_y_ratio=0.94)
    walk_f = slice_grid(args.walk, 3, 2, fw, fh, height_ratio=0.86, foot_y_ratio=0.94)
    sit_f = slice_grid(args.sit, 2, 2, fw, fh, height_ratio=0.78, foot_y_ratio=0.95)
    react_f = slice_grid(args.react, 2, 2, fw, fh, height_ratio=0.86, foot_y_ratio=0.94)

    save_strip(run_f, os.path.join(args.out_dir, "run.webp"))
    save_strip(walk_f, os.path.join(args.out_dir, "walk.webp"))
    save_strip(sit_f, os.path.join(args.out_dir, "sit.webp"))
    save_strip(react_f, os.path.join(args.out_dir, "react.webp"))

    if args.qa_out:
        make_qa_sheet([
            ("run", run_f),
            ("walk", walk_f),
            ("sit", sit_f),
            ("react", react_f),
        ], args.qa_out)


if __name__ == "__main__":
    main()
