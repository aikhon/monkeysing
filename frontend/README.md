# monkeysing frontend

Vite + Solid + TypeScript, ~33 KB gzip JS (Solid included).

```sh
npm install
npm run dev      # http://localhost:5173, /api proxied to http://127.0.0.1:8000
npm test         # vitest: LRC parser, typing engine, records
npm run check    # tsc
npm run build    # -> dist/, serve via the backend: STATIC_DIR=../frontend/dist
```

## Layout

- `src/core/`: framework-free game core
  - `lrc.ts`: LRC parser (incl. enhanced LRC word timings), plain-lyrics fallback
  - `deck.ts`: Web Audio playback + `scratch()`
  - `engine.ts`: stop-on-letter typing engine, easy-mode normalization, stats
  - `records.ts`: score and personal records in localStorage
  - `demo.ts`: synthesized public-domain demo track
- `src/components/`: Solid UI: `Search`, `Game`, `Results`, `Chart`, `Vinyl`, `ConfigBar`, `SettingsPage`
- `src/settings.ts`: persisted settings, themes (monkeytype palettes and variable names), fonts
- `src/ui.tsx`: focus mode, toasts, icons

Icons: [Font Awesome Free](https://fontawesome.com) solid set (CC BY 4.0), tree-shaken to the icons used in `src/ui.tsx`.
Fonts: Google Fonts, loaded on demand (only the selected font; the settings page loads all for previews).

Keys: `tab` focuses the restart button, `enter` restarts, `esc` pause / back, `↑↓ enter` in search results.

## Stats

| | |
|---|---|
| wpm | correct letters / 5 per minute since the first lyric line |
| acc | correct / (correct + errors + missed): letters of a line that went by count against you |
| key acc | correct / (correct + errors), monkeytype's accuracy (tooltip on acc) |
| rhythm | average per-word score: 100% if the word is finished from 0.35 s before to 0.6 s after it is sung, falling to 0 over the next 1.2 s; untyped words score 0. Word timings come from enhanced LRC `<mm:ss.xx>` tags, otherwise a line is assumed to be sung at 12 letters/s from its start |
| score | wpm × acc × (0.5 + rhythm / 2), used for personal records |

A record is kept per track, mode (easy/strict) and preview vs full track, only for runs played to the end.
