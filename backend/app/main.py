"""karaoke-api: Yandex Music proxy for the karaoke typing mode.

Nothing is persisted: data is fetched on demand and only lives in a small
in-memory LRU for the lifetime of the process.
"""

from __future__ import annotations

import asyncio
import logging
import os
import time
from collections import OrderedDict, deque
from contextlib import asynccontextmanager
from pathlib import Path

import httpx
import jwt
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response, StreamingResponse
from fastapi.staticfiles import StaticFiles
from yandex_music import ClientAsync
from yandex_music.exceptions import NotFoundError, UnauthorizedError, YandexMusicError

load_dotenv(Path(__file__).resolve().parent.parent / ".env")

log = logging.getLogger("karaoke-api")
TOKEN = os.getenv("YANDEX_MUSIC_TOKEN", "").strip()
CORS_ORIGINS = [o.strip() for o in os.getenv("CORS_ORIGINS", "*").split(",") if o.strip()]
AUDIO_CACHE_SIZE = int(os.getenv("AUDIO_CACHE_SIZE", "4"))
STATIC_DIR = os.getenv("STATIC_DIR", "")
# Tracks downloaded from Yandex per rolling hour (cache hits are free), 0 = no limit
AUDIO_RATE_LIMIT = int(os.getenv("AUDIO_RATE_LIMIT", "50"))
# Behind Cloudflare Access: team domain (myteam.cloudflareaccess.com) + application AUD tag
# turn on full JWT checks; REQUIRE_CF_ACCESS=1 alone only demands that the header is there.
CF_ACCESS_TEAM_DOMAIN = os.getenv("CF_ACCESS_TEAM_DOMAIN", "").strip().removeprefix("https://").rstrip("/")
CF_ACCESS_AUD = os.getenv("CF_ACCESS_AUD", "").strip()
REQUIRE_CF_ACCESS = os.getenv("REQUIRE_CF_ACCESS", "").strip().lower() in ("1", "true", "yes")



class LRU(OrderedDict):
    """Tiny bounded cache: lyrics and audio are kept in RAM only, never on disk."""

    def __init__(self, size: int):
        super().__init__()
        self.size = size

    def get_(self, key):
        if key in self:
            self.move_to_end(key)
            return self[key]
        return None

    def put(self, key, value):
        self[key] = value
        self.move_to_end(key)
        while len(self) > self.size:
            self.popitem(last=False)


audio_cache: LRU = LRU(AUDIO_CACHE_SIZE)
lyrics_cache: LRU = LRU(64)
state: dict = {}


@asynccontextmanager
async def lifespan(_: FastAPI):
    state["http"] = httpx.AsyncClient(timeout=10, headers={"User-Agent": "karaoke-api (self-hosted)"})
    state["ym"] = None
    if TOKEN:
        try:
            state["ym"] = await ClientAsync(TOKEN).init()
            acc = state["ym"].me.account if state["ym"].me else None
            log.info("Yandex Music: logged in as %s", getattr(acc, "login", "?"))
        except Exception as e:  # noqa: BLE001
            log.error("Yandex Music init failed: %s", e)
    else:
        log.warning("YANDEX_MUSIC_TOKEN is not set; Yandex endpoints will return 503")
    yield
    await state["http"].aclose()


app = FastAPI(title="karaoke-api", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_methods=["GET"],
    allow_headers=["*"],
    expose_headers=["X-Preview", "Content-Length"],
)


CF_JWT_HEADER = "Cf-Access-Jwt-Assertion"
OPEN_PATHS = {"/healthz"}  # the container healthcheck calls it from inside, without Access
cf_jwks = (
    jwt.PyJWKClient(f"https://{CF_ACCESS_TEAM_DOMAIN}/cdn-cgi/access/certs")
    if CF_ACCESS_TEAM_DOMAIN and CF_ACCESS_AUD
    else None
)
if REQUIRE_CF_ACCESS and not cf_jwks:
    log.warning("REQUIRE_CF_ACCESS without CF_ACCESS_TEAM_DOMAIN/CF_ACCESS_AUD: only checking that %s is present", CF_JWT_HEADER)


def verify_cf_jwt(token: str) -> dict:
    """Signature (team's rotating keys, cached by PyJWKClient), audience, issuer and expiry."""
    key = cf_jwks.get_signing_key_from_jwt(token)
    return jwt.decode(
        token,
        key.key,
        algorithms=["RS256"],
        audience=CF_ACCESS_AUD,
        issuer=f"https://{CF_ACCESS_TEAM_DOMAIN}",
        options={"require": ["exp", "iat", "aud", "iss"]},
    )


