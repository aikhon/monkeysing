import { createSignal, For, type JSX, onCleanup, onMount, Show } from "solid-js";
import {
  ensureFont,
  fontStack,
  FONTS,
  previewFont,
  previewTheme,
  setPreviewFont,
  setPreviewTheme,
  settings,
  setSettings,
  THEMES,
  type Settings,
  type ThemeName,
} from "../settings";
import { Icon, type IconName, toast } from "../ui";
import { SCRATCH_LEVELS } from "./ConfigBar";

function Section(p: { icon: IconName; title: string; desc: JSX.Element; wide?: boolean; children: JSX.Element }) {
  return (
    <div class="section" classList={{ wide: p.wide }}>
      <div class="section-title">
        <Icon name={p.icon} />
        {p.title}
      </div>
      <div class="section-desc">{p.desc}</div>
      <div class="section-body">{p.children}</div>
    </div>
  );
}

function Opts<K extends keyof Settings>(p: { key: K; options: [string, Settings[K]][] }) {
  return (
    <div class="opts" style={{ "grid-template-columns": `repeat(${p.options.length}, 1fr)` }}>
      <For each={p.options}>
        {([label, v]) => (
          <button class="button" classList={{ active: settings[p.key] === v }} onClick={() => setSettings(p.key, v as never)}>
            {label}
          </button>
        )}
      </For>
    </div>
  );
}

function Slider(p: { label: string; key: "bgBlur" | "bgBrightness" | "bgSaturate" | "bgOpacity"; min: number; max: number; step: number }) {
  return (
    <label class="slider">
      <span class="slider-label">{p.label}</span>
      <input type="range" min={p.min} max={p.max} step={p.step} value={settings[p.key]} onInput={(e) => setSettings(p.key, +e.currentTarget.value)} />
      <span class="slider-val">{settings[p.key]}</span>
    </label>
  );
}

const ONOFF: [string, boolean][] = [
  ["выкл", false],
  ["вкл", true],
];

