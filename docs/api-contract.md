# SafeCrowd-AI: API Contract

| | |
|---|---|
| **Version** | 0.3 |
| **Status** | Draft for implementation |
| **Maintainer** | Adiba Husain (Team Lead) |
| **Applies to** | `ml-service`, `node-backend`, `capture-client`, `frontend` |

## 1. Purpose

This document defines the interfaces between the components of SafeCrowd-AI. Each component is
developed independently, so every request and response described here is binding. A component that
follows this contract can be built, tested, and replaced (for example, a mock service substituted for the
real one) without changes to the other components.

Any change to this document must be agreed with the maintainer and recorded in the changelog (Section 9).

## 2. System Overview

```
capture-client ──frames──▶ node-backend ──frame──▶ ml-service
  (webcam / video)             │   ◀── JSON result ──┘
                               ├──▶ MongoDB (sessions, readings, alerts)
                               └──▶ frontend (REST + Socket.IO)
```

| Component | Technology | Default port |
|---|---|---|
| `ml-service` | FastAPI (Python) | 8001 |
| `node-backend` | Express, Socket.IO, MongoDB | 5000 |
| `frontend` | React (Vite) | 5173 |

For development, `ml-service/mock_server.py` implements the same ML interface with simulated data.
Switching from the mock to the real service requires changing only `ML_SERVICE_URL` in the backend `.env`.

## 3. Conventions

- All request and response bodies are JSON, except image and audio uploads, which use `multipart/form-data`.
- Field names use `snake_case` in the ML service and in the payloads forwarded by the backend.
- Timestamps are ISO 8601 in UTC (for example `2026-11-29T10:30:00Z`).
- Counts (`estimated_count`) are floating-point estimates, not exact integers.
- Image uploads accept JPEG and PNG.
- Errors are returned with an HTTP status code and a body of the form `{ "detail": "<message>" }`.

### 3.1 Alert levels

| `alert_level` | Meaning | Initial count threshold* |
|---|---|---|
| `normal` | No concern | below 100 |
| `watch` | Crowd is building | 100 to 199 |
| `warning` | Elevated risk | 200 to 349 |
| `critical` | Immediate attention required | 350 and above |

\* Initial values only. Final thresholds will be tuned during evaluation and may be configured per scene.
`risk_score` is a value from 0.0 (safe) to 1.0 (highest risk).

## 4. ML Service API (`ml-service`, port 8001)

### 4.1 `GET /health`

Reports service status and which models are loaded.

Response `200`:
```json
{
  "status": "ok",
  "service": "SafeCrowdAI ML Service",
  "models": { "csrnet": true, "yolo": true, "p2pnet": true }
}
```

### 4.2 `POST /infer/pipeline`

Runs the density-gated pipeline on one frame. CSRNet estimates density first; a sparse scene is then
processed by YOLOv9m (person boxes), and a dense scene by P2PNet (dense verification).

Request: `multipart/form-data`

| Field | Type | Required | Description |
|---|---|---|---|
| `frame` | file | yes | A JPEG or PNG image |
| `session_id` | string | no | Identifies the camera/video session. When present, the risk engine smooths the count and tracks the trend per session (Section 4.2.1). When absent, `risk_score` and `alert_level` come from plain count thresholds |

Response `200`:
```json
{
  "model_used": "yolo",
  "estimated_count": 142.6,
  "density_map_available": true,
  "density_map_base64": "<base64-encoded PNG>",
  "boxes": [
    { "x1": 10.0, "y1": 20.0, "x2": 40.0, "y2": 90.0, "confidence": 0.91 }
  ],
  "risk_score": 0.36,
  "alert_level": "watch",
  "audio_risk": null,
  "inference_time_ms": 85.3,
  "smoothed_count": 138.4,
  "trend_per_s": 2.1,
  "seconds_to_critical": 101.0,
  "early_warning": false,
  "zones": {
    "rows": 3, "cols": 3,
    "counts": [[40.1, 12.0, 3.0], [20.4, 30.2, 5.0], [10.0, 8.9, 13.0]],
    "levels": [["watch", "normal", "normal"], ["normal", "normal", "normal"], ["normal", "normal", "normal"]],
    "hotspot": { "row": 0, "col": 0, "count": 40.1, "share": 0.281 }
  }
}
```

