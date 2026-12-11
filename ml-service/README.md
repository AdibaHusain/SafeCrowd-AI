# ml-service

FastAPI service that runs the SafeCrowd-AI models and returns the JSON defined in `docs/api-contract.md` (v0.2).

Pipeline: CSRNet runs on every frame. Count below `GATE_THRESHOLD` -> YOLOv9m (sparse scene, gives boxes);
otherwise -> P2PNet (dense scene).

## Run

```
cd ml-service
python -m venv .venv
.venv\Scripts\activate            # Windows      (Linux/Mac: source .venv/bin/activate)
pip install -r requirements.txt
uvicorn app.main:app --port 8001
```
Open http://localhost:8001/docs and try `POST /infer/pipeline` with a crowd image.
Open http://localhost:8001/health : `models` must show `true` for csrnet, yolo and p2pnet.

Weights are read from `ml-training/` in this repo (see `app/config.py`). Override with env vars if needed
(`.env.example`).

## Endpoints
| Method | Path | Notes |
|---|---|---|
| GET | `/health` | models loaded, device, load errors |
| POST | `/infer/pipeline` | gated result, field `frame` = image |
| POST | `/infer/csrnet`, `/infer/yolo`, `/infer/p2pnet` | single model |

## Tests
```
pytest -q
```
(synthetic image; checks loading + contract, not accuracy)

## Notes
- `app/models/p2pnet_lib/` is the official P2PNet model code (Tencent, see its LICENSE), patched for modern PyTorch.
- CSRNet output sum = people count (no division by 64).
- `app/risk.py` is a temporary count-threshold risk function; the real risk engine comes in Phase 2.
- If a model fails to load, the service still starts; `/health` shows why and the pipeline falls back to the CSRNet count.

## Risk engine (contract v0.3)

`POST /infer/pipeline` accepts an optional form field `session_id`. With it, `app/risk_engine.py` keeps state per session:
EMA-smoothed count, trend (people per second), `seconds_to_critical`, `early_warning`, and hysteresis on the alert level.
Without it the call is stateless (plain count thresholds). `zones` (3x3 grid from the density map) is always returned by
the pipeline endpoint. `DELETE /risk/{session_id}` forgets a session; idle sessions expire after 10 minutes.
All thresholds and time constants are environment variables (see `app/config.py`).
Unit tests with fake sequences: `pytest tests/test_risk_engine.py -q`.