@app.middleware("http")
async def cloudflare_access(request: Request, call_next):
    """Second lock behind Cloudflare Access: if Access gets switched off, requests still bounce here."""
    if (cf_jwks or REQUIRE_CF_ACCESS) and request.url.path not in OPEN_PATHS:
        token = request.headers.get(CF_JWT_HEADER)
        if not token:
            return JSONResponse({"detail": "Cloudflare Access required"}, status_code=403)
        if cf_jwks:
            try:
                await asyncio.to_thread(verify_cf_jwt, token)  # key fetch is blocking urllib
            except (jwt.InvalidTokenError, jwt.PyJWKClientError) as e:
                log.warning("rejected Cloudflare Access token: %s", e)
                return JSONResponse({"detail": "invalid Cloudflare Access token"}, status_code=403)
    return await call_next(request)


@app.exception_handler(YandexMusicError)
async def ym_error(_: Request, exc: YandexMusicError):
    code = 401 if isinstance(exc, UnauthorizedError) else 404 if isinstance(exc, NotFoundError) else 502
    return JSONResponse({"detail": f"yandex: {exc}"}, status_code=code)


def ym() -> ClientAsync:
    if state.get("ym") is None:
        raise HTTPException(503, "Yandex Music client is not configured (check YANDEX_MUSIC_TOKEN)")
    return state["ym"]


@app.get("/healthz", include_in_schema=False)
async def healthz():
    """Liveness probe for the container healthcheck: no Yandex calls, always 200 while the process is up."""
    return {"ok": True}


@app.get("/api/health")
async def health():
    client = state.get("ym")
    plus = None
    if client and client.me and client.me.plus:
        plus = bool(client.me.plus.has_plus)
    return {"ok": True, "yandex": client is not None, "plus": plus}


def cover_url(uri: str | None, size: str = "400x400") -> str | None:
    return f"https://{uri.replace('%%', size)}" if uri else None


def track_json(t) -> dict:
    album = t.albums[0] if t.albums else None
    li = t.lyrics_info
    return {
        "id": str(t.id),
        "albumId": str(album.id) if album else None,
        "title": t.title + (f" ({t.version})" if t.version else ""),
        "artists": [a.name for a in t.artists],
        "album": album.title if album else None,
        "durationMs": t.duration_ms,
        "cover": cover_url(t.cover_uri),
        "lyrics": bool(li and (li.has_available_sync_lyrics or li.has_available_text_lyrics)),
        "syncedLyrics": bool(li and li.has_available_sync_lyrics),
        "explicit": t.content_warning == "explicit",
    }


async def get_track(track_id: str):
    tracks = await ym().tracks([track_id])
    if not tracks:
        raise HTTPException(404, "track not found")
    return tracks[0]


@app.get("/api/search")
async def search(q: str = Query(..., min_length=1, max_length=200), page: int = 0):
    res = await ym().search(q, type_="track", page=page)
    if not res or not res.tracks:
        return {"total": 0, "page": page, "tracks": []}
    return {
        "total": res.tracks.total,
        "page": page,
        "tracks": [track_json(t) for t in res.tracks.results if t.available],
    }


@app.get("/api/track/{track_id}")
async def track_meta(track_id: str):
    return track_json(await get_track(track_id))


async def yandex_lyrics(track_id: str, fmt: str) -> str | None:
    try:
        lyr = await ym().tracks_lyrics(track_id, format_=fmt)
        return await lyr.fetch_lyrics_async() if lyr else None
    except YandexMusicError:
        return None


async def lrclib_lyrics(t) -> tuple[str | None, bool]:
    """Exact match by artist/title/duration first, then a looser search."""
    params = {"artist_name": ", ".join(a.name for a in t.artists), "track_name": t.title}
    if t.duration_ms:
        params["duration"] = round(t.duration_ms / 1000)
    try:
        r = await state["http"].get("https://lrclib.net/api/get", params=params)
        if r.status_code == 200:
            data = r.json()
        else:
            loose = {k: params[k] for k in ("artist_name", "track_name")}
            r = await state["http"].get("https://lrclib.net/api/search", params=loose)
            items = r.json() if r.status_code == 200 else []
            data = next((i for i in items if i.get("syncedLyrics")), items[0] if items else None)
        if not data:
            return None, False
        if data.get("syncedLyrics"):
            return data["syncedLyrics"], True
        return data.get("plainLyrics"), False
    except (httpx.HTTPError, ValueError):
        return None, False


