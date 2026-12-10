# SafeCrowd Backend (Node.js)

Express + MongoDB + Socket.IO. Frame leta hai, ML service ko bhejta hai, reading/alert save karta hai, live events push karta hai.
API ka exact format: `docs/api-contract.md` (v0.2).

## Run
```
cd node-backend
npm install
cp .env.example .env        # Windows: copy .env.example .env
npm run seed                # admin + operator user banata hai
npm start                   # http://localhost:5000
```
Zaruri: MongoDB chalu ho (`mongodb://127.0.0.1:27017`) aur ML service port 8001 par (`uvicorn app.main:app --port 8001`).

Capture client: http://localhost:5000/capture/

## Test
```
npm test        # MongoDB chahiye; ML service nahi chahiye (fake ML use hota hai)
```
Test DB alag hai (`safecrowd_test`), `TEST_MONGO_URI` se badal sakte ho.

## Endpoints
| Method | Path | Login | Kaam |
|---|---|---|---|
| GET | /api/health | nahi | backend, db, ml status |
| POST | /api/auth/login | nahi | `{email,password}` -> `{token,user}` |
| POST | /api/sessions | haan | `{name,source}` -> 201 `{sessionId,startedAt}` |
| PATCH | /api/sessions/:id/end | haan | session band |
| GET | /api/sessions | haan | list |
| POST | /api/frames | haan | multipart `frame`, `sessionId` -> contract JSON + `readingId`, `timestamp` |
| GET | /api/alerts | haan | filters: level, sessionId, from, to, limit |
| GET | /api/analytics/summary | haan | peak, average, alerts_by_level |

Socket.IO: connect with `{ auth: { token } }`. Events: `reading:new`, `alert:new`.
Errors hamesha `{ "detail": "..." }`. ML down/slow -> 502.
