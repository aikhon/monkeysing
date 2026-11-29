# monkeysing frontend

Vite + Solid + TypeScript, ~33 KB gzip JS (Solid included).

```sh
npm install
npm run dev      # http://localhost:5173, /api proxied to http://127.0.0.1:8000
npm test         # vitest: LRC parser + typing engine
npm run check    # tsc
npm run build    # -> dist/, serve via the backend: STATIC_DIR=../frontend/dist
```

## Layout

- `src/core/`: framework-free game core
  - `lrc.ts`: LRC parser, plain-lyrics fallback
  - `deck.ts`: Web Audio playback + `scratch()`
  - `engine.ts`: stop-on-letter typing engine, easy-mode normalization, stats
  - `demo.ts`: synthesized public-domain demo track
- `src/components/`: Solid UI: `Search`, `Game`, `Results`, `Chart`, `Vinyl`, `ConfigBar`, `SettingsPage`
- `src/settings.ts`: persisted settings, themes (monkeytype palettes and variable names), fonts
- `src/ui.tsx`: focus mode, toasts, icons

Icons: [Font Awesome Free](https://fontawesome.com) solid set (CC BY 4.0), tree-shaken to the icons used in `src/ui.tsx`.
Fonts: Google Fonts, loaded on demand (only the selected font; the settings page loads all for previews).

Keys: `tab` focuses the restart button, `enter` restarts, `esc` pause / back, `↑↓ enter` in search results.
