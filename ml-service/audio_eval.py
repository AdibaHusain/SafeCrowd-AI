"""Score a folder of labelled WAV clips and print a table. Run from ml-service/ with the venv active:
    python audio_eval.py clips            (clips/danger/*.wav  and  clips/safe/*.wav)
Folder names decide the true label: 'danger' = scream, shout, gunshot, siren...; 'safe' = talking, murmur, music, silence.
Prints audio_risk per clip, the best threshold, and saves audio_eval.csv (use it in the report/viva)."""
import csv, pathlib, sys
from app import audio

root = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "clips")
rows = []
for label in ("danger", "safe"):
    for f in sorted((root / label).glob("*.wav")):
        r = audio.score_wav(f.read_bytes())
        rows.append((label, f.name, r["audio_risk"], r["top_labels"][0]["label"], r["top_labels"][0]["score"]))
        print(f"{label:6} {f.name:32} risk={r['audio_risk']:.2f}  top={r['top_labels'][0]['label']} ({r['top_labels'][0]['score']:.2f})")
if not rows:
    sys.exit("Koi WAV nahi mila. clips/danger aur clips/safe mein .wav rakho.")
with open("audio_eval.csv", "w", newline="") as fh:
    w = csv.writer(fh); w.writerow(["true", "file", "audio_risk", "top_label", "top_score"]); w.writerows(rows)
best = None
for t in [i / 20 for i in range(1, 20)]:
    tp = sum(1 for l, _, r, *_ in rows if l == "danger" and r >= t); fn = sum(1 for l, _, r, *_ in rows if l == "danger" and r < t)
    fp = sum(1 for l, _, r, *_ in rows if l == "safe" and r >= t);   tn = sum(1 for l, _, r, *_ in rows if l == "safe" and r < t)
    acc = (tp + tn) / len(rows)
    if best is None or acc > best[0]: best = (acc, t, tp, fn, fp, tn)
print(f"\nBest threshold {best[1]:.2f}: accuracy {best[0]:.0%}  (danger caught {best[2]}/{best[2]+best[3]}, false alarms {best[4]}/{best[4]+best[5]})")
print("Is threshold ko AUDIO_FUSION_AT mein daalo (default 0.7).")
