# karaoke-api

The monkeysing backend: a self-hosted helper service that proxies
[Yandex Music](https://music.yandex.ru) through the unofficial
[`yandex-music`](https://github.com/MarshalX/yandex-music-api) library and
[LRCLIB](https://lrclib.net) for synced lyrics.

> Personal fan project. Every user runs it locally with **their own** token.
> Nothing (lyrics, audio, tokens) is stored on disk; data lives only in a small
> in-memory cache while the process runs.

## Run

```sh
python -m venv .venv
.venv/Scripts/pip install -r requirements.txt   # on Linux/macOS: .venv/bin/pip
cp .env.example .env                             # then set YANDEX_MUSIC_TOKEN
.venv/Scripts/uvicorn app.main:app --reload --port 8000
```

### Getting a token

Log in to Yandex, open
`https://oauth.yandex.ru/authorize?response_type=token&client_id=23cabbbdc6cd418abb4b39c32c41195d`
and copy `access_token` from the URL you get redirected to (DevTools → Network
with "Preserve log" if the page navigates away). See also the
[library docs](https://yandex-music.readthedocs.io/en/main/token.html).
The token grants full access to your Yandex account: keep it in `.env` only.
Revoke it at https://id.yandex.ru/security if it leaks.

## Config (`.env`)

| Variable | Default | |
|---|---|---|
| `YANDEX_MUSIC_TOKEN` | — | required for every Yandex route |
| `CORS_ORIGINS` | `*` | comma-separated origins |
| `AUDIO_CACHE_SIZE` | `4` | tracks kept in RAM (~8 MB each) |
| `STATIC_DIR` | — | serve a built frontend at `/` |
| `AUDIO_RATE_LIMIT` | `50` | Yandex audio downloads per rolling hour, `0` = off; over it `/audio` answers `429` |
| `CF_ACCESS_TEAM_DOMAIN` | — | with `CF_ACCESS_AUD`: verify the Cloudflare Access JWT on every request but `/healthz`, else `403` |
| `CF_ACCESS_AUD` | — | Access application AUD tag |
| `REQUIRE_CF_ACCESS` | — | `1`: only require the `Cf-Access-Jwt-Assertion` header to be present |

## API

| Endpoint | Response |
|---|---|
| `GET /healthz` | `{ok}`, liveness only, never gated |
| `GET /api/health` | `{ok, yandex, plus}` |
| `GET /api/search?q=&page=` | `{total, page, tracks: Track[]}` |
| `GET /api/track/{id}` | `Track` |
| `GET /api/track/{id}/lrc` | `{source: "yandex" \| "lrclib", synced, lrc}` |
| `GET /api/track/{id}/audio` | full audio bytes (mp3); `X-Preview: 1` if only ~30 s |

`Track = {id, albumId, title, artists[], album, durationMs, cover, lyrics, syncedLyrics, explicit}`

Lyrics lookup: Yandex LRC → LRCLIB synced → plain text (`synced: false`) → 404.
Without Yandex Plus only previews can be downloaded.

Errors are `{detail}`: `503` no/invalid client config, `401` token rejected,
`404` not found, `502` other Yandex errors.
