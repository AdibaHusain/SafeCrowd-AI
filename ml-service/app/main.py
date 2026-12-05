import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from .pipeline import pipeline
from .schemas import InferenceResult
from .utils.image_utils import decode_image

logging.basicConfig(level=logging.INFO)


@asynccontextmanager
async def lifespan(app: FastAPI):
    pipeline.load()          # load all models once, at start-up
    yield


app = FastAPI(title="SafeCrowdAI ML Service", version="0.2.0", lifespan=lifespan)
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
def infer_pipeline(frame: UploadFile = File(...)):
    return _run(pipeline.run_pipeline, frame)


@app.post("/infer/csrnet", response_model=InferenceResult)
def infer_csrnet(frame: UploadFile = File(...)):
    return _run(pipeline.run_csrnet, frame)


@app.post("/infer/yolo", response_model=InferenceResult)
def infer_yolo(frame: UploadFile = File(...)):
    return _run(pipeline.run_yolo, frame)


@app.post("/infer/p2pnet", response_model=InferenceResult)
def infer_p2pnet(frame: UploadFile = File(...)):
    return _run(pipeline.run_p2pnet, frame)
