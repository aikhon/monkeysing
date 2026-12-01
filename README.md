# monkeysing

Karaoke typing. Lyric lines show up in time with the song: type each line while it plays.
Make a typo and the record gets scratched, like a DJ yanking the vinyl back.

- Synced lyrics (LRC) from Yandex Music or [LRCLIB](https://lrclib.net), or your own audio + `.lrc` files
- The scratch is made from the track itself: the last ~0.26 s played backwards, then forwards, with a wobbling speed while the music ducks
- Stop-on-letter typing, easy (no case, no punctuation) or strict mode, lyrics offset in ms
- monkeytype-style UI: themes, fonts, custom background, focus mode, live stats, a wpm/raw/errors chart on the result screen
- Karaoke-aware stats: accuracy counts the lyrics you let slip by, and a rhythm score rates how close to the
  singing you type each word (word timings from enhanced LRC, or estimated per line)
- Personal records per track and mode, kept in your browser
- A built-in demo track synthesized in the browser, no backend needed

## Run it

You need your **own** Yandex Music token for search (see [backend/README.md](backend/README.md)).
The demo and local files work without the backend.

```sh
# backend (Python 3.10+)
cd backend
python -m venv .venv
.venv/Scripts/pip install -r requirements.txt   # Linux/macOS: .venv/bin/pip
cp .env.example .env                             # put YANDEX_MUSIC_TOKEN in it
.venv/Scripts/uvicorn app.main:app --port 8000

# frontend (Node 20+)
cd frontend
npm install
npm run dev                                      # http://localhost:5173
```

One process instead: `npm run build` in `frontend/`, then set `STATIC_DIR=../frontend/dist` in `backend/.env`
and open http://localhost:8000.

## Layout

```
frontend/   Vite + Solid + TypeScript, ~33 KB gzip   (frontend/README.md)
backend/    FastAPI proxy: search, lyrics, audio      (backend/README.md)
```

## Please note

This is a personal fan project, meant to be self-hosted: everyone runs the backend locally with their own token.
Nothing is stored: lyrics and audio only live in memory while the backend runs, and none of them are committed here.
The Yandex Music library is unofficial, and downloading tracks is likely against Yandex's terms of use.

## Credits

Huge shout-out to [@Miodec](https://github.com/Miodec) and everyone behind
[monkeytype](https://github.com/monkeytypegame/monkeytype). The look, the themes and a lot of the ideas here
come straight from it. Go type there too.

- [yandex-music](https://github.com/MarshalX/yandex-music-api) by MarshalX: the unofficial Yandex Music API client
- [LRCLIB](https://lrclib.net): free synced lyrics
- [Font Awesome Free](https://fontawesome.com): icons, CC BY 4.0
- [Google Fonts](https://fonts.google.com): fonts, loaded on demand
- "Twinkle, Twinkle, Little Star", lyrics by Jane Taylor (1806), public domain: the demo track

## License

[GPL-3.0](LICENSE), same as monkeytype.
