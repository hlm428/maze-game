// Synthesized sound: no audio files, everything is WebAudio oscillators.
let ctx = null;
function ac() {
  if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; } }
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}
function tone(freq, dur, type = "sine", gain = 0.12, slideTo = null, delay = 0) {
  const c = ac(); if (!c) return;
  const t = c.currentTime + delay;
  const o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(c.destination);
  o.start(t); o.stop(t + dur + 0.02);
}
export const sfx = {
  step() { tone(180 + Math.random() * 40, 0.05, "triangle", 0.03); },
  bump() { tone(90, 0.09, "square", 0.05, 60); },
  key() { tone(880, 0.12, "sine", 0.12); tone(1320, 0.18, "sine", 0.12, null, 0.09); },
  door() { tone(220, 0.35, "sawtooth", 0.06, 110); tone(660, 0.2, "sine", 0.1, null, 0.25); },
  oil() { tone(520, 0.15, "sine", 0.1, 780); },
  spike() { tone(1400, 0.12, "square", 0.07, 300); },
  crack() { tone(140, 0.25, "sawtooth", 0.14, 50); },
  win() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.35, "sine", 0.12, null, i * 0.13)); },
  lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.4, "triangle", 0.12, null, i * 0.16)); },
};
