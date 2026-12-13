"""Audio branch: a short WAV clip -> audio_risk (0.0 to 1.0).

Model: AST (Audio Spectrogram Transformer) fine-tuned on AudioSet, from Hugging Face. It knows 527 sound classes,
including Screaming, Shout, Yell, Gunshot, Explosion, Siren, Crowd. It is multi-label (each class is scored
independently with a sigmoid), so we do not train anything: we only decide which classes count as "dangerous"
and how much (RISK_WEIGHTS below). The weights are a first guess and must be checked on real clips.

audio_risk = max over classes of (weight * score). One clear scream is enough to raise it.
"""
import io
import logging
import math
import time
from typing import Dict, List, Optional, Tuple

import numpy as np

from .config import settings

log = logging.getLogger("safecrowd.audio")

TARGET_SR = 16000                      # AST expects 16 kHz mono

# AudioSet class name -> how dangerous it is for a crowd (0..1). First guess, to be tuned on real clips.
# Run `python -m app.audio --labels` to print the exact class names of the model and fix typos here.
RISK_WEIGHTS: Dict[str, float] = {
    "Screaming": 1.0,
    "Shout": 0.8,
    "Yell": 0.8,
    "Children shouting": 0.6,
    "Bellow": 0.6,
    "Battle cry": 0.6,
    "Crying, sobbing": 0.7,
    "Wail, moan": 0.5,
    "Gunshot, gunfire": 1.0,
    "Explosion": 1.0,
    "Siren": 0.6,
    "Alarm": 0.5,
    "Smash, crash": 0.5,
    "Crowd": 0.2,                      # a normal crowd murmur is expected, so it only adds a little
}


# --------------------------------------------------------------------------- decoding
def decode_wav(data: bytes) -> np.ndarray:
    """WAV bytes -> float32 mono samples in [-1, 1] at 16 kHz. Raises ValueError for anything that is not a WAV."""
    from scipy.io import wavfile
    from scipy.signal import resample_poly

    if not data:
        raise ValueError("Uploaded audio file is empty.")
    try:
        sr, x = wavfile.read(io.BytesIO(data))
    except Exception as exc:
        raise ValueError("The audio file is not a readable WAV file.") from exc

    if x.dtype == np.uint8:
        x = (x.astype(np.float32) - 128.0) / 128.0
    elif x.dtype == np.int16:
        x = x.astype(np.float32) / 32768.0
    elif x.dtype == np.int32:
        x = x.astype(np.float32) / 2147483648.0
    elif np.issubdtype(x.dtype, np.floating):
        x = x.astype(np.float32)
    else:
        raise ValueError(f"Unsupported WAV sample format: {x.dtype}.")

    if x.ndim == 2:
        x = x.mean(axis=1)
    if x.size < int(0.2 * sr):
        raise ValueError("The audio clip is too short (need at least 0.2 s).")
    if sr != TARGET_SR:
        g = math.gcd(int(sr), TARGET_SR)
        x = resample_poly(x, TARGET_SR // g, int(sr) // g).astype(np.float32)
    return np.clip(x, -1.0, 1.0)


# --------------------------------------------------------------------------- scoring
def compute_audio_risk(scores: Dict[str, float], top_k: int = 3) -> Tuple[float, List[dict]]:
    """scores: {class name: probability 0..1}. Returns (audio_risk, top_labels)."""
    risk = 0.0
    for name, w in RISK_WEIGHTS.items():
        risk = max(risk, w * float(scores.get(name, 0.0)))
    top = sorted(scores.items(), key=lambda kv: kv[1], reverse=True)[:top_k]
    return round(min(1.0, max(0.0, risk)), 3), [{"label": k, "score": round(float(v), 3)} for k, v in top]


class AudioClassifier:
    """Loads the Hugging Face AST model the first time it is used (about 350 MB download, once)."""

    def __init__(self, model_name: Optional[str] = None):
        self.model_name = model_name or settings.audio_model
        self._model = None
        self._extractor = None
        self._torch = None

    def _load(self):
        import torch
        from transformers import ASTFeatureExtractor, ASTForAudioClassification
        log.info("loading audio model %s ...", self.model_name)
        self._torch = torch
        self._extractor = ASTFeatureExtractor.from_pretrained(self.model_name)
        self._model = ASTForAudioClassification.from_pretrained(self.model_name).eval()

    def scores(self, samples: np.ndarray) -> Dict[str, float]:
        if self._model is None:
            self._load()
        inputs = self._extractor(samples, sampling_rate=TARGET_SR, return_tensors="pt")
        with self._torch.no_grad():
            logits = self._model(**inputs).logits[0]
        probs = self._torch.sigmoid(logits).tolist()            # multi-label: one sigmoid per class
        id2label = self._model.config.id2label
        return {id2label[i]: p for i, p in enumerate(probs)}

    def labels(self):
        if self._model is None:
            self._load()
        return list(self._model.config.id2label.values())


classifier = AudioClassifier()          # tests replace this with a fake


def score_wav(data: bytes) -> dict:
    t0 = time.perf_counter()
    samples = decode_wav(data)
    # AST works on about 10 s windows; our clips are 1 to 2 s and it pads them, which is fine.
    risk, top = compute_audio_risk(classifier.scores(samples))
    return {"audio_risk": risk, "top_labels": top,
            "inference_time_ms": round((time.perf_counter() - t0) * 1000, 1)}


if __name__ == "__main__":                       # python -m app.audio --labels   |   python -m app.audio clip.wav
    import json
    import sys
    if "--labels" in sys.argv:
        names = classifier.labels()
        print(len(names), "classes")
        for k in RISK_WEIGHTS:
            print(("OK       " if k in names else "NOT FOUND"), k)
    elif len(sys.argv) > 1:
        print(json.dumps(score_wav(open(sys.argv[1], "rb").read()), indent=2))
    else:
        print("usage: python -m app.audio --labels   or   python -m app.audio clip.wav")