export default function SettingsPage(p: { onBack: () => void }) {
  const [bgDraft, setBgDraft] = createSignal(settings.bgUrl);
  onMount(() => FONTS.forEach((f) => ensureFont(f.name))); // so the buttons can render in their own font
  onCleanup(() => {
    setPreviewTheme(null);
    setPreviewFont(null);
  });

  const applyBg = () => {
    const url = bgDraft().trim();
    if (url && !/^https?:\/\//i.test(url)) return toast("нужна ссылка http(s) на картинку", "error");
    setSettings("bgUrl", url);
    if (url) toast("фон установлен", "success", 2000);
  };

  return (
    <div class="settings-page">
      <div class="settings-head">
        <button class="tb" onClick={p.onBack}>
          <Icon name="back" />
          назад
        </button>
      </div>

      <div class="group-title">поведение</div>
      <Section icon="feather" title="лёгкий режим" desc="без регистра и пунктуации, ё считается как е, типографские апострофы как обычные.">
        <Opts key="easy" options={ONOFF} />
      </Section>
      <Section icon="timer" title="сдвиг текста" desc="если строки появляются раньше или позже вокала. плюс значит позже. то же самое есть в пилюле над игрой.">
        <div class="offset-row">
          <button class="button" onClick={() => setSettings("offsetMs", (v) => v - 10)}>−10</button>
          <input type="number" step="10" value={settings.offsetMs} onChange={(e) => setSettings("offsetMs", Math.round(+e.currentTarget.value || 0))} />
          <button class="button" onClick={() => setSettings("offsetMs", (v) => v + 10)}>+10</button>
        </div>
      </Section>
      <Section icon="pause" title="пауза при потере фокуса" desc="ставить трек на паузу, если переключился на другое окно.">
        <Opts key="pauseOnBlur" options={ONOFF} />
      </Section>

      <div class="group-title">звук</div>
      <Section icon="volume" title="громкость музыки" desc="основная дорожка.">
        <Opts key="musicVol" options={[["тихо", 0.3], ["средне", 0.55], ["громко", 0.8], ["макс", 1]]} />
      </Section>
      <Section icon="disc" title="громкость скретча" desc="насколько громко пластинку дёргает на ошибке. музыка под скретчем всё равно приглушается.">
        <Opts key="scratchVol" options={SCRATCH_LEVELS} />
      </Section>

      <div class="group-title">внешний вид</div>
      <Section icon="textHeight" title="размер шрифта" desc="размер строк текста во время игры.">
        <Opts key="fontSize" options={[["1.5", 1.5], ["2", 2], ["2.5", 2.5], ["3", 3], ["4", 4]]} />
      </Section>
      <Section icon="width" title="ширина страницы" desc="насколько широко растягивается контент.">
        <Opts key="pageWidth" options={[["100%", 1000], ["125%", 1250], ["150%", 1500], ["200%", 2000], ["макс", 0]]} />
      </Section>
      <Section icon="caret" title="плавная каретка" desc="каретка плавно перетекает между буквами.">
        <Opts key="smoothCaret" options={ONOFF} />
      </Section>
      <Section icon="chart" title="live-статистика" desc="время, wpm и точность над текстом во время игры.">
        <Opts key="liveStats" options={ONOFF} />
      </Section>
      <Section
        icon="font"
        title="шрифт"
        wide
        desc={
          <>
            шрифт всего сайта. наведи, чтобы примерить. у шрифтов с пометкой <Icon name="warn" /> нет кириллицы, русские буквы будут
            другим шрифтом.
          </>
        }
      >
        <div class="font-grid" onMouseLeave={() => setPreviewFont(null)}>
          <For each={FONTS}>
            {(f) => (
              <button
                class="button"
                classList={{ active: settings.font === f.name, previewing: previewFont() === f.name }}
                style={{ "font-family": fontStack(f.name) }}
                onMouseEnter={() => setPreviewFont(f.name)}
                onClick={() => {
                  setSettings("font", f.name);
                  setPreviewFont(null);
                }}
              >
                {f.name}
                <Show when={!f.cyr}>
                  <span class="no-cyr" data-tip="нет кириллицы"><Icon name="warn" /></span>
                </Show>
              </button>
            )}
          </For>
        </div>
      </Section>

      <div class="group-title">тема</div>
      <Section icon="palette" title="тема" desc="наведи, чтобы примерить, кликни, чтобы выбрать." wide>
        <div class="theme-grid" onMouseLeave={() => setPreviewTheme(null)}>
          <For each={Object.keys(THEMES) as ThemeName[]}>
            {(name) => {
              const t = THEMES[name];
              return (
                <button
                  class="theme-btn"
                  classList={{ active: settings.theme === name }}
                  style={{ background: t.bg, color: t.main }}
                  onMouseEnter={() => setPreviewTheme(name)}
                  onClick={() => {
                    setSettings("theme", name);
                    setPreviewTheme(null);
                  }}
                >
                  <span class="theme-name">{name.replace(/_/g, " ")}</span>
                  <span class="theme-dots">
                    <span style={{ background: t.main }} />
                    <span style={{ background: t.sub }} />
                    <span style={{ background: t.text }} />
                  </span>
                </button>
              );
            }}
          </For>
        </div>
      </Section>
      <Section icon="image" title="свой фон" desc="картинка по ссылке под всем интерфейсом. хранится только у тебя в браузере.">
        <div class="bg-row">
          <input
            type="url"
            placeholder="https://…"
            value={bgDraft()}
            onInput={(e) => setBgDraft(e.currentTarget.value)}
            onKeyDown={(e) => e.key === "Enter" && applyBg()}
            spellcheck={false}
          />
          <button class="button" onClick={applyBg}>ок</button>
          <Show when={settings.bgUrl}>
            <button class="button" onClick={() => (setBgDraft(""), setSettings("bgUrl", ""))}>убрать</button>
          </Show>
        </div>
      </Section>
      <Show when={settings.bgUrl}>
        <Section icon="image" title="размер фона" desc="cover заполняет экран, contain показывает картинку целиком, max растягивает.">
          <Opts key="bgSize" options={[["cover", "cover"], ["contain", "contain"], ["max", "max"]]} />
        </Section>
        <Section icon="eye" title="фильтры фона" desc="размытие, яркость, насыщенность и прозрачность. затемни фон, чтобы текст читался.">
          <div class="sliders">
            <Slider label="blur" key="bgBlur" min={0} max={5} step={0.1} />
            <Slider label="brightness" key="bgBrightness" min={0} max={2} step={0.05} />
            <Slider label="saturate" key="bgSaturate" min={0} max={2} step={0.05} />
            <Slider label="opacity" key="bgOpacity" min={0} max={1} step={0.05} />
          </div>
        </Section>
      </Show>
    </div>
  );
}
