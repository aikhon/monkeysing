import { createSignal, For, onCleanup, onMount, Show } from "solid-js";
import { api, type Health, type TrackMeta } from "../api";
import { Icon, toast } from "../ui";
import ConfigBar from "./ConfigBar";

interface Props {
  health: Health | null | "down";
  onPick: (t: TrackMeta) => void;
  onDemo: () => void;
  onLocal: (audio: File, lrc: File) => void;
}

export const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

// survives remounts, so going back to search keeps your results
const [q, setQ] = createSignal("");
const [results, setResults] = createSignal<TrackMeta[]>([]);

export default function Search(p: Props) {
  const [busy, setBusy] = createSignal(false);
  const [sel, setSel] = createSignal(0);
  const [drag, setDrag] = createSignal(false);
  const [localAudio, setLocalAudio] = createSignal<File | null>(null);
  const [localLrc, setLocalLrc] = createSignal<File | null>(null);
  let input!: HTMLInputElement;
  let fileInput!: HTMLInputElement;
  let list: HTMLUListElement | undefined;
  let timer: number | undefined;
  let ctrl: AbortController | undefined;
  let dragDepth = 0;

  const isFileDrag = (e: DragEvent) => !!e.dataTransfer?.types.includes("Files");
  const onDragEnter = (e: DragEvent) => {
    if (!isFileDrag(e)) return;
    e.preventDefault();
    dragDepth++;
    setDrag(true);
  };
  const onDragOver = (e: DragEvent) => isFileDrag(e) && e.preventDefault();
  const onDragLeave = () => {
    if (--dragDepth <= 0) {
      dragDepth = 0;
      setDrag(false);
    }
  };
  const onDrop = (e: DragEvent) => {
    if (!isFileDrag(e)) return;
    e.preventDefault();
    dragDepth = 0;
    setDrag(false);
    addFiles(e.dataTransfer?.files ?? null);
  };

  onMount(() => {
    input.focus();
    window.addEventListener("dragenter", onDragEnter);
    window.addEventListener("dragover", onDragOver);
    window.addEventListener("dragleave", onDragLeave);
    window.addEventListener("drop", onDrop);
  });
  onCleanup(() => {
    clearTimeout(timer);
    ctrl?.abort();
    window.removeEventListener("dragenter", onDragEnter);
    window.removeEventListener("dragover", onDragOver);
    window.removeEventListener("dragleave", onDragLeave);
    window.removeEventListener("drop", onDrop);
  });

  const h = () => (p.health && p.health !== "down" ? p.health : null);
  const online = () => !!h()?.yandex;

  function onInput(v: string) {
    setQ(v);
    clearTimeout(timer);
    if (!v.trim()) {
      ctrl?.abort();
      setResults([]);
      setBusy(false);
      return;
    }
    timer = window.setTimeout(run, 350);
  }

  async function run() {
    ctrl?.abort();
    ctrl = new AbortController();
    setBusy(true);
    try {
      const r = await api.search(q().trim(), ctrl.signal);
      setResults(r.tracks);
      setSel(0);
      if (!r.tracks.length) toast("ничего не нашлось", "notice", 2500);
    } catch (e) {
      if ((e as Error).name !== "AbortError") toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  function move(d: number) {
    setSel((i) => Math.max(0, Math.min(results().length - 1, i + d)));
    (list?.children[sel()] as HTMLElement | undefined)?.scrollIntoView({ block: "nearest" });
  }

  function onKeyDown(e: KeyboardEvent) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      move(1);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      move(-1);
    } else if (e.key === "Enter") {
      const t = results()[sel()];
      if (t?.lyrics) p.onPick(t);
      else if (t) toast("у этого трека нет текста", "notice", 2500);
      else if (q().trim()) run();
    } else if (e.key === "Escape") {
      onInput("");
    }
  }

  function addFiles(files: FileList | null) {
    if (!files) return;
    for (const f of files) {
      if (/\.(lrc|txt)$/i.test(f.name)) setLocalLrc(f);
      else if (f.type.startsWith("audio/") || /\.(mp3|ogg|oga|wav|flac|m4a|aac|opus|webm)$/i.test(f.name)) setLocalAudio(f);
    }
    const a = localAudio(), l = localLrc();
    if (a && l) p.onLocal(a, l);
    else if (a || l) toast(a ? "теперь закинь .lrc" : "теперь закинь аудио", "notice", 2500);
  }

  const sourceTip = () =>
    p.health === null ? "проверяю бэкенд…" : p.health === "down" ? "бэкенд не запущен" : online() ? "подключено" : "нет YANDEX_MUSIC_TOKEN в backend/.env";

  return (
    <div class="search-screen">
      <ConfigBar />

      <div class="search-center">
        <div class="source-row">
          <span class="tb static" classList={{ bad: p.health === "down" || (!!h() && !online()) }} data-tip={sourceTip()}>
            <Icon name="music" />
            яндекс музыка
          </span>
          <Show when={h()?.plus != null}>
            <span class="tb static" data-tip={h()!.plus ? "полные треки" : "без подписки доступны только 30-секундные превью"}>
              <Icon name="crown" />
              {h()!.plus ? "плюс" : "превью 30с"}
            </span>
          </Show>
        </div>

        <div class="searchbar" classList={{ disabled: !online(), busy: busy() }}>
          <Icon name="search" />
          <input
            ref={input}
            placeholder={online() ? "трек или исполнитель" : p.health === null ? "проверяю бэкенд…" : "поиск недоступен"}
            value={q()}
            disabled={!online()}
            onInput={(e) => onInput(e.currentTarget.value)}
            onKeyDown={onKeyDown}
            spellcheck={false}
            autocomplete="off"
          />
          <div class="search-progress" />
        </div>

        <Show
          when={results().length}
          fallback={
            <div class="alt-row">
              <button class="tb" onClick={p.onDemo}>
                <Icon name="play" /> демо
              </button>
              <button class="tb" onClick={() => fileInput.click()} data-tip="или перетащи аудио и .lrc в окно">
                <Icon name="upload" /> свои файлы
              </button>
              <Show when={localAudio() || localLrc()}>
                <span class="tb static picked">
                  {localAudio()?.name ?? "…"} + {localLrc()?.name ?? "…"}
                </span>
              </Show>
              <input ref={fileInput} type="file" multiple accept="audio/*,.lrc,.txt" hidden onChange={(e) => addFiles(e.currentTarget.files)} />
            </div>
          }
        >
          <ul class="results" ref={list}>
            <For each={results()}>
              {(t, i) => (
                <li
                  classList={{ sel: i() === sel(), nolyrics: !t.lyrics }}
                  style={{ "animation-delay": `${Math.min(i(), 12) * 18}ms` }}
                  onMouseMove={() => setSel(i())}
                  onClick={() => (t.lyrics ? p.onPick(t) : toast("у этого трека нет текста", "notice", 2500))}
                >
                  <div class="cover" style={{ "background-image": t.cover ? `url(${t.cover.replace("400x400", "100x100")})` : undefined }}>
                    <Icon name="play" />
                  </div>
                  <div class="meta">
                    <div class="title">
                      {t.title}
                      <Show when={t.explicit}><span class="badge">e</span></Show>
                    </div>
                    <div class="artists">{t.artists.join(", ")}{t.album ? ` · ${t.album}` : ""}</div>
                  </div>
                  <div class="tags">
                    <Show when={t.syncedLyrics} fallback={<span class="tag" classList={{ dim: !t.lyrics }}>{t.lyrics ? "текст" : "нет текста"}</span>}>
                      <span class="tag main">lrc</span>
                    </Show>
                    <span class="dur">{t.durationMs ? mmss(t.durationMs / 1000) : ""}</span>
                  </div>
                </li>
              )}
            </For>
          </ul>
          <div class="hint-line"><kbd>↑</kbd> <kbd>↓</kbd> выбор · <kbd>enter</kbd> играть · <kbd>esc</kbd> очистить</div>
        </Show>

        <Show when={p.health === "down"}>
          <div class="hint-line">
            запусти бэкенд: <code>cd backend && uvicorn app.main:app</code>
          </div>
        </Show>
      </div>

      <Show when={drag()}>
        <div class="drop-overlay">
          <Icon name="upload" />
          <div>отпусти аудио и .lrc</div>
        </div>
      </Show>
    </div>
  );
}
