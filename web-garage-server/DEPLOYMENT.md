# EcoLearn Node.js Backend — AWS EC2 Docker Deployment Guide

This guide deploys `web-garage-server` to the same AWS EC2 instance running `ecolearn-rag`, behind Caddy HTTPS at **`https://api.ecolearn.me`**.

---

## 1. Architecture & Networking

```text
Internet
  │
  ▼ HTTPS (443)
Caddy (on EC2 host)
  ├── api.ecolearn.me  ──► 127.0.0.1:5000 ──► Docker: ecolearn-api (Node 22, non-root)
  │                                               │
  │                                               ├──► MongoDB Atlas (MONGO_URI)
  │                                               └──► Docker network "ecolearn-net"
  │                                                     http://ecolearn-rag:8000
  └── rag.ecolearn.me  ──► 127.0.0.1:8000 ──► Docker: ecolearn-rag (existing FastAPI container)
```

- Port **`5000`** is bound **only** to `127.0.0.1:5000` (never exposed publicly in the EC2 Security Group).
- Port **`8000`** remains private on `127.0.0.1:8000` (existing RAG container untouched).
- Private task photos are stored in MongoDB **GridFS** (`task_photos`), so no local upload volume is required.

---

## 2. One-Time Docker Network Setup (Connect API ↔ Existing RAG Container)

Run on EC2:

```bash
# Create a shared user-defined bridge network
docker network create ecolearn-net

# Attach the existing RAG container WITHOUT rebuilding or stopping it
docker network connect ecolearn-net ecolearn-rag
```

Inside `ecolearn-net`, the backend can reach the RAG container directly at:
`http://ecolearn-rag:8000`

*(If you prefer calling RAG over HTTPS instead, set `RAG_SERVICE_URL=https://rag.ecolearn.me`.)*

---

## 3. Clone Repo & Create Production `.env`

```bash
cd ~
git clone https://github.com/CharanSriTeja/EcoLearn.git
cd ~/EcoLearn/web-garage-server

cp .env.example .env
nano .env
```

Fill in real values for:
- `NODE_ENV=production`
- `PORT=5000`
- `MONGO_URI=...`
- `JWT_SECRET=...`
- `GEMINI_API_KEY=...`
- `CLIENT_ORIGIN=https://ecolearn.me` *(comma-separated if adding `https://www.ecolearn.me`)*
- `RAG_SERVICE_URL=http://ecolearn-rag:8000` *(or `https://rag.ecolearn.me`)*
- *(Optional)* `RAG_API_KEY=...` *(only needed if you also set `RAG_API_KEY` in `ecolearn-rag`)*

Lock permissions:

```bash
chmod 600 .env
```

---

## 4. Build the Docker Image (Version-Tagged for Rollback)

Tag every build with a timestamp or short git commit SHA so you can roll back immediately:

```bash
cd ~/EcoLearn/web-garage-server
TAG=$(git rev-parse --short HEAD)
docker build -t ecolearn-api:$TAG -t ecolearn-api:latest .
```

Verify no `.env` file leaked into the image:

```bash
docker run --rm ecolearn-api:latest ls -la /app
```

---

## 5. Run the Backend Container

```bash
docker rm -f ecolearn-api 2>/dev/null || true

docker run -d \
  --name ecolearn-api \
  --network ecolearn-net \
  --restart unless-stopped \
  --env-file .env \
  -p 127.0.0.1:5000:5000 \
  ecolearn-api:latest
```

---

## 6. Configure Caddy for `https://api.ecolearn.me`

Ensure DNS has an **A record** for `api.ecolearn.me` pointing to your EC2 public IP.

Append this block to `/etc/caddy/Caddyfile` (keep your existing `rag.ecolearn.me` block untouched):

```caddy
api.ecolearn.me {
    reverse_proxy 127.0.0.1:5000
}
```

Validate and reload Caddy:

```bash
sudo caddy validate --config /etc/caddy/Caddyfile
sudo systemctl reload caddy
```

---

## 7. Logs, Health Checks & Verification

```bash
# Live container logs
docker logs --tail 100 -f ecolearn-api

# Container status & Docker HEALTHCHECK state
docker ps --filter name=ecolearn-api

# Local readiness check (verifies Express + MongoDB connection)
curl http://127.0.0.1:5000/api/health

# Public HTTPS readiness check
curl https://api.ecolearn.me/api/health

# Verify RAG container reachability from inside ecolearn-api
docker exec ecolearn-api node -e "fetch('http://ecolearn-rag:8000/health').then(r=>r.text()).then(console.log).catch(console.error)"

# Check memory / CPU usage
docker stats --no-stream ecolearn-api ecolearn-rag
```

---

## 8. Restarting, Updating & Rolling Back

### Restart without rebuilding
```bash
docker restart ecolearn-api
```

### Update after a `git push` to `main`
```bash
cd ~/EcoLearn
git pull origin main
cd web-garage-server

# Save the previous image tag before building
TAG=$(git rev-parse --short HEAD)
docker build -t ecolearn-api:$TAG -t ecolearn-api:latest .

docker rm -f ecolearn-api
docker run -d \
  --name ecolearn-api \
  --network ecolearn-net \
  --restart unless-stopped \
  --env-file .env \
  -p 127.0.0.1:5000:5000 \
  ecolearn-api:$TAG

curl https://api.ecolearn.me/api/health
```

### Roll back to a previous image
```bash
# List previous tags
docker images ecolearn-api

# Replace <OLD_TAG> with the last working tag
docker rm -f ecolearn-api
docker run -d \
  --name ecolearn-api \
  --network ecolearn-net \
  --restart unless-stopped \
  --env-file .env \
  -p 127.0.0.1:5000:5000 \
  ecolearn-api:<OLD_TAG>

curl https://api.ecolearn.me/api/health
```

---

## 9. Remaining Operational Notes
- **Frontend**: When deploying `https://ecolearn.me`, set `VITE_API_BASE_URL=https://api.ecolearn.me/api` at build time.
- **Task photo retention**: `scripts/cleanupExpiredTaskPhotos.js` is not scheduled automatically; run it on a cron job if you want expired photos deleted after `TASK_PHOTO_RETENTION_DAYS`.
- **Do not open port `5000` or `8000`** in the EC2 Security Group; only `22` (My IP), `80`, and `443` should be open.
