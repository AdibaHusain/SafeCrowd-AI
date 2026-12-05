"""
Run CSRNet, YOLOv9m and P2PNet on a folder of images that have ground-truth counts, and save one CSV
(image, gt, csrnet, yolo, p2pnet + time per model). Feed that CSV to gate_ablation.py (--merged).

Run from the repo root (ml-service dependencies must be installed):

  ShanghaiTech layout (images + GT_IMG_n.mat):
    python ml-training/ablation/eval_counts_all_models.py \
        --images  /path/part_B_final/test_data/images \
        --gt      /path/part_B_final/test_data/ground-truth \
        --out     ml-training/ablation/results/part_b_counts.csv

  Or any images + a CSV with columns image,gt_count (image = file name, with or without extension):
    python ml-training/ablation/eval_counts_all_models.py --images DIR --gt-csv gt.csv --out out.csv

Add --limit 20 for a quick trial run.
"""
import argparse
import sys
import time
from pathlib import Path

import cv2
import numpy as np
import pandas as pd

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO / "ml-service"))

from app.config import settings                       # noqa: E402
from app.pipeline import Pipeline                      # noqa: E402
from app.utils.image_utils import limit_side           # noqa: E402

EXTS = {".jpg", ".jpeg", ".png"}


def gt_from_mat(path: Path) -> int:
    from scipy.io import loadmat
    m = loadmat(str(path))
    pts = m["image_info"][0, 0][0, 0][0]               # N x 2 head coordinates (ShanghaiTech format)
    return int(len(pts))


def find_gt(images_dir: Path, gt_dir: Path, img: Path):
    for name in (f"GT_{img.stem}.mat", f"{img.stem}.mat"):
        p = gt_dir / name
        if p.exists():
            return gt_from_mat(p)
    return None


def timed(fn):
    t0 = time.perf_counter()
    out = fn()
    return out, (time.perf_counter() - t0) * 1000


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--images", required=True)
    ap.add_argument("--gt", help="folder with GT_IMG_n.mat files")
    ap.add_argument("--gt-csv", help="CSV with columns image,gt_count")
    ap.add_argument("--out", required=True)
    ap.add_argument("--limit", type=int, default=0)
    a = ap.parse_args()
    if not a.gt and not a.gt_csv:
        ap.error("give --gt (folder of .mat files) or --gt-csv")

    images_dir = Path(a.images)
    imgs = sorted(p for p in images_dir.iterdir() if p.suffix.lower() in EXTS)
    if a.limit:
        imgs = imgs[: a.limit]

    csv_gt = None
    if a.gt_csv:
        g = pd.read_csv(a.gt_csv)
        csv_gt = {Path(str(r.image)).stem: float(r.gt_count) for r in g.itertuples()}

    pl = Pipeline()
    pl.load()
    print("device:", pl.device, "| loaded:", pl.status(), "| errors:", pl.errors)
    for need in ("csrnet", "yolo", "p2pnet"):
        if getattr(pl, need) is None:
            sys.exit(f"Model '{need}' is not loaded: {pl.errors.get(need)}")

    # warm-up: the first call of each model is slow (lazy init), do not count it in the timings
    dummy = np.zeros((384, 512, 3), dtype=np.uint8)
    pl.csrnet.predict(dummy); pl.yolo.predict(dummy); pl.p2pnet.predict(dummy)

    rows, skipped = [], 0
    for i, img in enumerate(imgs, 1):
        gt = csv_gt.get(img.stem) if csv_gt is not None else find_gt(images_dir, Path(a.gt), img)
        if gt is None:
            skipped += 1
            print(f"  no ground truth for {img.name}, skipped")
            continue
        bgr = cv2.imread(str(img))
        if bgr is None:
            skipped += 1
            continue
        rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
        small, _ = limit_side(rgb, settings.max_side)    # same preprocessing as the service

        (csr, _), t_csr = timed(lambda: pl.csrnet.predict(small))
        (yolo, _), t_yolo = timed(lambda: pl.yolo.predict(rgb))
        (p2p, _), t_p2p = timed(lambda: pl.p2pnet.predict(small))
        rows.append({"image": img.stem, "gt": float(gt), "csrnet": round(csr, 2), "yolo": float(yolo),
                     "p2pnet": float(p2p), "ms_csrnet": round(t_csr, 1), "ms_yolo": round(t_yolo, 1),
                     "ms_p2pnet": round(t_p2p, 1)})
        if i % 10 == 0 or i == len(imgs):
            print(f"  {i}/{len(imgs)} done")

    df = pd.DataFrame(rows)
    out = Path(a.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(out, index=False)
    print(f"\nSaved {len(df)} rows to {out} (skipped {skipped})")
    if len(df):
        print("\nMAE:  ", {m: round(float((df[m] - df['gt']).abs().mean()), 2) for m in ("csrnet", "yolo", "p2pnet")})
        print("ms/img:", {m: round(float(df[f'ms_{m}'].mean()), 1) for m in ("csrnet", "yolo", "p2pnet")},
              f"(device: {pl.device})")


if __name__ == "__main__":
    main()
