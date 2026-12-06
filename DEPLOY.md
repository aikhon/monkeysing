# deploy: your own server, only you

The default is still local and self-hosted (see [README.md](README.md)). This is for putting your copy
on a VPS so you can play from anywhere, **for yourself only**: the backend downloads tracks with your
Yandex token, so it must never be open to the public.

How it's locked down:

- **No open ports.** The app is reached only through a [Cloudflare Tunnel](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/)
  (`cloudflared` in the same compose project dials out to Cloudflare).
- **Cloudflare Access** in front: a login page (one-time PIN to your email) before anything loads.
- **The app checks Access itself** too: every request except `/healthz` needs a valid Access JWT
  (signature, audience, issuer, expiry), so switching Access off by mistake doesn't open it up.
  Without `CF_ACCESS_TEAM_DOMAIN` / `CF_ACCESS_AUD` the stack refuses to start.
- **At most 50 track downloads an hour** (`AUDIO_RATE_LIMIT`), read-only container, non-root,
  256 MB / 0.5 CPU, nothing written to disk.

It lives in its own directory and compose project with its own network, so it sits next to whatever
else runs on the server (an existing nginx on 80/443 included) without touching it.

## needs

- a Linux box with Docker + the compose plugin (1 GB RAM is plenty to run; the image build wants a bit
  more, add swap on a 2 GB box without any)
- a domain on Cloudflare (free plan is fine) and a Zero Trust team (free up to 50 users)

## 1. cloudflare

Use a subdomain, e.g. `type.example.com`.

1. **Tunnel.** Zero Trust → Networks → Tunnels → Create a tunnel → Cloudflared. Name it, then copy
   the token from the install command (the long string after `--token`) → `CF_TUNNEL_TOKEN`.
   Skip the install step itself: the compose file runs `cloudflared`.
2. **Access application.** Zero Trust → Access → Applications → Add → Self-hosted, domain
   `type.example.com`. Policy: Action *Allow*, Include → Emails → your email. Login method:
   One-time PIN. Then:
   - Application → Overview → **Application Audience (AUD) Tag** → `CF_ACCESS_AUD`
   - Zero Trust → Settings → **Team domain** (`<team>.cloudflareaccess.com`) → `CF_ACCESS_TEAM_DOMAIN`
3. **Public hostname.** Back in the tunnel → Public Hostnames → Add: `type.example.com`, service
   `HTTP`, URL `app:8000`. Cloudflare creates the DNS record.

Doing Access before the hostname means the subdomain is never reachable unprotected.

## 2. server

```sh
git clone https://github.com/aikhon/monkeysing.git ~/monkeysing
cd ~/monkeysing
cp deploy.env.example .env
chmod 600 .env
nano .env                      # token, tunnel token, team domain, AUD

docker compose up -d --build
docker compose ps              # app: healthy, tunnel: running
docker compose logs -f tunnel  # wait for "Registered tunnel connection"
```

## 3. check

- `curl -sI https://type.example.com` → a redirect to `<team>.cloudflareaccess.com`, not the app.
- Open it in a private window: Cloudflare login first, the app only after the PIN.
- `docker compose logs app` shows the requests; a `rejected Cloudflare Access token` line means
  something reached the app without a valid login.

## update / stop

```sh
cd ~/monkeysing
git pull && docker compose up -d --build
docker image prune -f          # drop the old image

docker compose down            # stop and remove (nothing to lose: no volumes)
```

If the token leaks, revoke it at https://id.yandex.ru/security, put a new one in `.env`,
`docker compose up -d`.
