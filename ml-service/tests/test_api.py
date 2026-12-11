"""Run from ml-service/:   pytest -q
Uses a synthetic image, so it checks that everything loads and the contract is respected
(it does not check counting accuracy)."""
import cv2
import numpy as np
import pytest
from fastapi.testclient import TestClient

from app.config import settings
from app.main import app

CONTRACT_KEYS = {"model_used", "estimated_count", "density_map_available", "density_map_base64",
                 "boxes", "risk_score", "alert_level", "audio_risk", "inference_time_ms",
                 "smoothed_count", "trend_per_s", "seconds_to_critical", "early_warning", "zones"}


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:      # runs start-up -> loads models
        yield c


@pytest.fixture(scope="module")
def jpg_bytes():
    rng = np.random.default_rng(0)
    img = (rng.random((480, 640, 3)) * 255).astype("uint8")
    ok, buf = cv2.imencode(".jpg", img)
    assert ok
    return buf.tobytes()


def _post(client, path, data):
    return client.post(path, files={"frame": ("test.jpg", data, "image/jpeg")})


def test_health_all_models_loaded(client):
    body = client.get("/health").json()
    assert body["status"] == "ok"
    assert body["models"] == {"csrnet": True, "yolo": True, "p2pnet": True}, body["errors"]


@pytest.mark.parametrize("path", ["/infer/pipeline", "/infer/csrnet", "/infer/yolo", "/infer/p2pnet"])
def test_endpoints_follow_contract(client, jpg_bytes, path):
    r = _post(client, path, jpg_bytes)
    assert r.status_code == 200, r.text
    body = r.json()
    assert set(body) == CONTRACT_KEYS
    assert body["alert_level"] in {"normal", "watch", "warning", "critical"}
    assert 0.0 <= body["risk_score"] <= 1.0
    assert body["estimated_count"] >= 0


def test_not_an_image_returns_400(client):
    assert _post(client, "/infer/pipeline", b"this is not an image").status_code == 400


def test_empty_file_returns_400(client):
    assert _post(client, "/infer/pipeline", b"").status_code == 400


def test_gate_selects_model(client, jpg_bytes):
    old = settings.gate_threshold
    try:
        settings.gate_threshold = 0           # everything is "dense" -> P2PNet
        assert _post(client, "/infer/pipeline", jpg_bytes).json()["model_used"] == "p2pnet"
        settings.gate_threshold = 10 ** 9     # everything is "sparse" -> YOLO
        assert _post(client, "/infer/pipeline", jpg_bytes).json()["model_used"] == "yolo"
    finally:
        settings.gate_threshold = old


def test_session_id_enables_risk_engine(client, jpg_bytes):
    r = client.post("/infer/pipeline", files={"frame": ("t.jpg", jpg_bytes, "image/jpeg")}, data={"session_id": "pytest-s1"})
    assert r.status_code == 200, r.text
    b = r.json()
    assert b["smoothed_count"] is not None and b["early_warning"] is False
    assert b["zones"]["rows"] == 3 and b["zones"]["cols"] == 3
    assert client.delete("/risk/pytest-s1").status_code == 200


def test_without_session_id_is_stateless(client, jpg_bytes):
    b = _post(client, "/infer/pipeline", jpg_bytes).json()
    assert b["smoothed_count"] is None and b["early_warning"] is None
    assert b["zones"] is not None                      # zones need only the density map