| Field | Type | Description |
|---|---|---|
| `model_used` | string | Model that produced the final count: `csrnet`, `yolo`, or `p2pnet` |
| `estimated_count` | number | Estimated number of people in the frame |
| `density_map_available` | boolean | `true` when `density_map_base64` is present |
| `density_map_base64` | string or null | Density heatmap as a base64-encoded PNG |
| `boxes` | array or null | Person bounding boxes (see below). Populated only when `model_used` is `yolo`; otherwise an empty array or `null` |
| `risk_score` | number | Risk value from 0.0 to 1.0 |
| `alert_level` | string | One of the levels in Section 3.1 |
| `audio_risk` | number or null | Audio risk (0.0 to 1.0) when audio analysis is available; otherwise `null` |
| `inference_time_ms` | number | Processing time inside the ML service, in milliseconds |
| `smoothed_count` | number or null | EMA-smoothed count of the session. `null` without `session_id` |
| `trend_per_s` | number or null | Slope of the smoothed count in people per second (positive = growing). `null` until enough frames |
| `seconds_to_critical` | number or null | Predicted seconds until the critical threshold at the current trend. `0` = already critical, `null` = not growing or unknown |
| `early_warning` | boolean or null | `true` when critical is predicted within 30 s. Raises `alert_level` to at least `warning` |
| `zones` | object or null | Per-zone counts and levels on a rows x cols grid, plus the busiest zone (`hotspot`). `null` if no density map |

### 4.2.1 Risk engine

`risk_score` and `alert_level` of `/infer/pipeline` are computed per session: the count is smoothed (EMA), the alert level
rises at once but falls only when the count is clearly below the threshold (10 % hysteresis), and a rising trend that
will reach the critical threshold within 30 s raises the level to at least `warning` (`early_warning`). `DELETE /risk/{session_id}`
forgets a session; idle sessions expire after 10 minutes. The single-model endpoints stay stateless and return `null` for the new fields.
The backend sends its own `sessionId` as `session_id`.

Bounding box object:

| Field | Type | Description |
|---|---|---|
| `x1`, `y1` | number | Top-left corner, in pixels of the submitted image |
| `x2`, `y2` | number | Bottom-right corner, in pixels of the submitted image |
| `confidence` | number | Detection confidence from 0.0 to 1.0 |

Errors: `400` (missing or undecodable image), `500` (inference failure).

### 4.3 Single-model endpoints

For debugging and for the model-comparison view, each model can be called directly.

| Method | Path | Request | Response |
|---|---|---|---|
| POST | `/infer/csrnet` | `frame` (image) | Same schema as 4.2, `model_used` is `csrnet` |
| POST | `/infer/yolo` | `frame` (image) | Same schema as 4.2, `model_used` is `yolo` |
| POST | `/infer/p2pnet` | `frame` (image) | Same schema as 4.2, `model_used` is `p2pnet` |

### 4.4 `POST /infer/audio` (optional, introduced in v0.2)

Classifies a short audio clip for risk-related sounds (for example screaming or shouting).

Request: `multipart/form-data`

| Field | Type | Required | Description |
|---|---|---|---|
| `audio` | file | yes | WAV clip, recommended length 1 to 2 seconds |

Response `200`:
```json
{
  "audio_risk": 0.74,
  "top_labels": [
    { "label": "Screaming", "score": 0.71 },
    { "label": "Crowd", "score": 0.52 }
  ],
  "inference_time_ms": 40.1
}
```

## 5. Backend API (`node-backend`, port 5000)

All endpoints except `/api/health`, `/api/auth/login` and `/api/auth/register` require the header
`Authorization: Bearer <token>`.

| Method | Path | Description |
|---|---|---|
| GET | `/api/health` | Backend status |
| POST | `/api/auth/login` | Authenticates a user |
| POST | `/api/auth/register` | Creates an operator account and signs it in (v0.3.1) |
| POST | `/api/sessions` | Starts a monitoring session |
| PATCH | `/api/sessions/:id/end` | Ends a session |
| GET | `/api/sessions` | Lists sessions |
| POST | `/api/frames` | Submits a frame for analysis |
| GET | `/api/alerts` | Returns alert history |
| GET | `/api/analytics/summary` | Returns summary statistics |

### 5.1 `POST /api/auth/login`

Request:
```json
{ "email": "operator@example.com", "password": "********" }
```
Response `200`:
```json
{ "token": "<jwt>", "user": { "id": "...", "name": "...", "role": "admin" } }
```
Roles: `admin`, `operator`. Errors: `401` (invalid credentials).

### 5.1.1 `POST /api/auth/register` (v0.3.1)

