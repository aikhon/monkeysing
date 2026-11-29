/**
 * Web Audio "deck": plays an AudioBuffer and does DJ-style scratches on it.
 * Framework-agnostic — no Solid imports here.
 */
export class Deck {
  readonly ctx = new AudioContext();
  private main = this.ctx.createGain();
  private src?: AudioBufferSourceNode;
  private startAt = 0;
  private offset = 0;
  private lastScratch = 0;
  buffer?: AudioBuffer;
  playing = false;
  volume = 0.8;

  constructor() {
    this.main.connect(this.ctx.destination);
  }

  decode(data: ArrayBuffer) {
    return this.ctx.decodeAudioData(data);
  }

  load(buffer: AudioBuffer) {
    this.stop();
    this.buffer = buffer;
  }

  get duration() {
    return this.buffer?.duration ?? 0;
  }

  /** current playback position, seconds */
  time() {
    return this.playing ? this.ctx.currentTime - this.startAt : this.offset;
  }

  /** must be called from a user gesture the first time */
  async play() {
    await this.ctx.resume();
    if (!this.buffer || this.playing) return;
    const s = this.ctx.createBufferSource();
    s.buffer = this.buffer;
    s.connect(this.main);
    this.main.gain.cancelScheduledValues(this.ctx.currentTime);
    this.main.gain.setValueAtTime(this.volume, this.ctx.currentTime);
    this.startAt = this.ctx.currentTime - this.offset;
    s.start(0, this.offset);
    this.src = s;
    this.playing = true;
  }

  pause() {
    if (!this.playing) return;
    this.offset = this.time();
    this.src?.stop();
    this.src?.disconnect();
    this.src = undefined;
    this.playing = false;
  }

  stop() {
    this.pause();
    this.offset = 0;
  }

  setVolume(v: number) {
    this.volume = v;
    this.main.gain.setTargetAtTime(v, this.ctx.currentTime, 0.02);
  }

  /**
   * Takes the last ~0.26s before the playhead, plays it reversed then forward
   * with a wobbling playbackRate — sounds like the record got yanked back.
   * Returns false when throttled (max once per 90ms).
   */
  scratch(vol = 0.9): boolean {
    const b = this.buffer;
    if (!b || !this.playing) return false;
    const nowMs = performance.now();
    if (nowMs - this.lastScratch < 90) return false;

    const ctx = this.ctx;
    const sr = b.sampleRate;
    const end = Math.min(b.length, Math.floor(this.time() * sr));
    const n = Math.min(end, Math.floor(0.26 * sr));
    if (n < sr * 0.04) return false;
    this.lastScratch = nowMs;

    const start = end - n;
    const sb = ctx.createBuffer(b.numberOfChannels, n * 2, sr);
    for (let c = 0; c < b.numberOfChannels; c++) {
      const src = b.getChannelData(c).subarray(start, end);
      const dst = sb.getChannelData(c);
      for (let i = 0; i < n; i++) dst[i] = src[n - 1 - i];
      dst.set(src, n);
    }

    const t = ctx.currentTime;
    const s = ctx.createBufferSource();
    s.buffer = sb;
    const pr = s.playbackRate;
    pr.setValueAtTime(0.35, t);
    pr.linearRampToValueAtTime(2.0, t + 0.08);
    pr.linearRampToValueAtTime(0.55, t + 0.16);
    pr.linearRampToValueAtTime(1.7, t + 0.24);
    pr.linearRampToValueAtTime(1.0, t + 0.32);

    const f = ctx.createBiquadFilter();
    f.type = "peaking";
    f.frequency.value = 1800;
    f.Q.value = 1.2;
    f.gain.value = 5;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(vol, t + 0.012);
    env.gain.setValueAtTime(vol, t + 0.3);
    env.gain.linearRampToValueAtTime(0, t + 0.42);

    s.connect(f).connect(env).connect(ctx.destination);
    s.start(t);
    s.stop(t + 0.5);
    s.onended = () => s.disconnect();

    // duck the music under the scratch
    const g = this.main.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(this.volume * 0.12, t + 0.03);
    g.linearRampToValueAtTime(this.volume, t + 0.45);
    return true;
  }
}
