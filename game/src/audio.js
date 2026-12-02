// Sound, synthesised with WebAudio only — no audio files, no network.
// The context is created lazily on the first user gesture; every call before
// that is a safe no-op, so screenshots and headless runs stay silent.

export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let muted = false;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 60;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      engineOsc.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(ctx.destination);
      engineOsc.start();
    } catch {
      ctx = null;
    }
    return ctx;
  }

  function blip(freq, dur, type = 'sine', vol = 0.15, when = 0) {
    if (muted || !ensure()) return;
    try {
      const t = ctx.currentTime + when;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(vol, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    } catch { /* audio is garnish, never fatal */ }
  }

  return {
    /** Engine hum follows speed: speed01 in [0,1]. Call every frame. */
    engine(speed01) {
      if (muted || !ctx || !engineOsc) return;
      try {
        if (ctx.state === 'suspended') void ctx.resume();
        engineOsc.frequency.value = 55 + speed01 * 165;
        engineGain.gain.value = 0.02 + speed01 * 0.045;
      } catch { /* ignore */ }
    },
    /** Short filtered-noise skid. */
    skid() {
      if (muted || !ensure()) return;
      try {
        const dur = 0.18;
        const buf = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = 1400;
        const gain = ctx.createGain();
        gain.gain.value = 0.12;
        src.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        src.start();
      } catch { /* ignore */ }
    },
    /** Lap chime: two rising notes. */
    chime() {
      blip(660, 0.12, 'sine', 0.16);
      blip(990, 0.2, 'sine', 0.16, 0.1);
    },
    /** Finish fanfare: four-note rise. */
    fanfare() {
      [523, 659, 784, 1047].forEach((f, i) => blip(f, 0.22, 'triangle', 0.18, i * 0.13));
    },
    setMuted(b) {
      muted = !!b;
      if (engineGain) engineGain.gain.value = 0;
    },
    unlock() {
      ensure();
    },
  };
}
