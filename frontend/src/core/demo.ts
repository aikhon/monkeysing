/**
 * Demo track synthesized in the browser: "Twinkle, Twinkle, Little Star"
 * (lyrics by Jane Taylor, 1806 — public domain). No files shipped.
 */
const N: Record<string, number> = { C: 261.63, D: 293.66, E: 329.63, F: 349.23, G: 392.0, A: 440.0 };
const PHRASES = ["CCGGAAG", "FFEEDDC", "GGFFEED", "GGFFEED", "CCGGAAG", "FFEEDDC"];
const C2 = 65.41, F2 = 87.31, G2 = 98.0;
const BASS = [
  [C2, C2, F2, C2],
  [F2, C2, G2, C2],
  [C2, F2, C2, G2],
  [C2, F2, C2, G2],
  [C2, C2, F2, C2],
  [F2, C2, G2, C2],
];
const TEXT = [
  "Twinkle, twinkle, little star,",
  "How I wonder what you are!",
  "Up above the world so high,",
  "Like a diamond in the sky!",
  "Twinkle, twinkle, little star,",
  "How I wonder what you are!",
];

const fmt = (t: number) => {
  const m = Math.floor(t / 60);
  const s = (t - m * 60).toFixed(2).padStart(5, "0");
  return `${String(m).padStart(2, "0")}:${s}`;
};

export async function makeDemo(): Promise<{ buffer: AudioBuffer; lrc: string }> {
  const B = 0.5; // beat, seconds (120 bpm)
  const intro = 4 * B;
  const sr = 44100;
  const dur = intro + PHRASES.length * 8 * B + 2.5;
  const ctx = new OfflineAudioContext(2, Math.ceil(sr * dur), sr);

  const comp = ctx.createDynamicsCompressor();
  comp.connect(ctx.destination);
  const master = ctx.createGain();
  master.gain.value = 0.7;
  master.connect(comp);

  const tone = (f: number, t: number, len: number, type: OscillatorType, vol: number) => {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = f;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(vol * 0.4, t + len * 0.5);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + len + 0.05);
  };

  const noise = ctx.createBuffer(1, sr, sr);
  const nd = noise.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;

  const kick = (t: number) => {
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.9, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + 0.3);
  };
  const hat = (t: number, vol: number) => {
    const s = ctx.createBufferSource();
    s.buffer = noise;
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 7000;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    s.connect(hp).connect(g).connect(master);
    s.start(t, Math.random() * 0.5);
    s.stop(t + 0.06);
  };

  const beats = Math.floor((dur - 1.5) / B);
  for (let b = 0; b < beats; b++) {
    kick(b * B);
    hat(b * B + B / 2, 0.18);
    if (b % 2) hat(b * B, 0.08);
  }

  const lrc = ["[ti:Twinkle, Twinkle, Little Star]", "[ar:monkeysing demo]"];
  let t = intro;
  PHRASES.forEach((ph, pi) => {
    lrc.push(`[${fmt(t)}]${TEXT[pi]}`);
    BASS[pi].forEach((f, ci) => tone(f, t + ci * 2 * B, 2 * B * 0.9, "triangle", 0.45));
    [...ph].forEach((n, ni) => {
      const len = ni === 6 ? 2 * B : B;
      tone(N[n], t, len * 0.95, "triangle", 0.3);
      tone(N[n] * 2, t, len * 0.6, "sine", 0.07);
      t += len;
    });
  });
  lrc.push(`[${fmt(t)}]`);

  return { buffer: await ctx.startRendering(), lrc: lrc.join("\n") };
}
