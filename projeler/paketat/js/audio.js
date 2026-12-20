// PAKETAT - sentezlenmiş sesler (dosya indirme yok)
'use strict';

const Sound = (() => {
  let ctx = null, master, engGain, engOsc1, engOsc2, engFilter, noiseBuf;
  let volume = 0.6, enabled = true;

  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    master = ctx.createGain(); master.gain.value = enabled ? volume : 0; master.connect(ctx.destination);
    engFilter = ctx.createBiquadFilter(); engFilter.type = 'lowpass'; engFilter.frequency.value = 600;
    engGain = ctx.createGain(); engGain.gain.value = 0;
    engOsc1 = ctx.createOscillator(); engOsc1.type = 'sawtooth'; engOsc1.frequency.value = 40;
    engOsc2 = ctx.createOscillator(); engOsc2.type = 'square'; engOsc2.frequency.value = 20;
    const g2 = ctx.createGain(); g2.gain.value = 0.4;
    engOsc1.connect(engFilter); engOsc2.connect(g2); g2.connect(engFilter);
    engFilter.connect(engGain); engGain.connect(master);
    engOsc1.start(); engOsc2.start();
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }

  function engine(speed, throttle, active) {
    if (!ctx) return;
    const t = ctx.currentTime;
    const sp = Math.abs(speed);
    const gear = sp < 6 ? sp / 6 : sp < 13 ? (sp - 6) / 7 : (sp - 13) / 10;
    const f = 38 + gear * 55 + sp * 2.2 + (throttle ? 8 : 0);
    engOsc1.frequency.setTargetAtTime(f, t, 0.06);
    engOsc2.frequency.setTargetAtTime(f / 2, t, 0.06);
    engFilter.frequency.setTargetAtTime(350 + sp * 30 + (throttle ? 300 : 0), t, 0.1);
    engGain.gain.setTargetAtTime(active ? (0.05 + (throttle ? 0.05 : 0) + sp * 0.002) : 0, t, 0.1);
  }

  function tone(freq, dur, type = 'sine', vol = 0.2, when = 0, slide = 0) {
    if (!ctx) return;
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.linearRampToValueAtTime(freq + slide, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
  }
  function noise(dur, vol = 0.3, freq = 800) {
    if (!ctx) return;
    const t = ctx.currentTime;
    const s = ctx.createBufferSource(); s.buffer = noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq;
    const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + dur);
  }

  return {
    init, engine,
    horn() { tone(420, 0.35, 'square', 0.12); tone(520, 0.35, 'square', 0.1); },
    honk(dist) { const v = Math.max(0, 0.12 * (1 - dist / 60)); if (v > 0.01) { tone(330 + Math.random() * 80, 0.4, 'square', v); tone(410 + Math.random() * 60, 0.4, 'square', v * 0.8); } },
    ding() { tone(880, 0.15, 'sine', 0.2); tone(1320, 0.25, 'sine', 0.18, 0.12); },
    pickup() { tone(660, 0.12, 'triangle', 0.2); tone(990, 0.2, 'triangle', 0.2, 0.1); },
    success() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.25, 'triangle', 0.18, i * 0.09)); },
    fail() { tone(300, 0.3, 'sawtooth', 0.12, 0, -120); },
    crash() { noise(0.6, 0.5, 1200); tone(90, 0.4, 'sawtooth', 0.2, 0, -50); },
    bump(v) { noise(0.08, Math.min(0.25, v * 0.02), 400); },
    siren() { for (let k = 0; k < 4; k++) { tone(720, 0.32, 'triangle', 0.1, k * 0.64, 260); tone(980, 0.32, 'triangle', 0.1, k * 0.64 + 0.32, -260); } },
    shutter() { noise(0.05, 0.3, 4000); tone(1800, 0.06, 'square', 0.06, 0.06); },
    gull(dist) { const v = Math.max(0, 0.07 * (1 - dist / 90)); if (v < 0.005) return; const f = 1300 + Math.random() * 500; tone(f, 0.18, 'sine', v, 0, 700); tone(f + 300, 0.22, 'sine', v * 0.8, 0.2, -600); tone(f, 0.16, 'sine', v * 0.6, 0.45, 500); },
    click() { tone(1200, 0.04, 'square', 0.06); },
    setVolume(v) { volume = v; if (master) master.gain.value = enabled ? v : 0; },
    setEnabled(e) { enabled = e; if (master) master.gain.value = e ? volume : 0; },
    get volume() { return volume; }, get enabled() { return enabled; },
  };
})();
