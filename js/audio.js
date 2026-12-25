// 程序化音效：Web Audio 合成，零素材文件。unlock() 之前所有方法安全空转。
// 注意：iOS 静音拨片会吞声音——没声音先检查拨片和音量。
export function createAudio() {
  let ctx = null, master = null;
  let engOsc = null, engGain = null, engFilt = null;
  let muted = false;
  try { muted = localStorage.getItem('acornExpressMuted') === '1'; } catch (_) { /* ignore */ }

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return true;
  }

  function noiseBuf(dur) {
    const n = Math.floor(ctx.sampleRate * dur);
    const b = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }

  function blip(freq, dur, type, vol, when) {
    if (!ctx) return;
    const t0 = ctx.currentTime + (when || 0);
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'triangle';
    o.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol || 0.25, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(master);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }

  // 五声音阶 ladder：连击越高分越高
  const LADDER = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];

  return {
    unlock() {
      if (!ensure()) return;
      if (!engOsc) {
        engOsc = ctx.createOscillator(); engOsc.type = 'sawtooth'; engOsc.frequency.value = 55;
        engFilt = ctx.createBiquadFilter(); engFilt.type = 'lowpass'; engFilt.frequency.value = 220;
        engGain = ctx.createGain(); engGain.gain.value = 0.0001;
        engOsc.connect(engFilt); engFilt.connect(engGain); engGain.connect(master);
        engOsc.start();
        engGain.gain.exponentialRampToValueAtTime(0.03, ctx.currentTime + 0.3);
      }
    },
    engine(speedNorm) {
      if (!ctx || !engOsc) return;
      engOsc.frequency.setTargetAtTime(52 + speedNorm * 46, ctx.currentTime, 0.08);
      engFilt.frequency.setTargetAtTime(200 + speedNorm * 300, ctx.currentTime, 0.1);
      engGain.gain.setTargetAtTime(0.02 + 0.022 * speedNorm, ctx.currentTime, 0.1);
    },
    engineStop() {
      if (!ctx || !engGain) return;
      engGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.08);
    },
    collect(chain) {
      if (!ctx) return;
      const semi = LADDER[Math.min(chain - 1, LADDER.length - 1)];
      const f = 660 * Math.pow(2, semi / 12);
      blip(f, 0.3, 'triangle', 0.22);
      blip(f * 2, 0.18, 'sine', 0.1);
    },
    golden() {
      if (!ctx) return;
      [880, 1109, 1319, 1760].forEach((f, i) => blip(f, 0.35, 'sine', 0.18, i * 0.08));
    },
    boost() {
      if (!ctx) return;
      const t0 = ctx.currentTime;
      const src = ctx.createBufferSource(); src.buffer = noiseBuf(0.4);
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.2;
      bp.frequency.setValueAtTime(500, t0);
      bp.frequency.exponentialRampToValueAtTime(2600, t0 + 0.35);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.28, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.4);
      src.connect(bp); bp.connect(g); g.connect(master);
      src.start(t0); src.stop(t0 + 0.45);
    },
    boing() {
      if (!ctx) return;
      const t0 = ctx.currentTime;
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(280, t0);
      o.frequency.exponentialRampToValueAtTime(65, t0 + 0.32);
      g.gain.setValueAtTime(0.3, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.4);
      o.connect(g); g.connect(master);
      o.start(t0); o.stop(t0 + 0.45);
    },
    thud() {
      if (!ctx) return;
      const t0 = ctx.currentTime;
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(110, t0);
      o.frequency.exponentialRampToValueAtTime(50, t0 + 0.12);
      g.gain.setValueAtTime(0.25, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.16);
      o.connect(g); g.connect(master);
      o.start(t0); o.stop(t0 + 0.2);
    },
    fanfare() {
      if (!ctx) return;
      [523, 659, 784, 1047].forEach((f, i) => blip(f, 0.45, 'triangle', 0.2, i * 0.13));
      blip(1047, 0.9, 'sine', 0.1, 0.55);
      blip(1319, 0.9, 'sine', 0.08, 0.55);
    },
    sad() {
      if (!ctx) return;
      blip(392, 0.4, 'sine', 0.18);
      blip(262, 0.6, 'sine', 0.18, 0.28);
    },
    record() {
      if (!ctx) return;
      [1047, 1319, 1568, 2093].forEach((f, i) => blip(f, 0.3, 'sine', 0.16, i * 0.09));
    },
    suspend() { if (ctx && ctx.state === 'running') ctx.suspend(); },
    resume() { if (ctx && ctx.state === 'suspended') ctx.resume(); },
    toggleMute() {
      muted = !muted;
      try { localStorage.setItem('acornExpressMuted', muted ? '1' : '0'); } catch (_) { /* ignore */ }
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    get muted() { return muted; },
    get ctxState() { return ctx ? ctx.state : 'none'; },
  };
}