@app.get("/api/track/{track_id}/lrc")
async def track_lrc(track_id: str):
    """Returns {source, synced, lrc}. synced=false means plain text without timings."""
    if cached := lyrics_cache.get_(track_id):
        return cached
    t = await get_track(track_id)
    result = None
    if text := await yandex_lyrics(track_id, "LRC"):
        result = {"source": "yandex", "synced": True, "lrc": text}
    else:
        text, synced = await lrclib_lyrics(t)
        if text and synced:
            result = {"source": "lrclib", "synced": True, "lrc": text}
        else:
            plain = await yandex_lyrics(track_id, "TEXT")
            if plain or text:
                result = {"source": "yandex" if plain else "lrclib", "synced": False, "lrc": plain or text}
    if not result:
        raise HTTPException(404, "no lyrics for this track")
    lyrics_cache.put(track_id, result)
    return result


def audio_headers(preview: bool, length: str | int | None = None) -> dict:
    headers = {"X-Preview": "1" if preview else "0", "Cache-Control": "private, max-age=3600"}
    if length is not None:
        headers["Content-Length"] = str(length)
    return headers


async def relay(upstream: httpx.Response, track_id: str, mime: str, preview: bool):
    """Pass the Yandex download through chunk by chunk, keeping a copy for the RAM cache.

    The copy is cached only if the whole file went through: a client that disconnects
    midway closes the generator at `yield`, so the put below is never reached.
    """
    chunks: list[bytes] = []
    try:
        async for chunk in upstream.aiter_bytes(64 * 1024):
            chunks.append(chunk)
            yield chunk
    finally:
        await upstream.aclose()
    audio_cache.put(track_id, (b"".join(chunks), mime, preview))


audio_downloads: deque[float] = deque()


def take_download_slot() -> None:
    """In-memory sliding window over the last hour of Yandex downloads, shared by all clients.

    It caps how much the owner's token can be used to pull tracks, whoever is asking.
    """
    if AUDIO_RATE_LIMIT <= 0:
        return
    now = time.monotonic()
    while audio_downloads and now - audio_downloads[0] >= 3600:
        audio_downloads.popleft()
    if len(audio_downloads) >= AUDIO_RATE_LIMIT:
        retry = int(3600 - (now - audio_downloads[0])) + 1
        raise HTTPException(
            429,
            f"audio limit: {AUDIO_RATE_LIMIT} tracks per hour, try again in {retry // 60 + 1} min",
            headers={"Retry-After": str(retry)},
        )
    audio_downloads.append(now)


@app.get("/api/track/{track_id}/audio")
async def track_audio(track_id: str):
    """Whole audio file (for decodeAudioData), streamed through. X-Preview: 1 if only a ~30 s preview."""
    if hit := audio_cache.get_(track_id):
        data, mime, preview = hit
        return Response(data, media_type=mime, headers=audio_headers(preview))

    take_download_slot()
    infos = await (await get_track(track_id)).get_download_info_async()
    if not infos:
        raise HTTPException(404, "no download info")
    mp3 = [i for i in infos if i.codec == "mp3"] or infos
    best = max(mp3, key=lambda i: (not i.preview, i.bitrate_in_kbps))
    mime = "audio/mpeg" if best.codec == "mp3" else "audio/aac" if "aac" in best.codec else "application/octet-stream"
    link = await best.get_direct_link_async()  # signed, valid for about a minute

    http: httpx.AsyncClient = state["http"]
    upstream = await http.send(http.build_request("GET", link), stream=True, follow_redirects=True)
    if upstream.status_code != 200:
        await upstream.aclose()
        raise HTTPException(502, f"yandex storage: HTTP {upstream.status_code}")
    # httpx decodes Content-Encoding, so the upstream length only holds for an unencoded body
    length = None if "Content-Encoding" in upstream.headers else upstream.headers.get("Content-Length")
    return StreamingResponse(
        relay(upstream, track_id, mime, best.preview),
        media_type=mime,
        headers=audio_headers(best.preview, length),
    )


# Mounted last so /api/* routes win over static files.
if STATIC_DIR and Path(STATIC_DIR).is_dir():
    app.mount("/", StaticFiles(directory=STATIC_DIR, html=True), name="static")
