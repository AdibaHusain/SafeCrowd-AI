"""Run from ml-service/:   pytest tests/test_audio.py -q
Uses a fake classifier, so no model download is needed: it checks decoding, the risk formula and the endpoint."""
import io
import wave

import numpy as np
import pytest
from fastapi.testclient import TestClient

from app import audio as audio_branch
from app.main import app


def make_wav(seconds=1.5, sr=16000, channels=1, freq=440.0, width=2):
    t = np.arange(int(seconds * sr)) / sr
    x = (0.3 * np.sin(2 * np.pi * freq * t) * 32767).astype("<i2")
    if channels == 2:
        x = np.stack([x, x], axis=1).reshape(-1)
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(channels); w.setsampwidth(width); w.setframerate(sr); w.writeframes(x.tobytes())
    return buf.getvalue()


class Fake:
    def __init__(self, scores): self._s = scores
    def scores(self, samples): return self._s


@pytest.fixture()
def client():
    return TestClient(app)          # no `with`: start-up (loading the crowd models) is not needed here


def test_decode_resamples_and_mixes_down():
    x = audio_branch.decode_wav(make_wav(1.0, sr=44100, channels=2))
    assert x.dtype == np.float32 and x.ndim == 1
    assert abs(len(x) - 16000) <= 2


@pytest.mark.parametrize("data", [b"", b"not a wav", make_wav(0.05)])
def test_decode_rejects_bad_input(data):
    with pytest.raises(ValueError):
        audio_branch.decode_wav(data)


def test_risk_is_max_of_weighted_scores():
    risk, top = audio_branch.compute_audio_risk({"Screaming": 0.9, "Crowd": 0.8, "Speech": 0.95})
    assert risk == 0.9                                  # 1.0 * 0.9 beats 0.2 * 0.8
    assert top[0]["label"] == "Speech" and len(top) == 3


def test_calm_audio_gives_low_risk():
    risk, _ = audio_branch.compute_audio_risk({"Speech": 0.9, "Music": 0.7, "Crowd": 0.5})
    assert risk <= 0.2


def test_endpoint_contract(client, monkeypatch):
    monkeypatch.setattr(audio_branch, "classifier", Fake({"Screaming": 0.74, "Crowd": 0.52}))
    r = client.post("/infer/audio", files={"audio": ("a.wav", make_wav(), "audio/wav")})
    assert r.status_code == 200
    body = r.json()
    assert set(body) == {"audio_risk", "top_labels", "inference_time_ms"}
    assert body["audio_risk"] == pytest.approx(0.74)
    assert body["top_labels"][0] == {"label": "Screaming", "score": 0.74}


def test_endpoint_bad_file_is_400(client):
    r = client.post("/infer/audio", files={"audio": ("a.wav", b"junk", "audio/wav")})
    assert r.status_code == 400


def test_pipeline_accepts_optional_audio(monkeypatch):
    """/infer/pipeline with an audio clip fills audio_risk; a broken clip leaves it null and the frame still works."""
    import cv2
    ok, buf = cv2.imencode(".jpg", (np.random.default_rng(0).random((240, 320, 3)) * 255).astype("uint8"))
    monkeypatch.setattr(audio_branch, "classifier", Fake({"Screaming": 0.6}))
    with TestClient(app) as c:                      # loads the crowd models, so this one is slower
        r = c.post("/infer/pipeline", files={"frame": ("f.jpg", buf.tobytes(), "image/jpeg"),
                                             "audio": ("a.wav", make_wav(), "audio/wav")})
        assert r.status_code == 200 and r.json()["audio_risk"] == pytest.approx(0.6)
        r = c.post("/infer/pipeline", files={"frame": ("f.jpg", buf.tobytes(), "image/jpeg"),
                                             "audio": ("a.wav", b"junk", "audio/wav")})
        assert r.status_code == 200 and r.json()["audio_risk"] is None
