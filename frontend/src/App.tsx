import { createEffect, createSignal, Match, onMount, Show, Switch } from "solid-js";
import { api, type Health, type TrackMeta } from "./api";
import { Deck } from "./core/deck";
import { makeDemo } from "./core/demo";
import type { Result } from "./core/engine";
import { recordId, submit, type Outcome } from "./core/records";
import { looksLikeLRC, parseLRC, spreadPlain, type Line } from "./core/lrc";
import { previewTheme, settings } from "./settings";
import { focus, Icon, setFocus, toast, Toasts } from "./ui";
import Game from "./components/Game";
import Results from "./components/Results";
import Search from "./components/Search";
import SettingsPage from "./components/SettingsPage";
import Vinyl from "./components/Vinyl";

export interface LoadedTrack {
  /** key: stable id of the track for personal records */
  meta: { key: string; title: string; artists: string; cover: string | null; source: string };
  lines: Line[];
  buffer: AudioBuffer;
  preview: boolean;
  synced: boolean;
  settingsLabel: string;
}

type Screen =
  | { name: "search" }
  | { name: "loading"; label: string }
  | { name: "game"; track: LoadedTrack; run: number }
  | { name: "results"; track: LoadedTrack; result: Result; record: Outcome | null }
  | { name: "settings" };

const FADE_MS = 125; // monkeytype's page transition speed
const VERSION = "v0.1.0";

