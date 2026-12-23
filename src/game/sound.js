/**
 * The game's sounds (public/game/audio): a song that goes with each run, and the
 * jump, coin and crash effects. All of it is optional: without Web Audio, or when
 * a file is missing, the game just stays quiet.
 *
 * Browsers only let a page make noise after a tap or a key press, so nothing is
 * set up until unlock() is called from one.
 */

const MUSIC = "music.mp3";
const MUSIC_VOLUME = 0.35;
/** Effect files and their volume (the crash is recorded much quieter than the jump). */
const EFFECTS = {
  jump: { file: "jump.mp3", volume: 0.5 },
  // `alone`: a new one cuts the last off, so a row of coins doesn't pile up
  coin: { file: "coin.mp3", volume: 0.4, alone: true },
  death: { file: "death.mp3", volume: 2 },
};
/** Anything quieter than this at the start of an effect is skipped, so it sounds on time. */
const SILENCE = 0.02;

const url = (file) => `${process.env.PUBLIC_URL || ""}/game/audio/${file}`;

/** Seconds of near silence an effect starts with. */
export function onsetOf(samples, rate) {
  let i = 0;
  while (i < samples.length && Math.abs(samples[i]) < SILENCE) i++;
  return i < samples.length ? i / rate : 0;
}

export class Sound {
  constructor({ on = true } = {}) {
    this.on = on;
    this.wanted = false; // a run is on: the song should be heard
    this.ctx = null;
    this.music = null;
    this.clips = {}; // name -> { buffer, onset }
    this.files = {};
    this.last = {}; // name -> the source now sounding, for the `alone` effects
    this.destroyed = false;
    this.Context = typeof window !== "undefined" && (window.AudioContext || window.webkitAudioContext);
    if (!this.Context) return;
    // fetched ahead, so they are there for the first jump
    for (const [name, { file }] of Object.entries(EFFECTS)) {
      this.files[name] = fetch(url(file))
        .then((res) => (res.ok ? res.arrayBuffer() : null))
        .catch(() => null);
    }
    this.music = new Audio(url(MUSIC));
    this.music.loop = true;
    this.music.preload = "auto";
  }

  /** Call from a tap or a key press. */
  unlock() {
    if (!this.Context || this.destroyed) return;
    if (!this.ctx) this._open();
    if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
  }

  _open() {
    const ctx = new this.Context();
    this.ctx = ctx;
    // the song goes through the same graph: iPhones ignore an <audio> element's own volume
    const gain = ctx.createGain();
    gain.gain.value = MUSIC_VOLUME;
    ctx.createMediaElementSource(this.music).connect(gain);
    gain.connect(ctx.destination);
    for (const name of Object.keys(EFFECTS)) {
      this.files[name]
        .then((bytes) => bytes && ctx.decodeAudioData(bytes.slice(0)))
        .then((buffer) => {
          if (buffer) this.clips[name] = { buffer, onset: onsetOf(buffer.getChannelData(0), buffer.sampleRate) };
        })
        .catch((err) => console.warn(`The ${name} sound did not load:`, err));
    }
  }

  setOn(on) {
    this.on = !!on;
    this._follow();
  }

  /** Whether the song should be playing (a run is on). */
  setMusic(wanted) {
    this.wanted = !!wanted;
    this._follow();
  }

  /** The next time it plays, from the beginning. */
  rewind() {
    if (this.music) this.music.currentTime = 0;
  }

  _follow() {
    const { music } = this;
    if (!music || !this.ctx) return;
    if (this.on && this.wanted) {
      if (music.paused) {
        const playing = music.play();
        if (playing) playing.catch(() => {}); // not allowed yet: the next tap tries again
      }
    } else if (!music.paused) {
      music.pause();
    }
  }

  /** One effect: "jump", "coin" or "death". */
  play(name) {
    const clip = this.clips[name];
    if (!this.on || !clip || !this.ctx) return;
    const source = this.ctx.createBufferSource();
    const gain = this.ctx.createGain();
    source.buffer = clip.buffer;
    gain.gain.value = EFFECTS[name].volume;
    source.connect(gain);
    gain.connect(this.ctx.destination);
    if (EFFECTS[name].alone) {
      if (this.last[name]) this.last[name].stop();
      this.last[name] = source;
    }
    source.start(0, clip.onset);
  }

  destroy() {
    this.destroyed = true;
    this.wanted = false;
    if (this.music) {
      this.music.pause();
      this.music.removeAttribute("src"); // stop downloading it
      this.music.load();
    }
    if (this.ctx) this.ctx.close().catch(() => {});
    this.music = this.ctx = null;
    this.clips = {};
    this.last = {};
  }
}
