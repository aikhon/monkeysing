import { For, Show } from "solid-js";

interface Props {
  cover?: string | null;
  /** receives the rotating <g>; caller drives its transform from rAF */
  ref?: (el: SVGGElement) => void;
  /** idle CSS spin instead of rAF driving */
  idle?: boolean;
  /** when defined, renders a tonearm that drops onto the record while true */
  spinning?: boolean;
  /** when given, renders a progress ring around the record; caller sets stroke-dashoffset (1 → 0) */
  ringRef?: (el: SVGCircleElement) => void;
  class?: string;
}

const GROOVES = Array.from({ length: 14 }, (_, i) => 44 + i * 3.6);
let uid = 0;

export default function Vinyl(p: Props) {
  const id = `v${uid++}`;
  return (
    <div class={`vinyl-wrap ${p.class ?? ""}`} classList={{ "has-arm": p.spinning !== undefined, playing: !!p.spinning }}>
      <svg class="vinyl" viewBox="0 0 200 200" aria-hidden="true">
        <defs>
          <clipPath id={`${id}-label`}>
            <circle cx="100" cy="100" r="34" />
          </clipPath>
          <radialGradient id={`${id}-disc`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="#1c1c1c" />
            <stop offset="100%" stop-color="#0b0b0b" />
          </radialGradient>
          <linearGradient id={`${id}-shine`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#fff" stop-opacity="0" />
            <stop offset="45%" stop-color="#fff" stop-opacity="0.09" />
            <stop offset="55%" stop-color="#fff" stop-opacity="0" />
            <stop offset="100%" stop-color="#fff" stop-opacity="0.05" />
          </linearGradient>
        </defs>
        <g ref={p.ref} classList={{ "vinyl-spin": !!p.idle }}>
          <circle cx="100" cy="100" r="98" fill={`url(#${id}-disc)`} />
          <For each={GROOVES}>
            {(r) => <circle cx="100" cy="100" r={r} fill="none" stroke="#fff" stroke-opacity="0.045" stroke-width="0.6" />}
          </For>
          <circle cx="100" cy="100" r="36" fill="var(--main)" />
          {p.cover ? (
            <image href={p.cover} x="66" y="66" width="68" height="68" clip-path={`url(#${id}-label)`} preserveAspectRatio="xMidYMid slice" />
          ) : (
            <>
              <circle cx="100" cy="100" r="26" fill="none" stroke="var(--bg)" stroke-opacity="0.25" stroke-width="1" />
              <text x="100" y="86" text-anchor="middle" font-size="7" font-weight="700" fill="var(--bg)" font-family="Roboto Mono, monospace">
                monkeysing
              </text>
            </>
          )}
          <rect x="98.5" y="68" width="3" height="8" rx="1.5" fill="var(--bg)" opacity="0.5" />
          <circle cx="100" cy="100" r="3.2" fill="var(--bg)" />
        </g>
        <circle cx="100" cy="100" r="98" fill={`url(#${id}-shine)`} pointer-events="none" />
      </svg>
      <Show when={p.ringRef}>
        <svg class="vinyl-ring" viewBox="0 0 100 100" aria-hidden="true">
          <circle cx="50" cy="50" r="47" class="ring-track" />
          <circle ref={p.ringRef} cx="50" cy="50" r="47" class="ring-fill" pathLength="1" transform="rotate(-90 50 50)" />
        </svg>
      </Show>
      <Show when={p.spinning !== undefined}>
        <svg class="tonearm" viewBox="0 0 60 140" aria-hidden="true">
          <circle cx="44" cy="14" r="10" fill="var(--sub-alt)" stroke="var(--sub)" stroke-width="2" />
          <circle cx="44" cy="14" r="3" fill="var(--sub)" />
          <path d="M44 14 L44 92 L26 118" fill="none" stroke="var(--sub)" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" />
          <rect x="16" y="112" width="16" height="11" rx="2" transform="rotate(35 24 117)" fill="var(--main)" />
        </svg>
      </Show>
    </div>
  );
}
