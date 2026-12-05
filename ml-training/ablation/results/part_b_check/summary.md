# Gate ablation: part_b_check

Images: 316

## Single models

| model   |   MAE |   RMSE |
|:--------|------:|-------:|
| csrnet  | 20.58 |  36.49 |
| p2pnet  | 22.16 |  34.05 |
| yolo    | 54.81 |  95.27 |

## MAE by crowd size

| gt_range   |   images |   csrnet_MAE |   p2pnet_MAE |   yolo_MAE | best   |
|:-----------|---------:|-------------:|-------------:|-----------:|:-------|
| 0-100      |      169 |         16   |          7.6 |        9.2 | p2pnet |
| 100-200    |       97 |         18.7 |         25.5 |       61.1 | csrnet |
| 200-400    |       41 |         34.1 |         53.5 |      155.8 | csrnet |
| 400-800    |        9 |         65.3 |        116.4 |      383.7 | csrnet |

## Gate (threshold swept on all data)

| gate                          |   T |   MAE |   RMSE |   routed_to_sparse |
|:------------------------------|----:|------:|-------:|-------------------:|
| CSRNet -> P2PNet              |  50 | 22.91 |  34.3  |                 48 |
| CSRNet -> P2PNet              |  75 | 23.83 |  34.77 |                106 |
| CSRNet -> P2PNet              | 100 | 24.63 |  35.46 |                163 |
| CSRNet -> P2PNet              | 150 | 24.22 |  35.32 |                230 |
| CSRNet -> P2PNet              | 200 | 22.77 |  34.43 |                271 |
| CSRNet -> P2PNet              | 250 | 21.57 |  33.37 |                297 |
| CSRNet -> P2PNet              | 300 | 20.9  |  32.44 |                304 |
| CSRNet -> P2PNet              | 400 | 20.36 |  30.79 |                309 |
| CSRNet -> P2PNet              | 500 | 20.58 |  36.49 |                316 |
| YOLO / P2PNet (full pipeline) |  50 | 22.39 |  34.11 |                 48 |
| YOLO / P2PNet (full pipeline) |  75 | 22.25 |  34.15 |                106 |
| YOLO / P2PNet (full pipeline) | 100 | 23.39 |  35    |                163 |
| YOLO / P2PNet (full pipeline) | 150 | 28.7  |  41.27 |                230 |
| YOLO / P2PNet (full pipeline) | 200 | 36.07 |  51.85 |                271 |
| YOLO / P2PNet (full pipeline) | 250 | 43.09 |  64.24 |                297 |
| YOLO / P2PNet (full pipeline) | 300 | 46.1  |  70.01 |                304 |
| YOLO / P2PNet (full pipeline) | 400 | 49.52 |  79.73 |                309 |
| YOLO / P2PNet (full pipeline) | 500 | 54.81 |  95.27 |                316 |
| YOLO / CSRNet                 |  50 | 20.06 |  36.31 |                 48 |
| YOLO / CSRNet                 |  75 | 19    |  35.9  |                106 |
| YOLO / CSRNet                 | 100 | 19.34 |  36.05 |                163 |
| YOLO / CSRNet                 | 150 | 25.06 |  42.28 |                230 |
| YOLO / CSRNet                 | 200 | 33.88 |  53.24 |                271 |
| YOLO / CSRNet                 | 250 | 42.1  |  65.91 |                297 |
| YOLO / CSRNet                 | 300 | 45.78 |  71.97 |                304 |
| YOLO / CSRNet                 | 400 | 49.74 |  82.1  |                309 |
| YOLO / CSRNet                 | 500 | 54.81 |  95.27 |                316 |

## Gate with the threshold chosen by 5-fold cross-validation

| gate                          |   cv_MAE |   cv_RMSE | T_per_fold                |
|:------------------------------|---------:|----------:|:--------------------------|
| CSRNet -> P2PNet              |    21.27 |     37.87 | [400, 400, 400, 400, 500] |
| YOLO / P2PNet (full pipeline) |    22.25 |     34.15 | [75, 75, 75, 75, 75]      |
| YOLO / CSRNet                 |    19    |     35.9  | [75, 75, 75, 75, 75]      |

Oracle (best model per image, upper bound): MAE 12.43
