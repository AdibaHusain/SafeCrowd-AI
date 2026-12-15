"""
Real-video early-warning test (offline, ML service only; backend/dashboard not needed).
Run from E:\SafeCrowd AI\ml-service with the venv active and uvicorn running on 8001:
    python lead_time_test.py "C:\path\to\crowd.mp4" --fps 2
Needs: pip install opencv-python requests   (opencv is already in the ml-service venv)
"""
import argparse, csv, sys, time
import cv2, requests

ap = argparse.ArgumentParser()
ap.add_argument("video"); ap.add_argument("--fps", type=float, default=2.0)
ap.add_argument("--url", default="http://localhost:8001"); ap.add_argument("--out", default="lead_time_result.csv")
a = ap.parse_args()

cap = cv2.VideoCapture(a.video)
if not cap.isOpened(): sys.exit("Video khul nahi raha, path check karo")
vfps = cap.get(cv2.CAP_PROP_FPS) or 25.0
step = max(1, round(vfps / a.fps))
sid = f"leadtest-{int(time.time())}"
rows, i = [], 0
t_early = t_crit = None
while True:
    ok, frame = cap.read()
    if not ok: break
    if i % step == 0:
        t = i / vfps                      # video time in seconds
        _, buf = cv2.imencode(".jpg", frame)
        r = requests.post(f"{a.url}/infer/pipeline", files={"frame": ("f.jpg", buf.tobytes(), "image/jpeg")}, data={"session_id": sid}, timeout=120)
        r.raise_for_status(); d = r.json()
        cnt = d.get("estimated_count"); sm = d.get("smoothed_count"); ew = bool(d.get("early_warning"))
        lvl = d.get("alert_level")
        rows.append([round(t, 1), cnt, sm, d.get("trend_per_s"), d.get("seconds_to_critical"), ew, lvl, d.get("model_used")])
        if ew and t_early is None: t_early = t
        if cnt is not None and cnt >= 350 and t_crit is None: t_crit = t
        print(f"t={t:6.1f}s count={cnt} smooth={sm} ttc={d.get('seconds_to_critical')} early={ew} level={lvl}")
    i += 1
requests.delete(f"{a.url}/risk/{sid}")
with open(a.out, "w", newline="") as f:
    w = csv.writer(f); w.writerow(["t_s", "count", "smoothed", "trend_per_s", "sec_to_critical", "early_warning", "level", "model"]); w.writerows(rows)
print("\n==== RESULT ====")
print("Pehla early warning at :", None if t_early is None else f"{t_early:.1f} s")
print("Raw count >= 350 (plain alarm):", None if t_crit is None else f"{t_crit:.1f} s")
if t_early is not None and t_crit is not None:
    print(f"Lead time (early warning pehle aaya) = {t_crit - t_early:.1f} s")
else:
    print("Lead time nahi nikla: ya to video mein crowd 350 tak nahi gayi, ya early warning nahi aaya.")
print("CSV saved:", a.out)
