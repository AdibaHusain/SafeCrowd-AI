# Deployment (without Docker)

The dashboard, backend and database run on free cloud services. The ML service runs on a team laptop and is exposed
with a tunnel, because the free hosts do not have enough memory for the three models plus the audio model.

| Part | Where | Note |
|---|---|---|
| Dashboard | Vercel | always on |
| Backend | Render web service (free) | sleeps after 15 minutes without traffic; waking takes about a minute |
| Database | MongoDB Atlas | |
| ML service | team laptop + `cloudflared` tunnel | the laptop must be on, awake and running the service |

What changes when the system is online: the first request after idle is slow (Render wakes up), the browser only
allows the microphone and webcam on `https` (the deployed pages have it), the backend must be told the dashboard
address (`CLIENT_ORIGIN`), and frames take a little longer through the tunnel. Test the deployed version once
before a demo.

## 1. Files already in the repository

`frontend/vercel.json` and `frontend/public/_redirects` make page refreshes such as `/alerts` work.

## 2. MongoDB Atlas

1. Use a long random password for the database user (Database Access, Edit Password).
2. Network Access: allow `0.0.0.0/0`. Render's free plan has no fixed IP address, so the password is the protection.
3. Copy the connection string and put your database name after the host, for example `...mongodb.net/safecrowdai?...`.
4. Create the first (admin) account from your own computer, once:
   ```powershell
   cd node-backend
   $env:MONGO_URI="<Atlas connection string>"
   $env:SEED_ADMIN_PASSWORD="<new password>"
   $env:SEED_OPERATOR_PASSWORD="<new password>"
   npm run seed
   ```
   Do not keep the default seed passwords on a public site. Everyone else can create an operator account from the
   login page (**Create account**). Set `ALLOW_SIGNUP=false` on the backend to switch that off.

## 3. Backend on Render

New, Web Service, connect the repository.

- Root directory: `node-backend`; build command: `npm install`; start command: `npm start`; instance type: Free.
- Environment variables (set them in Render, never in the repository):

| Key | Value |
|---|---|
| `MONGO_URI` | the Atlas connection string |
| `JWT_SECRET` | a long random string |
| `CLIENT_ORIGIN` | the dashboard address, without a trailing `/` |
| `ML_SERVICE_URL` | the tunnel address (section 5), without a trailing `/` |
| `ML_TIMEOUT_MS` | `60000` |
| `NODE_ENV` | `production` |
| `ALLOW_SIGNUP` | `true` (or `false` to switch sign-up off) |

Open `https://<service>.onrender.com/api/health`. `db` should be `up`; `ml_service` is `up` once the tunnel is connected.

## 4. Dashboard on Vercel

New Project, import the repository.

- Root directory: `frontend`.
- Environment variable: `VITE_API_URL` = the Render backend address (no trailing `/`).
- After the first deploy, copy the Vercel address into `CLIENT_ORIGIN` on Render and save (Render redeploys).

The dashboard already works at this point: **Open the demo without a backend** needs no server.

## 5. ML service on the laptop

Install the tunnel tool once: `winget install Cloudflare.cloudflared`. Then, each time (two terminals):

```powershell
# terminal 1
cd ml-service
.\.venv\Scripts\Activate.ps1
uvicorn app.main:app --port 8001

# terminal 2
cloudflared tunnel --url http://localhost:8001 --protocol http2
```

The second terminal prints an address like `https://<words>.trycloudflare.com`. Open `<address>/health` in a browser:
all three models should be `true`. Put the address into `ML_SERVICE_URL` on Render and wait for the redeploy.
**The address changes every time the tunnel is started**, so repeat this step for each session and keep both
terminals open (and the laptop awake) until the demo is over.

If the tunnel does not print an address, `--protocol http2` (already in the command) is the first thing to try;
`ssh -R 80:localhost:8001 nokey@localhost.run` is a free alternative that needs no installation.

## 6. Test the deployed system

1. Open the dashboard address, create an account (or sign in).
2. The four status pills (backend, ML service, database, live events) should be green.
3. Choose a video file, press Start: count, risk, density heat and zones should appear (several seconds per frame on a CPU).
4. Try the sound source (microphone, or the sound of the video file) and watch the Sound risk meter.
5. Refresh on `/alerts` (no 404), then check Alerts and Analytics.
6. Open the address on a phone and sign in.

## Before a demo

Laptop on power with sleep off; ML service and tunnel running and `ML_SERVICE_URL` updated; open
`/api/health` on Render five minutes earlier to wake the backend; keep **Open the demo** as the backup.

## Security notes for a public link

Secrets live only in the Render and Vercel dashboards. Keep `CLIENT_ORIGIN` set to the dashboard address (not `*`).
Sign-up creates operator accounts only and is limited per IP address. Use long random values for `JWT_SECRET` and the
Atlas password.
