"""
Verification table for the ML service: sends every image in a folder to all 4 endpoints of a RUNNING service
and prints a markdown table you can paste into the PR.

1) start the service:   cd ml-service && uvicorn app.main:app --port 8001
2) run (new terminal):  python verify_images.py --images path/to/images

Put your own count in the file name to get an error column, e.g.  dense_1__350.jpg  ->  "actual" = 350
(count by eye; approximate is fine for a sanity check). Files without "__<number>" just have no actual count.
"""
import argparse
import re
import sys
import time
from pathlib import Path

import httpx

EXTS = {".jpg", ".jpeg", ".png"}
ENDPOINTS = ["csrnet", "yolo", "p2pnet", "pipeline"]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--images", required=True)
    ap.add_argument("--url", default="http://localhost:8001")
    ap.add_argument("--timeout", type=float, default=120)
    a = ap.parse_args()

    imgs = sorted(p for p in Path(a.images).iterdir() if p.suffix.lower() in EXTS)
    if not imgs:
        sys.exit("No images found.")
    try:
        health = httpx.get(f"{a.url}/health", timeout=10).json()
    except Exception as e:
        sys.exit(f"Service not reachable at {a.url}: {e}")
    print("health:", health.get("models"), "device:", health.get("device"), "\n")

    rows = []
    for img in imgs:
        m = re.search(r"__(\d+)$", img.stem)
        actual = int(m.group(1)) if m else None
        row = {"image": img.name, "actual": actual}
        for ep in ENDPOINTS:
            path = "/infer/pipeline" if ep == "pipeline" else f"/infer/{ep}"
            t0 = time.perf_counter()
            try:
                r = httpx.post(f"{a.url}{path}", files={"frame": (img.name, img.read_bytes(), "image/jpeg")},
                               timeout=a.timeout)
                r.raise_for_status()
                j = r.json()
                row[ep] = (round(j["estimated_count"], 1), j["model_used"], j["alert_level"],
                           round(time.perf_counter() - t0, 2))
            except Exception as e:
                row[ep] = ("ERR", str(e)[:40], "", 0)
        rows.append(row)
        print("done", img.name)

    print("\n| Image | Actual | CSRNet | YOLO | P2PNet | Pipeline (model -> count, level) | Pipeline s |")
    print("|---|---|---|---|---|---|---|")
    for r in rows:
        p = r["pipeline"]
        print(f"| {r['image']} | {r['actual'] if r['actual'] is not None else '-'} | {r['csrnet'][0]} | "
              f"{r['yolo'][0]} | {r['p2pnet'][0]} | {p[1]} -> {p[0]}, {p[2]} | {p[3]} |")

    have = [r for r in rows if r["actual"] is not None]
    if have:
        print("\nAbsolute error vs your count:")
        for ep in ("csrnet", "yolo", "p2pnet"):
            errs = [abs(r[ep][0] - r["actual"]) for r in have if r[ep][0] != "ERR"]
            if errs:
                print(f"  {ep}: mean abs error {sum(errs) / len(errs):.1f} over {len(errs)} images")


if __name__ == "__main__":
    main()
