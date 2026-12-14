# Deployment guide

Stack: **MongoDB Atlas** (database) + **Render** (API, Socket.IO) + **Vercel** (React frontend).
Deploy in this order, because each step needs a URL from the previous one.

## 0. Before you start
- Push the repo to GitHub (`main` branch) and confirm the CI run is green.
- Rotate any credentials that were ever shown outside your machine (Mongo password, SMTP password).
- Generate a JWT secret (32+ random chars):
  `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`

## 1. MongoDB Atlas
1. Create a free **M0** cluster at <https://cloud.mongodb.com>.
2. **Database Access** > add a user with a strong password (read/write on any database).
3. **Network Access** > add `0.0.0.0/0` (Render free instances have no fixed IP). Safe only because the user/password is strong.
4. **Connect > Drivers**: copy the `mongodb+srv://...` string and add a database name, e.g.
   `mongodb+srv://USER:PASSWORD@cluster0.xxxx.mongodb.net/collab-workspace?retryWrites=true&w=majority`
   (URL-encode special characters in the password).

Atlas clusters are replica sets, so the transactions used by the API work.

## 2. API on Render
1. Render dashboard > **New > Web Service** > connect the GitHub repo.
2. Settings:
   | Field | Value |
   | --- | --- |
   | Root Directory | `backend` |
   | Runtime | **Docker** (uses `backend/Dockerfile`) |
   | Health Check Path | `/api/health` |
   | Instance type | Free works for a demo (sleeps after ~15 min idle, first request takes ~30-60 s) |
3. **Environment variables**:
   | Key | Value |
   | --- | --- |
   | `NODE_ENV` | `production` |
   | `MONGODB_URI` | the Atlas string from step 1 |
   | `JWT_SECRET` | the generated secret |
   | `CLIENT_URL` | your Vercel URL (set a placeholder now, update after step 3) |
   | `TRUST_PROXY` | `true` |
   | `GOOGLE_CLIENT_ID` | optional, see step 4 |
   | `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | optional, for invitation emails |
   | `UPLOAD_DIR` | `/data/uploads` (only if you attach a disk, see below) |
   Do not set `PORT`; Render injects it. The server refuses to start in production if `JWT_SECRET`, `MONGODB_URI` or `CLIENT_URL` are invalid, so check the logs if the deploy fails.
4. Deploy, then open `https://<service>.onrender.com/api/health`. It should report the database as connected.

**Chat file uploads:** the container filesystem is wiped on every deploy. Either
- add a **Disk** (paid plans) mounted at `/data` and set `UPLOAD_DIR=/data/uploads`, or
- accept that uploads are temporary in a free demo, or move uploads to S3/Cloudinary.

**Limits:** presence is in memory, so keep a single instance.

## 3. Frontend on Vercel
1. Vercel dashboard > **Add New > Project** > import the repo.
2. Settings:
   | Field | Value |
   | --- | --- |
   | Root Directory | `frontend` |
   | Framework Preset | Vite |
   | Build / Output | `npm run build` / `dist` (defaults) |
3. **Environment variables** (Production):
   | Key | Value |
   | --- | --- |
   | `VITE_API_BASE_URL` | `https://<service>.onrender.com/api` |
   | `VITE_GOOGLE_CLIENT_ID` | optional, same value as the backend |
   | `VITE_SOCKET_URL` | optional; only if the socket URL differs from the API origin |
4. Deploy. [frontend/vercel.json](frontend/vercel.json) already handles SPA rewrites, caching and security headers.
5. Go back to Render and set `CLIENT_URL` to the final Vercel URL (no trailing slash). Use `CORS_ORIGINS` (comma-separated) for extra domains, such as a custom domain. Redeploy the API.

`VITE_*` values are baked in at build time: after changing one, redeploy the frontend.

## 4. Google sign-in (optional)
In Google Cloud Console > Credentials > your OAuth **Web** client, add your Vercel URL under **Authorised JavaScript origins**. Set `GOOGLE_CLIENT_ID` on Render and `VITE_GOOGLE_CLIENT_ID` on Vercel, then redeploy both.

## 5. Verify
- [ ] `/api/health` returns OK with the database connected
- [ ] Register and log in on the Vercel URL (no CORS errors in the browser console)
- [ ] Create a workspace, project and task
- [ ] Open the app in two browsers: task moves and chat messages appear live (confirms WebSockets)
- [ ] Invite a teammate (email arrives if SMTP is set; otherwise accept in-app)
- [ ] Refresh a deep link such as `/workspaces/<id>` (confirms SPA rewrites)

## Troubleshooting
| Symptom | Likely cause |
| --- | --- |
| API exits at startup | Production config check failed; read the Render log |
| CORS error in browser | `CLIENT_URL` or `CORS_ORIGINS` does not exactly match the Vercel origin |
| Everything slow at first load | Render free instance waking up |
| Realtime not updating | Wrong `VITE_API_BASE_URL`/`VITE_SOCKET_URL`; frontend not redeployed after changing it |
| Mongo connection error | Atlas network access, wrong password, or unencoded special characters |
| Google button fails | Vercel URL missing from authorised origins |
| Rate-limit errors for everyone | `TRUST_PROXY` not `true`, so all users share the proxy's IP |
