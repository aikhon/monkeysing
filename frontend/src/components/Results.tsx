import { onCleanup, onMount } from "solid-js";
import type { Result } from "../core/engine";
import type { LoadedTrack } from "../App";
import { Icon } from "../ui";
import Chart from "./Chart";
import { mmss } from "./Search";

interface Props {
  track: LoadedTrack;
  result: Result;
  onRestart: () => void;
  onExit: () => void;
}

export default function Results(p: Props) {
  const r = p.result;
  let restartBtn!: HTMLButtonElement;
  let buttons!: HTMLDivElement;

  // tab focuses "ещё раз", enter presses whatever is focused (native), tab again moves on
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Tab" && !buttons.contains(document.activeElement)) {
      e.preventDefault();
      restartBtn.focus();
    } else if (e.key === "Escape") p.onExit();
  };
  onMount(() => window.addEventListener("keydown", onKey));
  onCleanup(() => window.removeEventListener("keydown", onKey));

  const completion = r.total ? Math.round((r.correct / r.total) * 100) : 0;

  return (
    <div class="result">
      <div class="res-top">
        <div class="stats-big">
          <div class="group">
            <div class="top">wpm</div>
            <div class="bottom big" data-tip={`${(r.correct / 5 / Math.max(r.time / 60, 1 / 60)).toFixed(2)} wpm`}>{r.wpm}</div>
          </div>
          <div class="group">
            <div class="top">acc</div>
            <div class="bottom big" data-tip={`${r.correct} верно · ${r.errors} ошибок · ${r.missed} пропущено, key acc ${r.keyAcc}%`}>{r.acc}%</div>
          </div>
          <div class="group">
            <div class="top">ритм</div>
            <div class="bottom big" data-tip="насколько вовремя набраны слова: 100% — в момент, когда их поют">{r.rhythm}%</div>
          </div>
        </div>
        <Chart samples={r.samples} lineText={r.lineText} />
      </div>

      <div class="stats-row">
        <div class="group test-type">
          <div class="top">тип</div>
          <div class="bottom small">
            karaoke {p.track.settingsLabel}
            <br />
            {p.track.meta.title}
            <br />
            <span class="sub">{p.track.meta.artists}</span>
          </div>
        </div>
        <div class="group">
          <div class="top">raw</div>
          <div class="bottom">{r.raw}</div>
        </div>
        <div class="group">
          <div class="top">символы</div>
          <div class="bottom" data-tip="верно / ошибок / пропущено / всего">
            {r.correct}/{r.errors}/{r.missed}/{r.total}
          </div>
        </div>
        <div class="group">
          <div class="top">consistency</div>
          <div class="bottom">{r.consistency}%</div>
        </div>
        <div class="group">
          <div class="top">допето</div>
          <div class="bottom">{completion}%</div>
        </div>
        <div class="group">
          <div class="top">скретчи</div>
          <div class="bottom">{r.scratches}</div>
        </div>
        <div class="group">
          <div class="top">время</div>
          <div class="bottom">{mmss(r.time)}</div>
        </div>
      </div>

      <div class="res-buttons" ref={buttons}>
        <button ref={restartBtn} class="tb icon-only" data-tip="ещё раз (tab + enter)" onClick={p.onRestart}>
          <Icon name="restart" />
        </button>
        <button class="tb icon-only" data-tip="другой трек (esc)" onClick={p.onExit}>
          <Icon name="next" />
        </button>
      </div>
    </div>
  );
}
