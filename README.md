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
- **Multimodal:** an audio branch (AST, pre-trained on AudioSet) scores a short sound clip for screams, shouts,
  gunshots and similar events and reports an `audio_risk`. It is shown next to the crowd risk on the dashboard and
  can optionally lift a `normal` level to `watch` (off by default, see [Audio branch](#audio-branch)).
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
| Backend | [`node-backend/`](node-backend) | Express, Socket.IO, MongoDB | Done |
| Capture client | [`capture-client/`](capture-client) | Browser (webcam / video upload) | Done |
| Dashboard | [`frontend/`](frontend) | React, Vite, Socket.IO, custom SVG charts | Done (demo mode and live mode) |
| Audio branch | [`ml-service/app/audio.py`](ml-service/app/audio.py), results in [`ml-training/audio/`](ml-training/audio) | AST (AudioSet), not retrained | Done (threshold tuned, fusion off by default) |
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
│   ├── api-contract.md        # Interfaces between all components
│   ├── deployment.md          # Deploying online without Docker
│   └── ablation.md            # Model and gate comparison
├── ml-training/
│   ├── csrnet_partA_v1/       # CSRNet: notebook, weights, results
│   ├── p2pnet/                # P2PNet: notebook, weights, results
│   ├── yolov9m/               # YOLOv9m: notebook, weights, detector wrapper, results
│   └── audio/                 # Audio branch: tuning results, ROC curve, clip sources
├── ml-service/                # FastAPI service: CSRNet + YOLOv9m + P2PNet pipeline
├── node-backend/              # REST API, Socket.IO, MongoDB
├── capture-client/            # Webcam / video frame capture
├── frontend/                  # React dashboard
└── docker-compose.yml         # Whole system with one command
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

**Option 1: Docker (one command).** Needs Docker Desktop and about 8 GB of free disk for the images.

```bash
cp .env.example .env               # then set JWT_SECRET to a long random value
docker compose up --build
docker compose run --rm backend npm run seed     # first time only: creates the demo logins
```

Open the dashboard at <http://localhost:8080>. The ML service takes a minute to load its three models; the first
audio clip also downloads the AST model (about 350 MB, kept in a Docker volume).

**Option 2: four terminals (no Docker).** Start the services in this order:

| # | What | Command (from the repository folder) |
|---|---|---|
| 1 | MongoDB | local `mongod`, or a MongoDB Atlas connection string in `node-backend/.env` |
| 2 | ML service | `cd ml-service`, activate the venv, `uvicorn app.main:app --port 8001` |
| 3 | Backend | `cd node-backend`, `cp .env.example .env` and edit it, `npm install`, `npm run seed` (first time), `npm start` |
| 4 | Dashboard | `cd frontend`, `cp .env.example .env`, `npm install`, `npm run dev`, open <http://localhost:5173> |

**Accounts.** On the login page choose **Create account** (name, email, password of at least 8 characters). New
accounts are always `operator`; an `admin` can only be created with `npm run seed`
(`SEED_*` values in `node-backend/.env.example`; change the default passwords before any real use). Sign-up can be
switched off with `ALLOW_SIGNUP=false` and is limited per IP address (`SIGNUP_LIMIT_PER_HOUR`).
**"Open the demo without a backend"** on the login page runs a simulated crowd, which is the safest way to show the
dashboard when the live system is not available.

In live mode choose a webcam or a video file, then optionally a sound source (microphone, or the sound of the
video file). On a CPU one frame takes several seconds, so use 1 frame per second or less. Tests:
`cd ml-service && python -m pytest -q` and `cd node-backend && npm test` (the backend tests wipe the database
named in `TEST_MONGO_URI`, so point it at a separate test database).

### Deployed setup (no Docker)

The project can run online with free services. Step-by-step instructions are in
[`docs/deployment.md`](docs/deployment.md).

| Part | Where | Note |
|---|---|---|
| Dashboard | Vercel (root directory `frontend`, variable `VITE_API_URL`) | `frontend/vercel.json` makes page refreshes work |
| Backend | Render web service (root directory `node-backend`) | the free plan sleeps after 15 minutes idle; the first request takes about a minute |
| Database | MongoDB Atlas | |
| ML service | the team laptop, exposed with `cloudflared tunnel --url http://localhost:8001 --protocol http2` | free hosts do not have enough memory for the three models; the tunnel address changes each time, so `ML_SERVICE_URL` on Render must be updated |

Without the ML service the dashboard still opens, you can sign in, and the demo mode works.

### Audio branch

`POST /infer/audio` scores a WAV clip with the AudioSet-trained AST model; `/infer/pipeline` accepts an optional
`audio` file next to the frame. The dashboard sends the last ~10 s of sound every few seconds. The model is used as
is; only the decision threshold was chosen, on a tune set, and measured once on a separate test set
(80 danger and 160 safe clips in each of the two sets, from ESC-50 plus extra Freesound, Wikimedia and SESA clips):

| Test set result | Value |
|---|---|
| AUC | 0.969 |
| Danger clips caught | 62 of 80 (recall 0.78) |
| False alarms on safe clips | 6 of 160 (precision 0.91) |

Full tables, mistakes, and the clip list with licences: [`ml-training/audio/`](ml-training/audio). Please read the
limitations there. In short: the sample is small, clips of one recording can appear in both sets, the chosen
threshold (0.015) leaves little margin, and most missed clips are glass breaking, which the risk weights do not
cover. Because of this `AUDIO_FUSION` is **off** by default, so audio is shown but never changes the alert level.

### Known limitations

- Alert thresholds (100 / 200 / 350 people) are fixed design values and are not tuned to a specific camera.
- The early-warning rule (a trend of the smoothed count) was checked on simulated ramps. Its lead time on real
  crowd video has not been measured yet.
- CPU inference is slow (several seconds per frame). A GPU is needed for real-time use.
- The dashboard has not been tested on phones or tablets.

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
| ML service | `POST /infer/audio` | Sound risk (0 to 1) for one WAV clip |
| Backend | `POST /api/auth/register`, `POST /api/auth/login` | Create an operator account, sign in |
| Backend | `POST /api/frames` | Submit a frame (and optional audio), store the reading, raise alerts |
| Backend | `GET /api/alerts` | Alert history |
| Backend | Socket.IO `reading:new`, `alert:new` | Live dashboard updates |

---

## Datasets

| Dataset | Used for |
|---|---|
| [ShanghaiTech Part A](https://github.com/desenzhou/ShanghaiTechDataset) | Training and evaluation of CSRNet and P2PNet |
| [WiderPerson](http://www.cbsr.ia.ac.cn/users/sfzhang/WiderPerson/) | Fine-tuning and evaluation of YOLOv9m |
| [ESC-50](https://github.com/karolpiczak/ESC-50) and Freesound, Wikimedia, SESA clips | Tuning and testing the audio threshold (list and licences in `ml-training/audio/clips_sources.csv`) |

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
- Gong, Chung and Glass, *AST: Audio Spectrogram Transformer*, Interspeech 2021 (audio branch, via Hugging Face
  `MIT/ast-finetuned-audioset-10-10-0.4593`).
- ShanghaiTech and WiderPerson dataset authors.

## License

This is an academic project. Third-party models, datasets, and libraries remain under their own licenses
(for example, Ultralytics is AGPL-3.0). Please check each license before any commercial use.
