<div align="center">

# SafeCrowd-AI

**Real-time crowd counting and early stampede-risk warning with a density-gated, multi-model AI pipeline**

![Python](https://img.shields.io/badge/Python-3.10%2B-3776AB?logo=python&logoColor=white)
![PyTorch](https://img.shields.io/badge/PyTorch-EE4C2C?logo=pytorch&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-339933?logo=nodedotjs&logoColor=white)
![React](https://img.shields.io/badge/React-61DAFB?logo=react&logoColor=black)
![Status](https://img.shields.io/badge/status-in%20development-orange)


</div>

---

## Overview

Crowd disasters rarely happen without warning: density builds up, movement slows, and panic follows.
Most counting systems only report *how many people* are in a frame, and no single model is good at every
crowd size. Detectors work well in sparse scenes but break down in dense crowds, while density-estimation
networks handle dense crowds but cannot localise individuals.

**SafeCrowd-AI** combines three complementary models behind a **density gate**. A fast network first
estimates how crowded the scene is. The system then routes the frame to the model best suited for it, and
turns the count into a risk score and an alert level that operators can act on.

### Key ideas

- **Density-gated pipeline:** CSRNet measures density on every frame. Sparse scenes go to **YOLOv9m**
  (person boxes), dense scenes go to **P2PNet** (point-level verification).
- **Risk and early warning:** counts are converted into a risk score and four alert levels
  (`normal`, `watch`, `warning`, `critical`). The design target is to flag rising density *before* it
  becomes critical, using the trend of the count over time.
- **Multimodal (planned):** an audio branch (scream and shout detection) will contribute an `audio_risk`
  signal to the same risk score.
- **Production-style architecture:** a FastAPI ML service, a Node.js backend with live Socket.IO events,
  and a React dashboard, connected by a versioned [API contract](docs/api-contract.md).

---

## System architecture

```mermaid
flowchart LR
    A["Capture client<br/>webcam / video"] -->|frames| B["Node.js backend<br/>Express + Socket.IO"]
    B -->|frame| C["ML service<br/>FastAPI"]
    C -->|JSON result| B
    B --> D[("MongoDB<br/>sessions, readings, alerts")]
    B -->|REST + live events| E["React dashboard"]

    subgraph G["Density-gated pipeline"]
        direction TB
        C1["CSRNet<br/>density estimate"] --> Q{"count below gate?"}
        Q -->|"sparse"| C2["YOLOv9m<br/>person boxes"]
        Q -->|"dense"| C3["P2PNet<br/>dense verification"]
    end
    C --- G
```

| Component | Folder | Technology | Status |
|---|---|---|---|
| ML training and evaluation | [`ml-training/`](ml-training) | PyTorch, Ultralytics, Kaggle notebooks | Done |
| ML service | [`ml-service/`](ml-service) | FastAPI, PyTorch | Done |
| Backend | [`node-backend/`](node-backend) | Express, Socket.IO, MongoDB | Done (core) |
| Capture client | [`capture-client/`](capture-client) | Browser (webcam / video upload) | Done |
| Dashboard | [`frontend/`](frontend) | React, Vite, Tailwind | Planned |
| Audio branch | [`ml-training/audio/`](ml-training/audio) | PANNs | Planned |
| Documentation | [`docs/`](docs) | Markdown | Ongoing |

---

## Models and results

All counting models are evaluated on the **ShanghaiTech Part A test set (182 images)**. The detector is
evaluated on a **WiderPerson hold-out set** with detection metrics.

| Model | Role in pipeline | Dataset | Result |
|---|---|---|---|
| **CSRNet** | Fast density estimation, runs on every frame (the gate) | ShanghaiTech Part A | MAE **78.92**, RMSE **123.65** |
| **P2PNet** | Dense-scene verification | ShanghaiTech Part A | MAE **62.85** (training-time evaluation), **57.25** through the ML service pipeline |
| **YOLOv9m** | Sparse-scene person detection with boxes | WiderPerson (hold-out, 500 images) | mAP50 **0.793**, mAP50-95 **0.493**, precision 0.814, recall 0.682 |

> **Notes**
> - CSRNet's best epoch (233 of 300) was selected on the test set, so its MAE is slightly optimistic. A cleaner
>   protocol (a held-out validation split) is planned.
> - P2PNet: 62.85 comes from the training-time offline evaluation, 57.25 from the service pipeline (same weights, the
>   difference is preprocessing). Service-pipeline numbers are used for the model comparison.
> - YOLO is measured with mAP above. A common count-based comparison of all models and of the gate (accuracy, speed,
>   boxes; Part A and cross-dataset Part B) is in [`docs/ablation.md`](docs/ablation.md).
> - YOLO numbers use the recommended inference settings (conf 0.25, NMS IoU 0.7, max_det 1000).

<details>
<summary><b>Result plots</b></summary>

| CSRNet: predicted vs ground truth | CSRNet: validation MAE |
|---|---|
| <img src="ml-training/csrnet_partA_v1/results/pred_vs_gt.png" width="420"> | <img src="ml-training/csrnet_partA_v1/results/mae_curve.png" width="420"> |

| P2PNet: predicted vs ground truth | P2PNet: error distribution |
|---|---|
| <img src="ml-training/p2pnet/results/05_GT_vs_Pred_Scatter.png" width="420"> | <img src="ml-training/p2pnet/results/03_Error_Distribution.png" width="420"> |

| YOLOv9m: training curves | YOLOv9m: confusion matrix |
|---|---|
| <img src="ml-training/yolov9m/results_v2/results.png" width="420"> | <img src="ml-training/yolov9m/results_v2/confusion_matrix.png" width="420"> |

</details>

Each model has its own documentation and artifacts:
[`csrnet_partA_v1`](ml-training/csrnet_partA_v1) ·
[`p2pnet`](ml-training/p2pnet) ·
[`yolov9m`](ml-training/yolov9m)

---

## Repository structure

```
SafeCrowd-AI/
├── docs/
│   └── api-contract.md        # Interfaces between all components (v0.2)
├── ml-training/
│   ├── csrnet_partA_v1/       # CSRNet: notebook, weights, results
│   ├── p2pnet/                # P2PNet: notebook, weights, results
│   ├── yolov9m/               # YOLOv9m: notebook, weights, detector wrapper, results
│   └── audio/                 # Audio branch (planned)
├── ml-service/                # FastAPI service: CSRNet + YOLOv9m + P2PNet pipeline
├── node-backend/              # REST API, Socket.IO, MongoDB
├── capture-client/            # Webcam / video frame capture
└── frontend/                  # React dashboard
```

---

## Getting started

### Prerequisites

- Python 3.10 or 3.11
- Node.js 18+ and MongoDB (for the backend)
- A GPU is optional. The ML service runs on CPU, but P2PNet is noticeably slower there.

### Run the ML service

```bash
git clone https://github.com/AdibaHusain/SafeCrowd-AI.git
cd SafeCrowd-AI/ml-service

python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt

uvicorn app.main:app --port 8001
```

Open <http://localhost:8001/docs> for the interactive API, and <http://localhost:8001/health> to confirm that
all three models are loaded. Model weights are read from `ml-training/` in this repository.

Quick test:

```bash
curl -F "frame=@crowd.jpg" http://localhost:8001/infer/pipeline
```

Example response (abridged):

```json
{
  "model_used": "p2pnet",
  "estimated_count": 412.0,
  "density_map_available": true,
  "risk_score": 1.0,
  "alert_level": "critical",
  "inference_time_ms": 1840.2
}
```

### Run the full system

Start the services in this order: ML service (port 8001), Node backend (port 5000), dashboard (port 5173).
The backend reads the ML service address from `ML_SERVICE_URL` in its `.env` file. Detailed setup for the backend,
capture client, and dashboard will be added to their folders as they are completed.

---

## API

All components communicate through a documented, versioned interface. The full specification (ML service
endpoints, backend REST API, Socket.IO events, data model, and error conventions) is in
**[`docs/api-contract.md`](docs/api-contract.md)**.

| Service | Endpoint | Purpose |
|---|---|---|
| ML service | `POST /infer/pipeline` | Density-gated count, risk score, and alert level for one frame |
| ML service | `POST /infer/csrnet`, `/infer/yolo`, `/infer/p2pnet` | Run a single model |
| ML service | `GET /health` | Loaded models and device |
| Backend | `POST /api/frames` | Submit a frame, store the reading, raise alerts |
| Backend | `GET /api/alerts` | Alert history |
| Backend | Socket.IO `reading:new`, `alert:new` | Live dashboard updates |

---

## Datasets

| Dataset | Used for |
|---|---|
| [ShanghaiTech Part A](https://github.com/desenzhou/ShanghaiTechDataset) | Training and evaluation of CSRNet and P2PNet |
| [WiderPerson](http://www.cbsr.ia.ac.cn/users/sfzhang/WiderPerson/) | Fine-tuning and evaluation of YOLOv9m |

Datasets are not stored in this repository. The training notebooks in `ml-training/` document how they were
prepared (Kaggle environment).

---

## Acknowledgements

- [P2PNet](https://github.com/TencentYoutuResearch/CrowdCounting-P2PNet) by Tencent Youtu Lab (model code is
  vendored in the ML service under its original license).
- CSRNet: Li, Zhang, and Chen, *CSRNet: Dilated Convolutional Neural Networks for Understanding the Highly
  Congested Scenes*, CVPR 2018.
- Song et al., *Rethinking Counting and Localization in Crowds: A Purely Point-Based Framework*, ICCV 2021 (P2PNet).
- [YOLOv9](https://github.com/WongKinYiu/yolov9) and [Ultralytics](https://github.com/ultralytics/ultralytics).
- ShanghaiTech and WiderPerson dataset authors.

## License

This is an academic project. Third-party models, datasets, and libraries remain under their own licenses
(for example, Ultralytics is AGPL-3.0). Please check each license before any commercial use.