export default function App() {
  const deck = new Deck();
  const [screen, setScreen] = createSignal<Screen>({ name: "search" });
  const [fading, setFading] = createSignal(false);
  const [health, setHealth] = createSignal<Health | null | "down">(null);
  let back: Screen = { name: "search" };
  let token = 0;

  onMount(() => api.health().then(setHealth, () => setHealth("down")));
  createEffect(() => deck.setVolume(settings.musicVol));

  /** fade out → swap → fade in */
  function go(next: Screen) {
    const t = ++token;
    setFocus(false);
    setFading(true);
    setTimeout(() => {
      if (t !== token) return;
      setScreen(next);
      requestAnimationFrame(() => t === token && setFading(false));
    }, FADE_MS);
  }

  const label = () => (settings.easy ? "лёгкий" : "строгий");
  const online = () => {
    const h = health();
    return h !== null && h !== "down" && h.yandex;
  };

  function prepare(meta: LoadedTrack["meta"], text: string, buffer: AudioBuffer, preview: boolean, synced: boolean): LoadedTrack {
    const lines = synced ? parseLRC(text) : spreadPlain(text, buffer.duration);
    if (!lines.some((l) => l.text)) throw new Error("в тексте нет ни одной строки");
    deck.load(buffer);
    return { meta, lines, buffer, preview, synced, settingsLabel: label() };
  }

  async function load(what: string, fn: () => Promise<LoadedTrack>) {
    go({ name: "loading", label: what });
    try {
      const track = await fn();
      if (track.preview) toast("доступно только 30-секундное превью: нет подписки плюс", "notice");
      if (!track.synced) toast("синхронного текста нет, строки разложены по треку равномерно", "notice");
      go({ name: "game", track, run: Date.now() });
    } catch (e) {
      toast((e as Error).message, "error", 6000);
      go({ name: "search" });
    }
  }

  const pickRemote = (t: TrackMeta) =>
    load(`${t.artists.join(", ")} — ${t.title}`, async () => {
      const [ly, au] = await Promise.all([api.lyrics(t.id), api.audio(t.id)]);
      const buffer = await deck.decode(au.data);
      return prepare({ key: `ym:${t.id}`, title: t.title, artists: t.artists.join(", "), cover: t.cover, source: ly.source }, ly.lrc, buffer, au.preview, ly.synced);
    });

  const pickDemo = () =>
    load("twinkle twinkle little star", async () => {
      const { buffer, lrc } = await makeDemo();
      return prepare({ key: "demo", title: "Twinkle, Twinkle, Little Star", artists: "demo · public domain", cover: null, source: "demo" }, lrc, buffer, false, true);
    });

  const pickLocal = (audio: File, lrcFile: File) =>
    load(audio.name, async () => {
      const [buf, text] = await Promise.all([audio.arrayBuffer(), lrcFile.text()]);
      const buffer = await deck.decode(buf);
      const ti = text.match(/^\[ti:(.*)\]/im)?.[1]?.trim();
      const ar = text.match(/^\[ar:(.*)\]/im)?.[1]?.trim();
      const title = ti || audio.name.replace(/\.[^.]+$/, "");
      const artists = ar || "локальный файл";
      const key = `local:${title}|${artists}|${Math.round(buffer.duration)}`;
      return prepare({ key, title, artists, cover: null, source: "local" }, text, buffer, false, looksLikeLRC(text));
    });

  const restart = (track: LoadedTrack) => {
    deck.stop();
    deck.load(track.buffer);
    go({ name: "game", track: { ...track, settingsLabel: label() }, run: Date.now() });
  };
  /** checks the run against the record once, so revisiting the results doesn't resubmit it */
  function finished(track: LoadedTrack, result: Result) {
    const record = result.complete ? submit(recordId(track.meta.key, settings.easy, track.preview), result) : null;
    if (record?.isNew && record.previous) toast(`новый рекорд: ${record.score} (было ${record.previous.score})`, "success");
    go({ name: "results", track, result, record });
  }

  const home = () => {
    deck.stop();
    go({ name: "search" });
  };
  const openSettings = () => {
    const s = screen();
    if (s.name === "settings") return;
    back = s.name === "results" ? s : { name: "search" };
    deck.stop();
    go({ name: "settings" });
  };

  const is = <N extends Screen["name"]>(n: N) => {
    const s = screen();
    return s.name === n ? (s as Extract<Screen, { name: N }>) : false;
  };

  return (
    <div class="app" classList={{ "focus-mode": focus() }} onMouseMove={() => focus() && setFocus(false)}>
      <Show when={settings.bgUrl}>
        <div
          class="custom-bg"
          classList={{ [`size-${settings.bgSize}`]: true }}
          style={{
            "background-image": `url(${JSON.stringify(settings.bgUrl)})`,
            filter: `blur(${settings.bgBlur}rem) brightness(${settings.bgBrightness}) saturate(${settings.bgSaturate})`,
            opacity: settings.bgOpacity,
          }}
        />
      </Show>
      <header>
        <div class="head-left">
          <button class="logo" onClick={home}>
            <svg viewBox="0 0 32 32" class="logo-icon">
              <circle cx="16" cy="16" r="14" fill="none" stroke="currentColor" stroke-width="3" />
              <circle cx="16" cy="16" r="8.5" fill="none" stroke="currentColor" stroke-width="1.5" opacity="0.6" />
              <circle cx="16" cy="16" r="4" fill="currentColor" />
            </svg>
            <span class="logo-text">
              <span class="logo-top">scratch &amp; type</span>
              monkeysing
            </span>
          </button>
          <nav>
            <button class="tb icon-only" data-tip="играть" onClick={home}>
              <Icon name="keyboard" />
            </button>
            <button class="tb icon-only" data-tip="о проекте" onClick={() => toast("караоке-тайпинг: строки идут в такт песне, ошибка запускает скретч. по мотивам monkeytype от Miodec, GPL-3.0.", "notice", 7000)}>
              <Icon name="info" />
            </button>
            <button class="tb icon-only" data-tip="настройки" onClick={openSettings}>
              <Icon name="settings" />
            </button>
          </nav>
        </div>
        <div class="head-right">
          <span
            class="tb static backend"
            data-tip={(() => {
              const h = health();
              return h === null ? "проверяю…" : h === "down" ? "бэкенд не запущен" : h.yandex ? (h.plus ? "подписка плюс: полные треки" : "без плюса: только превью") : "нет YANDEX_MUSIC_TOKEN";
            })()}
          >
            <span class="led" classList={{ on: online(), off: health() === "down" }} />
            {/* hotlinked, not bundled: the logo is Yandex's trademark, not GPL */}
            <img
              class="ym-logo"
              classList={{ offline: !online() }}
              src="https://music.yandex.ru/favicon.svg"
              alt=""
              referrerpolicy="no-referrer"
              onError={(e) => e.currentTarget.remove()}
            />
            yandex music
          </span>
        </div>
      </header>

      <main classList={{ fading: fading() }}>
        <Switch>
          <Match when={is("search")}>
            <Search health={health()} onPick={pickRemote} onDemo={pickDemo} onLocal={pickLocal} />
          </Match>
          <Match when={is("loading")}>
            {(s) => (
              <div class="loading">
                <Vinyl idle class="loading-vinyl" />
                <div class="loading-bar"><div /></div>
                <div class="sub">{s().label}</div>
              </div>
            )}
          </Match>
          <Match when={is("game")} keyed>
            {(s) => (
              <Game
                deck={deck}
                track={s.track}
                onFinish={(result) => finished(s.track, result)}
                onRestart={() => restart(s.track)}
                onExit={home}
              />
            )}
          </Match>
          <Match when={is("results")} keyed>
            {(s) => <Results track={s.track} result={s.result} record={s.record} onRestart={() => restart(s.track)} onExit={home} />}
          </Match>
          <Match when={is("settings")}>
            <SettingsPage onBack={() => go(back)} />
          </Match>
        </Switch>
      </main>

      <footer>
        <div class="keytips">
          <div><kbd>tab › enter</kbd> - заново</div>
          <div><kbd>esc</kbd> - пауза / назад</div>
        </div>
        <div class="foot-row">
          <div class="foot-links">
            <a class="tb" href="https://github.com/monkeytypegame/monkeytype" target="_blank" rel="noreferrer" data-tip="monkeytype от Miodec, спасибо!">
              <Icon name="code" />monkeytype
            </a>
            <span class="tb static" data-tip="по мотивам monkeytype, та же лицензия">
              <Icon name="file" />gpl-3.0
            </span>
          </div>
          <div class="foot-links">
            <button class="tb" onClick={openSettings}>
              <Icon name="palette" />{(previewTheme() ?? settings.theme).replace(/_/g, " ")}
            </button>
            <span class="tb static">
              <Icon name="branch" />{VERSION}
            </span>
          </div>
        </div>
      </footer>

      <Toasts />
    </div>
  );
}
