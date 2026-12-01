import { createEffect, createSignal, For, Index, on, onCleanup, onMount, Show } from "solid-js";
import type { Deck } from "../core/deck";
import { Engine, normKey, type GameLine, type Result, type Stats } from "../core/engine";
import { settings } from "../settings";
import { Icon, setFocus } from "../ui";
import type { LoadedTrack } from "../App";
import ConfigBar from "./ConfigBar";
import { mmss } from "./Search";
import Vinyl from "./Vinyl";

interface Props {
  deck: Deck;
  track: LoadedTrack;
  onFinish: (r: Result) => void;
  onRestart: () => void;
  onExit: () => void;
}

type Phase = "ready" | "playing" | "paused";

export default function Game(p: Props) {
  const deck = p.deck;
  const eng = new Engine(p.track.lines, p.track.buffer.duration, settings.easy);

  const [rev, setRev] = createSignal(0);
  const bump = () => setRev((r) => r + 1);
  const [active, setActive] = createSignal(-1);
  const [phase, setPhase] = createSignal<Phase>("ready");
  const [live, setLive] = createSignal<Stats>({ wpm: 0, acc: 100, keyAcc: 100, rhythm: 100 });
  const [clock, setClock] = createSignal(0);
  const [typing, setTyping] = createSignal(false);

  let vinylG: SVGGElement | undefined;
  let ringEl: SVGCircleElement | undefined;
  let linesEl!: HTMLDivElement;
  let caretEl!: HTMLDivElement;
  let progEl!: HTMLDivElement;
  let restartBtn!: HTMLButtonElement;
  let lineBarEl: HTMLDivElement | undefined;
  let raf = 0;
  let lastTs = performance.now();
  let liveAt = 0;
  let angle = 0;
  let vel = 0;
  let kickAt = -1e9;
  let typingTimer: number | undefined;
  let finished = false;

  const lyricNow = () => deck.time() - settings.offsetMs / 1000;

  function frame(ts: number) {
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;

    if (phase() === "playing") {
      const now = lyricNow();
      if (eng.update(now)) {
        setActive(eng.active);
        bump();
      }
      eng.sample(now);
      const l = eng.current;
      const left = l && l.target && l.pos < l.target.length ? 1 - (now - l.t) / Math.max(0.1, l.end - l.t) : 0;
      if (lineBarEl) lineBarEl.style.transform = `scaleX(${Math.max(0, Math.min(1, left))})`;
      const prog = deck.time() / deck.duration;
      progEl.style.transform = `scaleX(${prog})`;
      if (ringEl) ringEl.style.strokeDashoffset = String(1 - prog);
      if (ts - liveAt > 250) {
        liveAt = ts;
        setLive(eng.stats(now));
        setClock(deck.time());
      }
      if (deck.time() >= deck.duration - 0.03) return finish();
    }

    // vinyl physics: steady 200°/s, yanked back on scratch
    const since = (ts - kickAt) / 1000;
    if (since < 0.16) vel = -760;
    else if (since < 0.3) vel = 520;
    else vel += ((phase() === "playing" ? 200 : 0) - vel) * Math.min(1, dt * 5);
    angle = (angle + vel * dt) % 360;
    vinylG?.setAttribute("transform", `rotate(${angle} 100 100)`);

    raf = requestAnimationFrame(frame);
  }

  async function start() {
    deck.setVolume(settings.musicVol);
    await deck.play();
    lastTs = performance.now();
    setPhase("playing");
  }

  function pause() {
    if (phase() !== "playing") return;
    deck.pause();
    setPhase("paused");
    setFocus(false);
  }

  function togglePause() {
    if (phase() === "playing") pause();
    else if (phase() === "paused") start();
  }

  function finish() {
    if (finished) return;
    finished = true;
    const now = lyricNow();
    deck.stop();
    setFocus(false);
    p.onFinish(eng.finish(now));
  }

  function onError() {
    if (deck.scratch(settings.scratchVol)) {
      eng.scratches++;
      kickAt = performance.now();
    }
    (linesEl.children[eng.active] as HTMLElement | undefined)?.animate(
      [{ transform: "translateX(0)" }, { transform: "translateX(-4px)" }, { transform: "translateX(3px)" }, { transform: "translateX(0)" }],
      { duration: 160, easing: "ease-out" },
    );
  }

  function onKey(e: KeyboardEvent) {
    const onRestartBtn = document.activeElement === restartBtn;
    // monkeytype-style: tab only focuses the restart button, enter presses it
    if (e.key === "Tab") {
      e.preventDefault();
      if (onRestartBtn) restartBtn.blur();
      else restartBtn.focus();
      return;
    }
    if (onRestartBtn && e.key === "Enter") return; // native button click
    if (e.key === "Escape") {
      e.preventDefault();
      return phase() === "ready" ? p.onExit() : togglePause();
    }
    if (e.metaKey || (e.ctrlKey && !e.altKey)) return; // keep AltGr layouts working
    if (e.key.length !== 1 && e.key !== "Enter") return;
    (document.activeElement as HTMLElement | null)?.blur?.(); // a focused button must not eat space
    if (phase() === "ready" || phase() === "paused") {
      e.preventDefault();
      return void start();
    }
    if (e.key.length !== 1) return;
    e.preventDefault();
    setFocus(true);
    setTyping(true);
    clearTimeout(typingTimer);
    typingTimer = window.setTimeout(() => setTyping(false), 600);
    const r = eng.key(normKey(e.key, settings.easy), lyricNow());
    if (r === "ignore") return;
    bump();
    if (r === "err") onError();
  }

  const onBlur = () => settings.pauseOnBlur && pause();

  /** scroll active line into place and move the caret onto the current letter */
  function layout() {
    const a = active();
    const lineEl = linesEl.children[Math.max(0, a)] as HTMLElement | undefined;
    if (lineEl) linesEl.style.transform = `translateY(${-lineEl.offsetTop}px)`;
    const l = eng.lines[a];
    if (!lineEl || !l?.target) {
      caretEl.style.opacity = "0";
      return;
    }
    const spans = lineEl.querySelectorAll<HTMLElement>(".letters > span");
    const sp = spans[Math.min(l.pos, spans.length - 1)];
    if (!sp) return;
    const x = sp.offsetLeft + (l.pos >= spans.length ? sp.offsetWidth : 0);
    caretEl.style.opacity = "1";
    caretEl.style.height = `${sp.offsetHeight * 0.9}px`;
    caretEl.style.transform = `translate(${x}px, ${lineEl.offsetTop + sp.offsetTop + sp.offsetHeight * 0.05}px)`;
  }

  createEffect(on([rev, active], layout));
  createEffect(on(() => settings.fontSize, () => requestAnimationFrame(layout), { defer: true }));

  onMount(() => {
    window.addEventListener("keydown", onKey);
    window.addEventListener("blur", onBlur);
    window.addEventListener("resize", layout);
    raf = requestAnimationFrame(frame);
  });
  onCleanup(() => {
    window.removeEventListener("keydown", onKey);
    window.removeEventListener("blur", onBlur);
    window.removeEventListener("resize", layout);
    cancelAnimationFrame(raf);
    clearTimeout(typingTimer);
    setFocus(false);
    deck.stop();
  });

  const letterClass = (l: GameLine, i: number, j: number) => {
    rev();
    const a = active();
    if (j < l.pos) return l.errAt.has(j) ? "fixed" : "ok";
    if (i === a && j === l.pos && l.errAt.has(j)) return "err";
    if (i < a) return "miss";
    return "";
  };
  const lineDone = (l: GameLine) => (rev(), !!l.target && l.pos >= l.target.length);

  return (
    <div class="game">
      <ConfigBar class={phase() === "playing" ? "faded" : ""} onEasy={p.onRestart} />

      <div class="game-center">

      <div class="track-row">
          <Vinyl
            cover={p.track.meta.cover}
            ref={(el) => (vinylG = el)}
            ringRef={(el) => (ringEl = el)}
            class="game-vinyl"
            spinning={phase() === "playing"}
          />
          <div class="track-meta">
            <span class="track-title">{p.track.meta.title}</span>
            <span class="track-artist">{p.track.meta.artists}</span>
            <span class="flags">
              <span class="tag">{p.track.meta.source}</span>
              <Show when={p.track.preview}><span class="tag warn">превью 30с</span></Show>
              <Show when={!p.track.synced}><span class="tag warn">тайминги примерные</span></Show>
            </span>
          </div>
      </div>

      <div class="typing-area">

        <div class="live-mini" classList={{ hidden: phase() === "ready" || !settings.liveStats }}>
          <span>{mmss(clock())}</span>
          <span>{live().wpm}</span>
          <span>{live().acc}%</span>
          <span class="rhythm" data-tip="ритм: слова в такт песне">
            <Icon name="music" />
            {live().rhythm}%
          </span>
          <span class="scratches" classList={{ bumped: (rev(), eng.scratches > 0) }}>
            <Icon name="disc" />
            {(rev(), eng.scratches)}
          </span>
        </div>

        <div class="lyrics" classList={{ blurred: phase() !== "playing" }}>
          <div ref={linesEl} class="lines">
            <For each={eng.lines}>
              {(l, i) => (
                <div
                  class="line"
                  classList={{
                    active: i() === active(),
                    past: i() < active(),
                    next: i() === active() + 1 || (active() < 0 && i() === 0),
                    inst: !l.target,
                    done: lineDone(l),
                  }}
                >
                  <Show when={l.target} fallback={<span class="inst-mark">♪ ♪ ♪</span>}>
                    <span class="letters">
                      <Index each={[...l.target]}>{(ch, j) => <span class={letterClass(l, i(), j)}>{ch()}</span>}</Index>
                    </span>
                  </Show>
                  <Show when={i() === active() && l.target}>
                    <div class="line-bar"><div ref={lineBarEl} class="line-bar-fill" /></div>
                  </Show>
                </div>
              )}
            </For>
            <div ref={caretEl} class="caret" classList={{ smooth: settings.smoothCaret, typing: typing() }} />
          </div>
          <Show when={active() < 0 && phase() === "playing"}>
            <div class="intro">♪ вступление</div>
          </Show>
        </div>

        <Show when={phase() !== "playing"}>
          <div class="overlay" onClick={() => start()}>
            <Show
              when={phase() === "ready"}
              fallback={
                <div class="overlay-box pause-box" onClick={(e) => e.stopPropagation()}>
                  <div class="overlay-title"><Icon name="pause" />пауза</div>
                  <div class="overlay-actions">
                    <button class="button" onClick={() => start()}><Icon name="play" /> продолжить</button>
                    <button class="button" onClick={p.onRestart}><Icon name="restart" /> заново</button>
                    <button class="button" onClick={finish}><Icon name="next" /> к результатам</button>
                    <button class="button" onClick={p.onExit}><Icon name="back" /> к поиску</button>
                  </div>
                  <div class="hint">любая клавиша, чтобы продолжить</div>
                </div>
              }
            >
              <div class="overlay-box">
                <div class="focus-warning"><Icon name="pointer" />нажми любую клавишу, чтобы начать</div>
              </div>
            </Show>
          </div>
        </Show>
      </div>

      <div class="progress"><div ref={progEl} class="progress-fill" /></div>

      <button ref={restartBtn} class="tb icon-only restart-btn" data-tip="заново (tab › enter)" onClick={p.onRestart}>
        <Icon name="restart" />
      </button>
      </div>
    </div>
  );
}
