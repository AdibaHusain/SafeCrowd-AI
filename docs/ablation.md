# Gate ablation

This document compares CSRNet, YOLOv9m and P2PNet on ShanghaiTech and evaluates the CSRNet-driven crowd-size gate used in the ML service. All numbers come from `ml-training/ablation/` (`eval_counts_all_models.py` for inference, `gate_ablation.py` for the analysis).

## Setup

- **Part A test** (182 images, dense scenes): the dataset CSRNet and P2PNet were trained on (in-domain).
- **Part B test** (316 images, sparse scenes): CSRNet and P2PNet were trained only on Part A, so Part B is a cross-dataset evaluation ("evaluated on Part B without training on it").
- All three models ran on the same images through the service pipeline (same preprocessing, `MAX_SIDE` applied as in the service), on a Kaggle T4 GPU. The first call of each model is excluded from timing.
- **Gate:** CSRNet's count decides the route. Below threshold `T` the "sparse" model's count is used, otherwise the "dense" model's. In `X / Y`, X is the sparse model and Y the dense one.
- **Threshold choice:** 5-fold cross-validation (`cv_MAE`), not the threshold swept on the same data it is scored on.

## Results

### Single models

| Model | Part A MAE | Part A RMSE | Part B MAE | Part B RMSE | ms/img (A) | ms/img (B) | Boxes |
|---|---:|---:|---:|---:|---:|---:|:--:|
| CSRNet | 78.92 | 123.65 | 20.58 | 36.49 | 165.1 | 264.2 | No |
| P2PNet | **57.25** | 96.03 | 22.16 | **34.05** | 161.2 | 274.9 | No |
| YOLOv9m | 351.29 | 504.49 | 54.81 | 95.27 | **50.6** | **30.4** | **Yes** |

### MAE by crowd size

Part A (in-domain):

| GT count | Images | CSRNet | P2PNet | YOLO | Best |
|---|---:|---:|---:|---:|---|
| 0-100 | 7 | 38.3 | 40.0 | 38.6 | CSRNet |
| 100-200 | 36 | 39.1 | 17.9 | 76.4 | P2PNet |
| 200-400 | 72 | 57.5 | 44.3 | 197.9 | P2PNet |
| 400-800 | 41 | 79.1 | 60.9 | 441.8 | P2PNet |
| 800+ | 26 | 204.0 | 146.2 | 1098.0 | P2PNet |

Part B (cross-dataset):

| GT count | Images | CSRNet | P2PNet | YOLO | Best |
|---|---:|---:|---:|---:|---|
| 0-100 | 169 | 16.0 | 7.6 | 9.2 | P2PNet |
| 100-200 | 97 | 18.7 | 25.5 | 61.1 | CSRNet |
| 200-400 | 41 | 34.1 | 53.5 | 155.8 | CSRNet |
| 400-800 | 9 | 65.3 | 116.4 | 383.7 | CSRNet |

### Gates (threshold chosen by 5-fold cross-validation)

| Gate | Part A cv_MAE | Part B cv_MAE |
|---|---:|---:|
| CSRNet -> P2PNet | 57.25 (T=50, never routes to CSRNet) | 21.27 |
| YOLO / P2PNet | 57.25 (T=50, never routes to YOLO) | 22.25 |
| YOLO / CSRNet | 78.92 (T=50, never routes to YOLO) | **19.00** (T=75 in every fold) |
| *Best single model* | *57.25 (P2PNet)* | *20.58 (CSRNet)* |
| *Oracle (best model per image)* | *45.17* | *12.43* |

Plots: `ml-training/ablation/results/part_a_3models/` and `results/part_b/` (`bucket_mae.png`, `gate_sweep.png`, `scatter.png`).

## Findings

1. **In-domain (Part A), the gate does not improve accuracy.** P2PNet is the best model in every crowd-size bucket except the 7-image 0-100 bucket, and cross-validation picks a threshold that never routes away from it. P2PNet alone (MAE 57.25) is the best option.
2. **CSRNet is not a cheap gate.** CSRNet and P2PNet cost about the same per image (165 vs 161 ms on Part A, 264 vs 275 ms on Part B). Running CSRNet first and then P2PNet for dense scenes costs more than running P2PNet alone, so with this design the gate does not save latency. YOLO is 3-9x faster (30-51 ms).
3. **Cross-dataset (Part B), the best model depends on crowd size.** For scenes under 100 people P2PNet (7.6) and YOLO (9.2) are about twice as accurate as CSRNet (16.0). Above 100 people CSRNet is best. The only gate that beats the best single model is `YOLO / CSRNet` at T=75: cv_MAE 19.00 vs 20.58 for CSRNet alone (about 8% lower). `CSRNet -> P2PNet` and `YOLO / P2PNet` give no gain.
4. **YOLO is poor on dense scenes and competitive on sparse ones.** MAE is 351 on Part A and 55 on Part B, but only 9.2 on Part B scenes under 100 people. It is also the only model that returns person boxes and the fastest, so its value is sparse scenes, boxes and latency, not overall accuracy.
5. **There is room for a better routing signal.** The oracle (12.43 on Part B, 45.17 on Part A) is far below every gate, so a better signal than CSRNet's count could help.

## Limitations

- Part B results are cross-dataset (models trained on Part A only). The Part B optimum (`T=75`, `YOLO / CSRNet`) should not be assumed to transfer to other scenes.
- Some buckets are small: Part A 0-100 has 7 images, Part B 400-800 has 9. No significance test was run on the 8% gate improvement.
- P2PNet's Part A MAE is 62.85 in the training-time evaluation (original image size, saved predictions in ml-training/p2pnet/results/) and 57.25 through the service pipeline (images resized to multiples of 128, as in the official run_test.py). The weights are the same; the difference comes from preprocessing. CSRNet is identical in both (78.92). Numbers in this document are the service-pipeline numbers.
- Timings are for a single Kaggle GPU (T4) and batch size 1, and vary with image size (Part B images give higher CSRNet/P2PNet latency).

## Decision

- Keep **P2PNet as the default counter**. Do not change `GATE_THRESHOLD` based on this ablation.
- The gate's justification is **boxes and latency on sparse scenes** (YOLO), not accuracy. For these results, `YOLO / CSRNet` at `T=75` is the only gate that helps, and only on sparse scenes.
- Follow-ups worth testing before changing the service: a gate with P2PNet for sparse and CSRNet for dense scenes (suggested by the Part B bucket table), and a gate driven by YOLO's own count, which would avoid running CSRNet just to decide.

## Reproduce

```
python ml-training/ablation/eval_counts_all_models.py --images <part_X_final>/test_data/images --gt <part_X_final>/test_data/ground_truth --out ml-training/ablation/results/part_x_counts.csv
python ml-training/ablation/gate_ablation.py --merged ml-training/ablation/results/part_a_counts.csv --name part_a_3models
python ml-training/ablation/gate_ablation.py --merged ml-training/ablation/results/part_b_counts.csv --name part_b
```
