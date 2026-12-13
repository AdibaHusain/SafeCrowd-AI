import logging
from typing import Optional
from contextlib import asynccontextmanager

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from . import audio as audio_branch
from .config import settings
from .pipeline import pipeline
from .schemas import AudioResult, InferenceResult
from .utils.image_utils import decode_image

logging.basicConfig(level=logging.INFO)


@asynccontextmanager
async def lifespan(app: FastAPI):
    pipeline.load()          # load all models once, at start-up
    yield


app = FastAPI(title="SafeCrowdAI ML Service", version="0.3.0", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])


def _read_image(frame: UploadFile):
    data = frame.file.read()
    if not data:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    try:
        return decode_image(data)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


def _run(fn, frame: UploadFile):
    rgb = _read_image(frame)
    try:
        return fn(rgb)
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Inference failed: {exc}") from exc


# NOTE: these are plain `def` (not `async def`) on purpose: FastAPI runs them in a thread pool,
# so heavy torch calls do not block the server.

@app.get("/health")
def health():
    return {"status": "ok", "service": "SafeCrowdAI ML Service",
            "models": pipeline.status(), "device": pipeline.device, "errors": pipeline.errors}


@app.post("/infer/pipeline", response_model=InferenceResult)
def infer_pipeline(frame: UploadFile = File(...), session_id: Optional[str] = Form(None),
                   audio: Optional[UploadFile] = File(None)):
    # With a session_id the risk engine keeps smoothing/trend per session. Without it, the result is stateless.
    sid = (session_id or "").strip() or None
    result = _run(lambda rgb: pipeline.run_pipeline(rgb, sid), frame)
    if audio is not None:
        # The audio clip is optional and must never break the frame result: on any problem audio_risk stays null.
        try:
            result["audio_risk"] = audio_branch.score_wav(audio.file.read())["audio_risk"]
        except Exception as exc:
            logging.getLogger("safecrowd.audio").warning("audio skipped: %s", exc)
        if (settings.audio_fusion and result.get("audio_risk") is not None
                and result["audio_risk"] >= settings.audio_fusion_at and result["alert_level"] == "normal"):
            result["alert_level"] = "watch"
    return result


@app.post("/infer/audio", response_model=AudioResult)
def infer_audio(audio: UploadFile = File(...)):
    """A short WAV clip (1 to 2 s) -> audio_risk and the top sound labels."""
    try:
        return audio_branch.score_wav(audio.file.read())
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Audio inference failed: {exc}") from exc


@app.delete("/risk/{session_id}")
def reset_risk(session_id: str):
    """Forget the risk state of one session (call when a session ends). Idle sessions expire by themselves."""
    pipeline.risk.reset(session_id)
    return {"status": "ok"}


@app.post("/infer/csrnet", response_model=InferenceResult)
def infer_csrnet(frame: UploadFile = File(...)):
    return _run(pipeline.run_csrnet, frame)


@app.post("/infer/yolo", response_model=InferenceResult)
def infer_yolo(frame: UploadFile = File(...)):
    return _run(pipeline.run_yolo, frame)


@app.post("/infer/p2pnet", response_model=InferenceResult)
def infer_p2pnet(frame: UploadFile = File(...)):
    return _run(pipeline.run_p2pnet, frame)
