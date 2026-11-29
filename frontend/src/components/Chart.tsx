import { createMemo, createSignal, For, onCleanup, onMount, Show } from "solid-js";
import type { Sample } from "../core/engine";

const H = 210;
const PAD = { l: 44, r: 36, t: 12, b: 26 };

function niceStep(max: number, target = 4) {
  const raw = max / target;
  const mag = 10 ** Math.floor(Math.log10(raw || 1));
  const n = raw / mag;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * mag;
}

/** Catmull-Rom → cubic bezier, like chart.js tension */
function smooth(pts: [number, number][]) {
  if (!pts.length) return "";
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] ?? p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${c1} ${c2} ${p2}`;
  }
  return d;
}

export default function Chart(p: { samples: Sample[]; lineText: string[] }) {
  let box!: HTMLDivElement;
  const [w, setW] = createSignal(700);
  const [hover, setHover] = createSignal<number | null>(null);

  onMount(() => {
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(box);
    onCleanup(() => ro.disconnect());
  });

  const s = p.samples;
  const maxV = Math.max(10, ...s.map((x) => Math.max(x.wpm, x.raw)));
  const yStep = niceStep(maxV);
  const yMax = Math.ceil(maxV / yStep) * yStep;
  const eMax = Math.max(1, ...s.map((x) => x.err));
  const t0 = s[0]?.t ?? 0;
  const t1 = s[s.length - 1]?.t ?? 1;
  const xStep = niceStep(t1 - t0 || 1, 8);

  const x = (t: number) => PAD.l + ((t - t0) / (t1 - t0 || 1)) * (w() - PAD.l - PAD.r);
  const y = (v: number) => PAD.t + (1 - v / yMax) * (H - PAD.t - PAD.b);
  const ye = (v: number) => PAD.t + (1 - v / eMax) * (H - PAD.t - PAD.b);

  const wpmPath = createMemo(() => smooth(s.map((d) => [x(d.t), y(d.wpm)])));
  const rawPath = createMemo(() => smooth(s.map((d) => [x(d.t), y(d.raw)])));
  const yTicks = Array.from({ length: yMax / yStep + 1 }, (_, i) => i * yStep);
  const xTicks = createMemo(() => {
    const out: number[] = [];
    for (let t = Math.ceil(t0 / xStep) * xStep; t <= t1; t += xStep) out.push(t);
    return out;
  });
  const eTicks = eMax <= 4 ? Array.from({ length: eMax + 1 }, (_, i) => i) : [0, Math.round(eMax / 2), eMax];

  function onMove(e: MouseEvent) {
    const r = box.getBoundingClientRect();
    const t = t0 + ((e.clientX - r.left - PAD.l) / (w() - PAD.l - PAD.r)) * (t1 - t0);
    let best = 0;
    for (let i = 1; i < s.length; i++) if (Math.abs(s[i].t - t) < Math.abs(s[best].t - t)) best = i;
    setHover(s.length ? best : null);
  }

  return (
    <div class="chart" ref={box} onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
      <Show when={s.length > 1} fallback={<div class="chart-empty sub">слишком короткий заезд для графика</div>}>
        <svg width={w()} height={H}>
          <For each={yTicks}>
            {(v) => (
              <>
                <line x1={PAD.l} x2={w() - PAD.r} y1={y(v)} y2={y(v)} class="grid" />
                <text x={PAD.l - 8} y={y(v) + 4} text-anchor="end" class="tick">{v}</text>
              </>
            )}
          </For>
          <For each={eTicks}>
            {(v) => <text x={w() - PAD.r + 8} y={ye(v) + 4} class="tick">{v}</text>}
          </For>
          <For each={xTicks()}>
            {(t) => <text x={x(t)} y={H - 6} text-anchor="middle" class="tick">{Math.round(t)}</text>}
          </For>
          <text class="axis-label" transform={`translate(11 ${H / 2}) rotate(-90)`} text-anchor="middle">слов в минуту</text>
          <text class="axis-label" transform={`translate(${w() - 6} ${H / 2}) rotate(90)`} text-anchor="middle">ошибки</text>

          <path d={rawPath()} class="line-raw" pathLength="1" />
          <path d={wpmPath()} class="line-wpm" pathLength="1" />
          <For each={s.filter((d) => d.err)}>
            {(d) => {
              const cx = x(d.t), cy = ye(d.err), r = 3.5;
              return <path d={`M${cx - r},${cy - r}L${cx + r},${cy + r}M${cx + r},${cy - r}L${cx - r},${cy + r}`} class="err-x" />;
            }}
          </For>

          <Show when={hover() !== null}>
            {(() => {
              const d = () => s[hover()!];
              return (
                <>
                  <line x1={x(d().t)} x2={x(d().t)} y1={PAD.t} y2={H - PAD.b} class="hover-line" />
                  <circle cx={x(d().t)} cy={y(d().raw)} r="3.5" class="dot-raw" />
                  <circle cx={x(d().t)} cy={y(d().wpm)} r="4.5" class="dot-wpm" />
                </>
              );
            })()}
          </Show>
        </svg>

        <Show when={hover() !== null}>
          {(() => {
            const d = () => s[hover()!];
            const left = () => Math.min(x(d().t) + 14, w() - 200);
            return (
              <div class="chart-tip" style={{ left: `${left()}px` }}>
                <div class="tip-title">{d().t}s</div>
                <div><i class="sw wpm" />wpm: {d().wpm}</div>
                <div><i class="sw raw" />raw: {d().raw}</div>
                <div><i class="sw err" />ошибки: {d().err}</div>
                <Show when={p.lineText[d().line]}>
                  <div class="tip-line">«{p.lineText[d().line]}»</div>
                </Show>
              </div>
            );
          })()}
        </Show>
      </Show>
    </div>
  );
}
