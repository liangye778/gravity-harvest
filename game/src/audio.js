// Synthesised sound effects, WebAudio only — no audio files, no network. The context is
// created lazily on the first user gesture (browsers block audio before one); every call
// before that is a silent no-op. Sounds are short oscillators and filtered noise bursts.
export function createAudio() {
  let ctx = null;
  let muted = false;
  let lastShoot = 0;

  function ensure() {
    if (ctx !== null) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    } catch {
      return null;
    }
    return ctx;
  }

  function tone(freq, dur, type, gain, slideTo) {
    if (muted) return;
    const ac = ensure();
    if (ac === null) return;
    const t0 = ac.currentTime;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), t0 + dur);
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(ac.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noise(dur, gain, filterFreq) {
    if (muted) return;
    const ac = ensure();
    if (ac === null) return;
    const t0 = ac.currentTime;
    const len = Math.max(1, Math.floor(ac.sampleRate * dur));
    const buffer = ac.createBuffer(1, len, ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ac.createBufferSource();
    src.buffer = buffer;
    const filter = ac.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const g = ac.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(ac.destination);
    src.start(t0);
  }

  return {
    /** Call from a user gesture so the browser lets audio start. */
    unlock() {
      const ac = ensure();
      if (ac !== null && ac.state === 'suspended') ac.resume().catch(() => {});
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    isMuted() {
      return muted;
    },
    shoot() {
      const now = performance.now();
      if (now - lastShoot < 70) return;
      lastShoot = now;
      tone(720, 0.07, 'square', 0.045, 320);
    },
    kill() {
      noise(0.18, 0.16, 2400);
      tone(220, 0.14, 'triangle', 0.1, 60);
    },
    seed(combo) {
      const base = 620 * (1 + Math.min(combo, 8) * 0.06);
      tone(base, 0.12, 'sine', 0.12);
      tone(base * 1.5, 0.16, 'sine', 0.08);
    },
    hit() {
      noise(0.3, 0.22, 1200);
      tone(140, 0.3, 'sawtooth', 0.14, 40);
    },
    well() {
      tone(180, 0.5, 'sine', 0.12, 720);
      noise(0.4, 0.1, 900);
    },
    wave() {
      tone(392, 0.16, 'triangle', 0.1);
      setTimeout(() => tone(523, 0.22, 'triangle', 0.1), 140);
    },
    over() {
      tone(330, 0.25, 'triangle', 0.12, 220);
      setTimeout(() => tone(220, 0.4, 'triangle', 0.12, 110), 220);
    },
  };
}
