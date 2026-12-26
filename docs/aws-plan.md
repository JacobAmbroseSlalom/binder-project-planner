## Next Steps

- Hooking up to AWS (plan below).

## AWS Hosting Plan

Goal: host multiple personal apps (this one, arc-raiders-stash-manager, future apps) on
`jacobambrose.me` at the lowest possible cost, with some apps public and some private.

### Decisions

- **Subdomains, not paths** — e.g. `binder.jacobambrose.me`, `arc-raiders.jacobambrose.me`.
  No Next.js `basePath` changes needed, and each app gets its own browser origin.
- **Cloudflare for DNS, HTTPS, and auth** — move the domain's nameservers to Cloudflare
  (registration can stay with AWS; drops the $0.50/mo Route 53 hosted zone).
- **binder-project-planner is private** — it's single-user with no auth, so it must sit
  behind Cloudflare Access.

### Architecture

```mermaid
flowchart LR
  U[Browser] --> CF[Cloudflare: DNS, HTTPS, Access login]
  CF -->|tunnel, no inbound ports| P[Caddy reverse proxy]
  subgraph "One AWS box"
    P --> B1[binder frontend + API]
    P --> B2[arc-raiders app]
    P --> B3[future apps]
    B1 --> D[(SQLite + images on disk)]
  end
  D -->|nightly backup| S3[(S3)]
```

- **Server:** one Lightsail 1 GB instance (~$7/mo, public IPv4 and transfer included).
  Cheaper than EC2 once the ~$3.65/mo IPv4 charge and EBS are added. Add a 1–2 GB swap file.
- **Avoid:** ALB, RDS, NAT Gateway, ECS/Fargate, EKS — each costs more than the whole box.
- **Database:** keep SQLite. Back up SQLite + images to S3 nightly (cron or Litestream).
- **Routing:** Caddy routes each subdomain to its app's containers.
- **Auth:** Cloudflare Tunnel (outbound only — close all inbound ports) + Cloudflare Access
  (free) with per-hostname rules: private apps require my email, public apps pass through.
  No login code inside the apps.
  - AWS-only fallback: Caddy `forward_auth` + oauth2-proxy (GitHub login).
- **Deploys:** build Docker images in GitHub Actions (don't build Next.js on a 1 GB box),
  push to GHCR, server pulls them.
- **Estimated cost:** ~$7–8/mo + domain renewal + a few cents of S3.

### New infra repo (e.g. `jacobambrose-infra`)

- `docker-compose.yml` — one service per app, pinned image tags
- `Caddyfile` — subdomain routing
- cloudflared tunnel config
- Backup scripts (SQLite + images → S3)
- One-time server bootstrap script (Docker, swap, cron)
- Optional later: OpenTofu/Terraform for Lightsail, S3, IAM

Adding a new app = one compose service + one Caddy route + one Cloudflare Access rule.

### Changes needed in this repo

- Add a Dockerfile; use Next.js `output: 'standalone'` for a small, low-memory image.
- Serve the API at `binder.jacobambrose.me/api` (Caddy strips `/api`) so it's same-origin —
  set `NEXT_PUBLIC_BACKEND_URL` / `FRONTEND_ORIGIN` accordingly.
- Add a "server mode" that disables desktop-only behavior: cloud-sync marker, startup
  confirmation handshake, and the Electron-only `/settings` page.
- GitHub Action to build and publish the image to GHCR.

### AWS cleanup checklist

- [ ] Delete the old resume-site EC2 instance.
- [ ] Delete leftover EBS volumes and snapshots.
- [ ] Release any unattached Elastic IPs (billed while idle).
- [ ] Delete any old load balancers.
- [ ] Set an AWS Budget alert (~$10/mo).

### Setup order

1. AWS cleanup + budget alert.
2. Move DNS to Cloudflare.
3. Create the infra repo; provision Lightsail; bootstrap Docker, swap, cloudflared, Caddy.
4. Containerize this app (Dockerfile, server mode, GHCR publish).
5. Deploy to `binder.jacobambrose.me` behind Cloudflare Access.
6. Set up and verify S3 backups (test a restore).
7. Repeat steps 4–5 for arc-raiders-stash-manager.
