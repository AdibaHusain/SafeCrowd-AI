# Gate ablation: part_a_3models

Images: 182

## Single models

| model   |    MAE |   RMSE |
|:--------|-------:|-------:|
| csrnet  |  78.92 | 123.65 |
| p2pnet  |  57.25 |  96.03 |
| yolo    | 351.29 | 504.49 |

## MAE by crowd size

| gt_range   |   images |   csrnet_MAE |   p2pnet_MAE |   yolo_MAE | best   |
|:-----------|---------:|-------------:|-------------:|-----------:|:-------|
| 0-100      |        7 |         38.3 |         40   |       38.6 | csrnet |
| 100-200    |       36 |         39.1 |         17.9 |       76.4 | p2pnet |
| 200-400    |       72 |         57.5 |         44.3 |      197.9 | p2pnet |
| 400-800    |       41 |         79.1 |         60.9 |      441.8 | p2pnet |
| 800-max    |       26 |        204   |        146.2 |     1098   | p2pnet |

## Gate (threshold swept on all data)

| gate                          |   T |    MAE |   RMSE |   routed_to_sparse |
|:------------------------------|----:|-------:|-------:|-------------------:|
| CSRNet -> P2PNet              |  50 |  57.25 |  96.03 |                  0 |
| CSRNet -> P2PNet              |  75 |  57.8  |  96.18 |                  4 |
| CSRNet -> P2PNet              | 100 |  57.64 |  96.15 |                  7 |
| CSRNet -> P2PNet              | 150 |  59.07 |  97.28 |                 24 |
| CSRNet -> P2PNet              | 200 |  60.12 |  97.72 |                 47 |
| CSRNet -> P2PNet              | 250 |  62.8  |  98.68 |                 73 |
| CSRNet -> P2PNet              | 300 |  62.91 |  98.76 |                 87 |
| CSRNet -> P2PNet              | 400 |  64.69 | 100.38 |                110 |
| CSRNet -> P2PNet              | 500 |  69.03 | 105.68 |                136 |
| YOLO / P2PNet (full pipeline) |  50 |  57.25 |  96.03 |                  0 |
| YOLO / P2PNet (full pipeline) |  75 |  58.44 |  96.53 |                  4 |
| YOLO / P2PNet (full pipeline) | 100 |  58.84 |  96.7  |                  7 |
| YOLO / P2PNet (full pipeline) | 150 |  64.16 | 100.79 |                 24 |
| YOLO / P2PNet (full pipeline) | 200 |  76.41 | 112.64 |                 47 |
| YOLO / P2PNet (full pipeline) | 250 |  89.04 | 123.97 |                 73 |
| YOLO / P2PNet (full pipeline) | 300 | 101.15 | 136.15 |                 87 |
| YOLO / P2PNet (full pipeline) | 400 | 131.47 | 171.82 |                110 |
| YOLO / P2PNet (full pipeline) | 500 | 170.01 | 215.65 |                136 |
| YOLO / CSRNet                 |  50 |  78.92 | 123.65 |                  0 |
| YOLO / CSRNet                 |  75 |  79.56 | 123.93 |                  4 |
| YOLO / CSRNet                 | 100 |  80.12 | 124.08 |                  7 |
| YOLO / CSRNet                 | 150 |  84.01 | 126.43 |                 24 |
| YOLO / CSRNet                 | 200 |  95.21 | 135.75 |                 47 |
| YOLO / CSRNet                 | 250 | 105.16 | 144.64 |                 73 |
| YOLO / CSRNet                 | 300 | 117.16 | 155.16 |                 87 |
| YOLO / CSRNet                 | 400 | 145.7  | 186.38 |                110 |
| YOLO / CSRNet                 | 500 | 179.9  | 225.01 |                136 |

## Gate with the threshold chosen by 5-fold cross-validation

| gate                          |   cv_MAE |   cv_RMSE | T_per_fold           |
|:------------------------------|---------:|----------:|:---------------------|
| CSRNet -> P2PNet              |    57.25 |     96.03 | [50, 50, 50, 50, 50] |
| YOLO / P2PNet (full pipeline) |    57.25 |     96.03 | [50, 50, 50, 50, 50] |
| YOLO / CSRNet                 |    78.92 |    123.65 | [50, 50, 50, 50, 50] |

Oracle (best model per image, upper bound): MAE 45.17
