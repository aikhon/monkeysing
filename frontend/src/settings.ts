import { createEffect, createRoot, createSignal } from "solid-js";
import { createStore } from "solid-js/store";

// Theme palettes and variable names follow monkeytype (GPL-3.0).
export const THEMES = {
  serika_dark: { bg: "#323437", subAlt: "#2c2e31", main: "#e2b714", caret: "#e2b714", sub: "#646669", text: "#d1d0c5", error: "#ca4754", errorExtra: "#7e2a33" },
  red_dragon: { bg: "#1a0b0c", subAlt: "#0f0607", main: "#ff3a32", caret: "#ff3a32", sub: "#e2a528", text: "#4a4d4e", error: "#771b1f", errorExtra: "#591317" },
  vinyl: { bg: "#1b1714", subAlt: "#25201b", main: "#e8a33d", caret: "#e8a33d", sub: "#6d6157", text: "#eadfce", error: "#e05a47", errorExtra: "#8c3a2c" },
  "8008": { bg: "#333a45", subAlt: "#2e343d", main: "#f44c7f", caret: "#f44c7f", sub: "#939eae", text: "#e9ecf0", error: "#da3333", errorExtra: "#791717" },
  olivia: { bg: "#1c1b1d", subAlt: "#262426", main: "#deaf9d", caret: "#deaf9d", sub: "#4e3e3e", text: "#f2efed", error: "#bf616a", errorExtra: "#793e44" },
  bento: { bg: "#2d394d", subAlt: "#263041", main: "#ff7a90", caret: "#ff7a90", sub: "#4a768d", text: "#fffaf8", error: "#ee2a3a", errorExtra: "#f04040" },
  miami_nights: { bg: "#18181a", subAlt: "#0f0f10", main: "#e4609b", caret: "#e4609b", sub: "#47bac0", text: "#ffffff", error: "#fff591", errorExtra: "#b6af68" },
  carbon: { bg: "#313131", subAlt: "#2b2b2b", main: "#f66e0d", caret: "#f66e0d", sub: "#616161", text: "#f5e6c8", error: "#e72d2d", errorExtra: "#7e2a2a" },
  tokyo_night: { bg: "#1a1b26", subAlt: "#16161e", main: "#7aa2f7", caret: "#7aa2f7", sub: "#565f89", text: "#a9b1d6", error: "#f7768e", errorExtra: "#8f4858" },
  nord: { bg: "#242933", subAlt: "#1d2128", main: "#88c0d0", caret: "#d8dee9", sub: "#617b94", text: "#d8dee9", error: "#bf616a", errorExtra: "#793e44" },
  botanical: { bg: "#7b9c98", subAlt: "#6f8f8b", main: "#eaf1f3", caret: "#abc6c4", sub: "#495755", text: "#eaf1f3", error: "#f6c9b4", errorExtra: "#f59a71" },
  serika: { bg: "#e1e1e3", subAlt: "#d1d3d8", main: "#e2b714", caret: "#e2b714", sub: "#aaaeb3", text: "#323437", error: "#da3333", errorExtra: "#791717" },
} as const;

export type ThemeName = keyof typeof THEMES;

/** google: css2 family param; cyr: has cyrillic glyphs (lyrics are often russian) */
export const FONTS: { name: string; google?: string; cyr: boolean }[] = [
  { name: "Roboto Mono", google: "Roboto+Mono:wght@400;500;700", cyr: true },
  { name: "Cascadia Mono", google: "Cascadia+Mono:wght@400;700", cyr: true },
  { name: "JetBrains Mono", google: "JetBrains+Mono", cyr: true },
  { name: "Fira Code", google: "Fira+Code", cyr: true },
  { name: "IBM Plex Mono", google: "IBM+Plex+Mono", cyr: true },
  { name: "Source Code Pro", google: "Source+Code+Pro", cyr: true },
  { name: "Ubuntu Mono", google: "Ubuntu+Mono", cyr: true },
  { name: "PT Mono", google: "PT+Mono", cyr: true },
  { name: "Noto Sans Mono", google: "Noto+Sans+Mono", cyr: true },
  { name: "Space Mono", google: "Space+Mono", cyr: false },
  { name: "Inconsolata", google: "Inconsolata", cyr: false },
  { name: "Overpass Mono", google: "Overpass+Mono", cyr: false },
  { name: "Montserrat", google: "Montserrat", cyr: true },
  { name: "Nunito", google: "Nunito", cyr: true },
  { name: "Comfortaa", google: "Comfortaa", cyr: true },
  { name: "Ubuntu", google: "Ubuntu", cyr: true },
  { name: "Lexend Deca", google: "Lexend+Deca", cyr: false },
  { name: "Courier New", cyr: true },
  { name: "Comic Sans MS", cyr: true },
];