Request:
```json
{ "name": "Asha", "email": "asha@example.com", "password": "at-least-8-characters" }
```
Response `201`: same shape as login (`{ "token": "<jwt>", "user": { ... } }`), so the new user is signed in at once.
The account is always an `operator`; a `role` in the request is ignored. `admin` accounts are created only by `npm run seed`.
The email is stored in lower case. Errors: `400` (invalid name, email or password; the password must be 8 to 72 characters),
`409` (email already registered), `429` (too many sign-ups from one IP address; `SIGNUP_LIMIT_PER_HOUR`, default 10),
`403` (sign-up switched off with `ALLOW_SIGNUP=false`).

### 5.2 `POST /api/sessions`

Request:
```json
{ "name": "Main gate camera", "source": "webcam" }
```
`source` is one of `webcam`, `video`, `rtsp`.

Response `201`:
```json
{ "sessionId": "665f1c...", "startedAt": "2026-11-29T10:30:00Z" }
```

### 5.3 `POST /api/frames`

Request: `multipart/form-data`

| Field | Type | Required | Description |
|---|---|---|---|
| `frame` | file | yes | JPEG or PNG image |
| `sessionId` | string | yes | Session the frame belongs to |
| `audio` | file | no | Short WAV clip captured with the frame |

Response `200`: the ML result of Section 4.2, with two additional fields:
```json
{
  "...": "all fields from Section 4.2",
  "readingId": "665f1d...",
  "timestamp": "2026-11-29T10:30:02Z"
}
```
The backend stores the reading. When `alert_level` is `watch`, `warning`, or `critical`, it also
creates an alert and emits the events in Section 6.

Errors: `400` (invalid input), `401` (unauthorized), `404` (unknown session), `502` (ML service unavailable).

### 5.4 `GET /api/alerts`

Query parameters (all optional): `level`, `sessionId`, `from`, `to` (ISO 8601), `limit` (default 50).

Response `200`:
```json
{
  "alerts": [
    {
      "id": "...",
      "sessionId": "...",
      "alert_level": "warning",
      "risk_score": 0.62,
      "estimated_count": 248.3,
      "timestamp": "2026-11-29T10:31:10Z"
    }
  ]
}
```

### 5.5 `GET /api/analytics/summary`

Query parameter: `sessionId` (optional; all sessions when omitted).

Response `200`:
```json
{
  "peak_count": 412.7,
  "average_count": 188.2,
  "alerts_by_level": { "watch": 14, "warning": 5, "critical": 1 },
  "readings": 1260
}
```

## 6. Real-time Events (Socket.IO, server to client)

Clients connect to the backend origin (port 5000). Authentication uses the same JWT, supplied in
the connection handshake as `auth: { token }`.

| Event | Payload | Emitted when |
|---|---|---|
| `reading:new` | Response of Section 5.3, plus `sessionId` | Every processed frame |
| `alert:new` | `{ sessionId, alert_level, risk_score, estimated_count, timestamp }` | A reading has level `watch` or higher |

## 7. Data Stored by the Backend

| Collection | Main fields |
|---|---|
| `users` | name, email, passwordHash, role |
| `sessions` | name, source, startedAt, endedAt, createdBy |
| `readings` | sessionId, timestamp, model_used, estimated_count, risk_score, alert_level, audio_risk, inference_time_ms |
| `alerts` | sessionId, readingId, alert_level, risk_score, estimated_count, timestamp |

Density maps and bounding boxes are forwarded to clients in real time but are not stored by default.

## 8. Performance Expectations

- Frame submission rate from the capture client: 2 to 5 frames per second.
- Inference time varies by model. P2PNet is the slowest, and a single frame may take several
  hundred milliseconds or more on CPU. The backend must use a request timeout of at least 30 seconds on CPU
  (10 seconds is enough on a GPU) and must not block new frames while a previous one is in progress (drop or queue frames).

## 9. Versioning and Changelog

Changes that add optional fields are backward compatible. Renaming or removing a field, or changing its type,
requires a new version and notice to all component owners.

| Version | Date | Changes |
|---|---|---|
| 0.1 | 2026-11-24 | Initial ML pipeline and backend interface |
| 0.2 | 2026-11-29 | Added `/infer/audio`, `audio_risk`, single-model endpoints, session end, Socket.IO authentication, data model |
| 0.2.1 | 2026-12-11 | Clarified: ML request timeout is at least 30 s on CPU (the backend default is 30000 ms). No field changes |
| 0.3 | 2026-12-11 | Added optional request field `session_id` and optional response fields `smoothed_count`, `trend_per_s`, `seconds_to_critical`, `early_warning`, `zones` (risk engine). Backward compatible |
| 0.3.1 | 2026-12-18 | Added `POST /api/auth/register` (public sign-up creates operator accounts). Backward compatible |
