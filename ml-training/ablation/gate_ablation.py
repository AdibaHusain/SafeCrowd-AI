"""
Offline gate ablation for SafeCrowd-AI.  No model inference needed: it works on saved per-image predictions.

Default (works right now, from the CSVs already in the repo):
    python ml-training/ablation/gate_ablation.py

With a 3-model CSV produced by eval_counts_all_models.py (adds YOLO):
    python ml-training/ablation/gate_ablation.py --merged ml-training/ablation/results/part_b_counts.csv --name part_b

Outputs go to ml-training/ablation/results/<name>/ :
    merged.csv, bucket_mae.csv, gate_sweep.csv, summary.md, bucket_mae.png, gate_sweep.png, scatter.png
"""
import argparse
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

REPO = Path(__file__).resolve().parents[2]
CSR_CSV = REPO / "ml-training/csrnet_partA_v1/results/test_predictions.csv"
P2P_CSV = REPO / "ml-training/p2pnet/results/prediction_results.csv"
BUCKETS = [(0, 100), (100, 200), (200, 400), (400, 800), (800, 10 ** 6)]
THRESHOLDS = [50, 75, 100, 150, 200, 250, 300, 400, 500]


def load_default() -> pd.DataFrame:
    """Join CSRNet and P2PNet per-image predictions (ShanghaiTech Part A test, 182 images)."""
    c = pd.read_csv(CSR_CSV)
    p = pd.read_csv(P2P_CSV)
    c["id"] = c["image"].str.extract(r"(\d+)").astype(int)
    d = c.merge(p, left_on="id", right_on="Image_ID")
    assert (d["gt_count"] == d["GT_Count"]).all(), "GT mismatch between the two CSVs: wrong image join"
    return pd.DataFrame({"image": d["image"], "gt": d["gt_count"].astype(float),
                         "csrnet": d["pred_count"].astype(float), "p2pnet": d["Pred_Count"].astype(float)})


def metrics(pred, gt):
    e = np.asarray(pred, float) - np.asarray(gt, float)
    return float(np.abs(e).mean()), float(np.sqrt((e ** 2).mean()))


def bucket_table(df, models):
    rows = []
    for lo, hi in BUCKETS:
        s = df[(df["gt"] >= lo) & (df["gt"] < hi)]
        if s.empty:
            continue
        row = {"gt_range": f"{lo}-{hi if hi < 10 ** 6 else 'max'}", "images": len(s)}
        for m in models:
            row[f"{m}_MAE"] = round(metrics(s[m], s["gt"])[0], 1)
        row["best"] = min(models, key=lambda m: row[f"{m}_MAE"])
        rows.append(row)
    return pd.DataFrame(rows)


def gated(df, T, sparse_model, dense_model):
    """CSRNet is always the gate; below T use sparse_model, otherwise dense_model."""
    return np.where(df["csrnet"] < T, df[sparse_model], df[dense_model])


def sweep(df, sparse_model, dense_model):
    rows = []
    for T in THRESHOLDS:
        mae, rmse = metrics(gated(df, T, sparse_model, dense_model), df["gt"])
        rows.append({"T": T, "sparse_model": sparse_model, "dense_model": dense_model,
                     "MAE": round(mae, 2), "RMSE": round(rmse, 2),
                     "routed_to_sparse": int((df["csrnet"] < T).sum())})
    return pd.DataFrame(rows)


