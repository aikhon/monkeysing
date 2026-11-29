import { For } from "solid-js";
import { settings, setSettings } from "../settings";
import { Icon } from "../ui";

export const SCRATCH_LEVELS: [string, number][] = [
  ["выкл", 0],
  ["тихо", 0.45],
  ["средне", 0.9],
  ["громко", 1.3],
];

/** monkeytype-style test config: a row of separate pills */
export default function ConfigBar(p: { onEasy?: () => void; class?: string }) {
  const noFocus = (e: MouseEvent) => e.preventDefault(); // keep keyboard focus on the test
  const setEasy = (v: boolean) => {
    if (settings.easy === v) return;
    setSettings("easy", v);
    p.onEasy?.();
  };
  const offset = (d: number) => setSettings("offsetMs", (v) => (d ? v + d : 0));

  return (
    <div class={`config-bar ${p.class ?? ""}`} onMouseDown={noFocus}>
      <div class="pill">
        <button class="tb" classList={{ active: settings.easy }} onClick={() => setEasy(true)}>
          <Icon name="feather" />
          лёгкий
        </button>
        <button class="tb" classList={{ active: !settings.easy }} onClick={() => setEasy(false)}>
          <Icon name="font" />
          строгий
        </button>
      </div>
      <div class="pill">
        <span class="tb label" data-tip="громкость скретча">
          <Icon name="disc" />
          скретч
        </span>
        <For each={SCRATCH_LEVELS}>
          {([label, v]) => (
            <button class="tb" classList={{ active: settings.scratchVol === v }} onClick={() => setSettings("scratchVol", v)}>
              {label}
            </button>
          )}
        </For>
      </div>
      <div class="pill">
        <span class="tb label" data-tip="сдвиг текста относительно музыки">
          <Icon name="timer" />
          сдвиг
        </span>
        <button class="tb" onClick={() => offset(-50)}>−50</button>
        <button class="tb offset" classList={{ active: settings.offsetMs !== 0 }} onClick={() => offset(0)}>
          {settings.offsetMs > 0 ? "+" : ""}
          {settings.offsetMs}ms
        </button>
        <button class="tb" onClick={() => offset(50)}>+50</button>
      </div>
    </div>
  );
}