export type BgSize = "cover" | "contain" | "max";

export interface Settings {
  theme: ThemeName;
  font: string;
  easy: boolean;
  musicVol: number;
  scratchVol: number;
  /** positive = lyrics appear later */
  offsetMs: number;
  /** rem */
  fontSize: number;
  /** px, 0 = max */
  pageWidth: number;
  smoothCaret: boolean;
  liveStats: boolean;
  pauseOnBlur: boolean;
  bgUrl: string;
  bgSize: BgSize;
  bgBlur: number;
  bgBrightness: number;
  bgSaturate: number;
  bgOpacity: number;
}

const KEY = "monkeysing:settings";
const defaults: Settings = {
  theme: "serika_dark",
  font: "Roboto Mono",
  easy: true,
  musicVol: 0.8,
  scratchVol: 0.9,
  offsetMs: 0,
  fontSize: 2,
  pageWidth: 0,
  smoothCaret: true,
  liveStats: true,
  pauseOnBlur: true,
  bgUrl: "",
  bgSize: "cover",
  bgBlur: 0,
  bgBrightness: 1,
  bgSaturate: 1,
  bgOpacity: 1,
};

function load(): Partial<Settings> {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    if (s.theme && !(s.theme in THEMES)) delete s.theme;
    if (s.font && !FONTS.some((f) => f.name === s.font)) delete s.font;
    return s;
  } catch {
    return {};
  }
}

export const [settings, setSettings] = createStore<Settings>({ ...defaults, ...load() });
/** hovering a theme/font button previews it, like monkeytype */
export const [previewTheme, setPreviewTheme] = createSignal<ThemeName | null>(null);
export const [previewFont, setPreviewFont] = createSignal<string | null>(null);

const slug = (s: string) => s.toLowerCase().replace(/\s+/g, "-");

/** inject the google fonts stylesheet once per family (only fonts you actually use get loaded) */
export function ensureFont(name: string) {
  const f = FONTS.find((x) => x.name === name);
  if (!f?.google) return;
  const id = `font-${slug(name)}`;
  if (document.getElementById(id)) return;
  const link = document.createElement("link");
  link.id = id;
  link.rel = "stylesheet";
  link.href = `https://fonts.googleapis.com/css2?family=${f.google}&display=swap`;
  document.head.append(link);
}

export const fontStack = (name: string) => `"${name}", "Roboto Mono", ui-monospace, Consolas, monospace`;

createRoot(() => {
  createEffect(() => {
    const json = JSON.stringify(settings);
    try {
      localStorage.setItem(KEY, json);
    } catch {
      /* private mode */
    }
  });
  const root = document.documentElement.style;
  createEffect(() => {
    const t = THEMES[previewTheme() ?? settings.theme];
    for (const [k, v] of Object.entries(t)) root.setProperty(`--${k.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase())}`, v);
  });
  createEffect(() => {
    const name = previewFont() ?? settings.font;
    ensureFont(name);
    root.setProperty("--font", fontStack(name));
  });
  createEffect(() => root.setProperty("--fs", `${settings.fontSize}rem`));
  createEffect(() => root.setProperty("--page-width", settings.pageWidth ? `${settings.pageWidth}px` : "none"));
});