def kfold_threshold(df, sparse_model, dense_model, k=5, seed=0):
    """Pick T on k-1 folds, report error on the held-out fold. Avoids tuning T on the data it is scored on."""
    idx = np.random.default_rng(seed).permutation(len(df))
    folds = np.array_split(idx, k)
    preds = np.zeros(len(df))
    chosen = []
    for f in folds:
        train, test = df.iloc[np.setdiff1d(idx, f)], df.iloc[f]
        best_T = min(THRESHOLDS, key=lambda T: metrics(gated(train, T, sparse_model, dense_model), train["gt"])[0])
        chosen.append(best_T)
        preds[f] = gated(test, best_T, sparse_model, dense_model)
    mae, rmse = metrics(preds, df["gt"])
    return mae, rmse, chosen


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--merged", help="CSV with columns image,gt,csrnet,p2pnet[,yolo]. Default: join the repo CSVs.")
    ap.add_argument("--name", default="part_a", help="output sub-folder name")
    a = ap.parse_args()

    df = pd.read_csv(a.merged) if a.merged else load_default()
    models = [m for m in ["csrnet", "p2pnet", "yolo"] if m in df.columns and df[m].notna().all()]
    out = Path(__file__).resolve().parent / "results" / a.name
    out.mkdir(parents=True, exist_ok=True)
    df.to_csv(out / "merged.csv", index=False)

    # 1) single models
    single = pd.DataFrame([{"model": m, "MAE": round(metrics(df[m], df["gt"])[0], 2),
                            "RMSE": round(metrics(df[m], df["gt"])[1], 2)} for m in models])

    # 2) error by crowd size
    bt = bucket_table(df, models)
    bt.to_csv(out / "bucket_mae.csv", index=False)

    # 3) gates
    gates = {"CSRNet -> P2PNet": ("csrnet", "p2pnet")}
    if "yolo" in models:
        gates["YOLO / P2PNet (full pipeline)"] = ("yolo", "p2pnet")
        gates["YOLO / CSRNet"] = ("yolo", "csrnet")
    sweeps, cv_rows = [], []
    for name, (sp, de) in gates.items():
        s = sweep(df, sp, de)
        s.insert(0, "gate", name)
        sweeps.append(s)
        mae, rmse, chosen = kfold_threshold(df, sp, de)
        cv_rows.append({"gate": name, "cv_MAE": round(mae, 2), "cv_RMSE": round(rmse, 2),
                        "T_per_fold": chosen})
    sw = pd.concat(sweeps)
    sw.to_csv(out / "gate_sweep.csv", index=False)
    cv = pd.DataFrame(cv_rows)

    # oracle = pick the better model per image (upper bound for any gate between these models)
    oracle = np.minimum.reduce([(df[m] - df["gt"]).abs().values for m in models]).mean()

    # ---- plots
    fig, ax = plt.subplots(figsize=(8, 4.5))
    w = 0.8 / len(models)
    x = np.arange(len(bt))
    for i, m in enumerate(models):
        ax.bar(x + i * w, bt[f"{m}_MAE"], w, label=m)
    ax.set_xticks(x + w * (len(models) - 1) / 2)
    ax.set_xticklabels([f"{r.gt_range}\n(n={r.images})" for r in bt.itertuples()])
    ax.set_xlabel("ground-truth count"); ax.set_ylabel("MAE"); ax.set_title("Error by crowd size")
    ax.legend(); fig.tight_layout(); fig.savefig(out / "bucket_mae.png", dpi=150); plt.close(fig)

    fig, ax = plt.subplots(figsize=(8, 4.5))
    for name in gates:
        s = sw[sw["gate"] == name]
        ax.plot(s["T"], s["MAE"], marker="o", label=name)
    for m in models:
        ax.axhline(metrics(df[m], df["gt"])[0], ls="--", lw=1, label=f"{m} only")
    ax.set_xlabel("gate threshold T (CSRNet count)"); ax.set_ylabel("MAE"); ax.set_title("Gate threshold sweep")
    ax.legend(fontsize=8); fig.tight_layout(); fig.savefig(out / "gate_sweep.png", dpi=150); plt.close(fig)

    fig, axes = plt.subplots(1, len(models), figsize=(4.5 * len(models), 4.2))
    axes = np.atleast_1d(axes)
    lim = float(max(df["gt"].max(), *(df[m].max() for m in models)))
    for ax, m in zip(axes, models):
        ax.scatter(df["gt"], df[m], s=10, alpha=0.6)
        ax.plot([0, lim], [0, lim], "r--", lw=1)
        ax.set_title(m); ax.set_xlabel("ground truth"); ax.set_ylabel("predicted")
    fig.tight_layout(); fig.savefig(out / "scatter.png", dpi=150); plt.close(fig)

    # ---- summary.md
    md = [f"# Gate ablation: {a.name}", "", f"Images: {len(df)}", "",
          "## Single models", "", single.to_markdown(index=False), "",
          "## MAE by crowd size", "", bt.to_markdown(index=False), "",
          "## Gate (threshold swept on all data)", "",
          sw.drop(columns=["sparse_model", "dense_model"]).to_markdown(index=False), "",
          "## Gate with the threshold chosen by 5-fold cross-validation", "", cv.to_markdown(index=False), "",
          f"Oracle (best model per image, upper bound): MAE {oracle:.2f}", ""]
    (out / "summary.md").write_text("\n".join(md), encoding="utf-8")
    print("\n".join(md))
    print(f"\nSaved to {out}")


if __name__ == "__main__":
    main()
