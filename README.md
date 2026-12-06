# monkeysing

karaoke typing. lyrics show up with the song, you type them while they're sung.
typo = the record gets scratched back, dj style. made from the track itself, so it hurts a bit.

lyrics from yandex music or [lrclib](https://lrclib.net), or drop in your own audio + `.lrc`.
there's a demo track too, no backend needed.

## run

```sh
# backend: needs your own yandex music token, see backend/README.md
cd backend
python -m venv .venv
.venv/Scripts/pip install -r requirements.txt
cp .env.example .env
.venv/Scripts/uvicorn app.main:app --port 8000

# frontend
cd frontend
npm install
npm run dev
```

want it on a server, just for you? [DEPLOY.md](DEPLOY.md): docker, cloudflare tunnel + access, no open ports.

## stats

acc counts the lines you let slip by. rhythm is how close to the singing you type each word.
records per track, kept in your browser. details in [frontend/README.md](frontend/README.md).

## fine print

personal fan project, self-hosted, your own token. nothing gets stored, lyrics and audio live in memory and that's it.
the yandex library is unofficial and downloading tracks is probably against their terms, so, you know.

## thanks

[@Miodec](https://github.com/Miodec) and everyone behind [monkeytype](https://github.com/monkeytypegame/monkeytype):
the look, the themes and half the ideas are theirs. go type there too.

also [yandex-music](https://github.com/MarshalX/yandex-music-api) by marshalx, [lrclib](https://lrclib.net),
[font awesome free](https://fontawesome.com) (cc by 4.0), [google fonts](https://fonts.google.com),
and jane taylor for twinkle twinkle little star (1806, public domain).

[gpl-3.0](LICENSE), same as monkeytype.
