# SafeCrowd AI Dashboard

React 18 + Vite. No UI library: the charts (risk ring, count timeline, zone grid) are small SVG components in `src/components/`.

## Run
```
cd frontend
npm install
npm run dev          # http://localhost:5173
```
Open the page and choose **Open the demo without a backend** to see everything with a simulated crowd.
To use the real system, start the ML service (port 8001), MongoDB and the backend (port 5000) first, then sign in
(`operator@safecrowd.local`, password from `npm run seed` in `node-backend`).

The backend address is `VITE_API_URL` (default `http://localhost:5000`). Copy `.env.example` to `.env` to change it.
The webcam only works on `http://localhost` or HTTPS.

## Pages
| Page | What it shows |
|---|---|
| Live monitor | Camera or video with boxes, density heat and zone grid, risk ring, early warning banner, count timeline with forecast, zones, latest alerts |
| Alerts | History with level and time filters (live: from the database) |
| Analytics | Peak and average crowd, alerts by level, recent sessions |
| Models | Gate diagram and the ablation numbers from `docs/ablation.md` |

## Structure
```
src/
  lib/        api.js (REST + Socket.IO), engine.js + demo.js (demo mode only), levels.js (colours, thresholds)
  state/      AppContext.jsx (login, alerts, backend health)
  hooks/      useMonitor.js (runs a session: live or demo)
  components/ RiskHalo, LiveView, CountChart, ZoneGrid, AlertFeed, Sidebar, Topbar
  pages/      Login, Monitor, Alerts, Analytics, Models
```
Levels and thresholds (100 / 200 / 350) are copied in `src/lib/levels.js`; keep them equal to the ML service settings.
