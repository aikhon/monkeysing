import { createSignal, For, Index } from "solid-js";
// Font Awesome Free solid icons (CC BY 4.0), the same set monkeytype uses.
// Named imports are tree-shaken: only these paths end up in the bundle.
import {
  faArrowLeft,
  faArrowPointer,
  faArrowsLeftRight,
  faChartLine,
  faChevronRight,
  faClock,
  faCode,
  faCodeBranch,
  faCompactDisc,
  faCrown,
  faEye,
  faFeather,
  faFileContract,
  faFont,
  faGear,
  faICursor,
  faImage,
  faInfo,
  faKeyboard,
  faMagnifyingGlass,
  faMusic,
  faPalette,
  faPause,
  faPlay,
  faRotateRight,
  faTextHeight,
  faTriangleExclamation,
  faUpload,
  faVolumeHigh,
  type IconDefinition,
} from "@fortawesome/free-solid-svg-icons";

/** focus mode: header/footer fade out while typing, come back on mouse move */
export const [focus, setFocus] = createSignal(false);

type Kind = "error" | "notice" | "success";
interface Toast {
  id: number;
  msg: string;
  kind: Kind;
  leaving: boolean;
}

const [toasts, setToasts] = createSignal<Toast[]>([]);
let seq = 0;

function dismiss(id: number) {
  setToasts((ts) => ts.map((t) => (t.id === id ? { ...t, leaving: true } : t)));
  setTimeout(() => setToasts((ts) => ts.filter((t) => t.id !== id)), 200);
}

export function toast(msg: string, kind: Kind = "notice", ms = 4500) {
  const id = ++seq;
  setToasts((ts) => [...ts, { id, msg, kind, leaving: false }]);
  setTimeout(() => dismiss(id), ms);
}

const TITLE: Record<Kind, string> = { error: "ошибка", notice: "заметка", success: "готово" };

export function Toasts() {
  return (
    <div class="toasts">
      <For each={toasts()}>
        {(t) => (
          <div class={`toast ${t.kind}`} classList={{ leaving: t.leaving }} onClick={() => dismiss(t.id)}>
            <div class="toast-title">{TITLE[t.kind]}</div>
            <div>{t.msg}</div>
          </div>
        )}
      </For>
    </div>
  );
}

const ICONS = {
  search: faMagnifyingGlass,
  settings: faGear,
  keyboard: faKeyboard,
  info: faInfo,
  restart: faRotateRight,
  next: faChevronRight,
  back: faArrowLeft,
  palette: faPalette,
  branch: faCodeBranch,
  code: faCode,
  file: faFileContract,
  disc: faCompactDisc,
  timer: faClock,
  feather: faFeather,
  font: faFont,
  play: faPlay,
  pause: faPause,
  upload: faUpload,
  pointer: faArrowPointer,
  volume: faVolumeHigh,
  eye: faEye,
  chart: faChartLine,
  caret: faICursor,
  textHeight: faTextHeight,
  width: faArrowsLeftRight,
  image: faImage,
  music: faMusic,
  crown: faCrown,
  warn: faTriangleExclamation,
} satisfies Record<string, IconDefinition>;

export type IconName = keyof typeof ICONS;

/** fixed-width (like fa-fw) solid icon */
export const Icon = (p: { name: IconName; class?: string }) => {
  const def = () => ICONS[p.name].icon;
  const paths = () => {
    const d = def()[4];
    return Array.isArray(d) ? d : [d];
  };
  return (
    <svg class={`icon ${p.class ?? ""}`} viewBox={`0 0 ${def()[0]} ${def()[1]}`} fill="currentColor" aria-hidden="true">
      <Index each={paths()}>{(d) => <path d={d()} />}</Index>
    </svg>
  );
};
