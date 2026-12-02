// Synthesised sound: every effect is built with the Web Audio API, no audio
// files, no network. Engine hum follows the player's speed, skids are
// filtered noise, and the countdown, lap chime and finish fanfare are short
// oscillator phrases.

export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineGain = null;
  let skidGain = null;
  let skidSource = null;
  let muted = false;
  let musicTimer = null;
  let musicStep = 0;

  function ensure() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    // Engine: two detuned saws through a lowpass, gain by throttle.
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc2 = ctx.createOscillator();
    engineOsc2.type = 'square';
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(filter);
    engineOsc2.connect(filter);
    filter.connect(engineGain);
    engineGain.connect(ctx.destination);
    engineOsc.start();
    engineOsc2.start();
    // Skid: looped noise through a bandpass, silent until drifting.
    const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    skidSource = ctx.createBufferSource();
    skidSource.buffer = noise;
    skidSource.loop = true;
    const skidFilter = ctx.createBiquadFilter();
    skidFilter.type = 'bandpass';
    skidFilter.frequency.value = 1100;
    skidFilter.Q.value = 0.8;
    skidGain = ctx.createGain();
    skidGain.gain.value = 0;
    skidSource.connect(skidFilter);
    skidFilter.connect(skidGain);
    skidGain.connect(ctx.destination);
    skidSource.start();
    return ctx;
  }

  function blip(freq, dur, type, vol, when = 0) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function noiseBurst(dur, vol, freq) {
    if (!ctx || muted) return;
    const t = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.value = vol;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(t);
  }

  return {
    /** Call from a user gesture: browsers only let audio start after one. */
    unlock() {
      const c = ensure();
      if (c && c.state === 'suspended') void c.resume();
    },
    toggleMute() {
      muted = !muted;
      if (engineGain) engineGain.gain.value = 0;
      if (skidGain) skidGain.gain.value = 0;
      return muted;
    },
    get muted() {
      return muted;
    },
    /** Per frame: engine pitch from speed, skid noise from drifting. */
    update(speed, topSpeed, drifting, offroad, racing) {
      if (!ctx || muted || !racing) {
        if (engineGain) engineGain.gain.value = 0;
        if (skidGain) skidGain.gain.value = 0;
        return;
      }
      const ratio = Math.abs(speed) / topSpeed;
      const freq = 55 + ratio * 165 + (speed < 0 ? 10 : 0);
      engineOsc.frequency.setValueAtTime(freq, ctx.currentTime);
      engineOsc2.frequency.setValueAtTime(freq * 1.5 + 3, ctx.currentTime);
      engineGain.gain.setValueAtTime(0.045 + ratio * 0.05, ctx.currentTime);
      skidGain.gain.setValueAtTime(drifting ? 0.09 : offroad ? 0.05 : 0, ctx.currentTime);
    },
    countBeep(final) {
      ensure();
      blip(final ? 880 : 440, final ? 0.5 : 0.18, 'square', 0.12);
    },
    lapChime() {
      ensure();
      blip(660, 0.12, 'sine', 0.14);
      blip(880, 0.2, 'sine', 0.14, 0.1);
    },
    bump() {
      ensure();
      noiseBurst(0.12, 0.25, 300);
      blip(90, 0.12, 'sine', 0.2);
    },
    boost() {
      ensure();
      if (!ctx || muted) return;
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(220, t);
      osc.frequency.exponentialRampToValueAtTime(880, t + 0.4);
      gain.gain.setValueAtTime(0.1, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.5);
    },
    finish() {
      ensure();
      const notes = [523, 659, 784, 1047, 784, 1047];
      notes.forEach((f, i) => blip(f, 0.28, 'triangle', 0.14, i * 0.14));
    },
    click() {
      ensure();
      blip(1200, 0.05, 'square', 0.06);
    },
    /** A quiet bass pulse under the title screen; stops when the race starts. */
    startMusic() {
      const c = ensure();
      if (!c || musicTimer) return;
      const bass = [55, 55, 65.4, 49];
      musicTimer = window.setInterval(() => {
        if (muted || !ctx) return;
        blip(bass[musicStep % bass.length], 0.5, 'triangle', 0.05);
        musicStep += 1;
      }, 500);
    },
    stopMusic() {
      if (musicTimer) {
        window.clearInterval(musicTimer);
        musicTimer = null;
      }
    },
  };
}
