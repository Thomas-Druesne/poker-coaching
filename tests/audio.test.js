// Lancer : node tests/audio.test.js
// Simule ~40 min de musique avec un faux AudioContext : aucune exception, aucune valeur non finie,
// automations dans l'ordre chronologique, rampes exponentielles strictement positives, tous les morceaux joués.
const assert = require('assert');
let now = 0, tick = null, starts = 0;
const param = v => {
  const p = { last: -Infinity, get value() { return v; }, set value(x) { assert(Number.isFinite(x), 'valeur non finie ' + x); v = x; } };
  const at = (val, t, exp) => {
    assert(Number.isFinite(val) && Number.isFinite(t), `valeur non finie ${val} @ ${t}`);
    if (exp) assert(val > 0, 'rampe exponentielle vers ' + val);
    assert(t >= p.last - 1e-9, `automation hors ordre ${t} < ${p.last}`);
    p.last = t;
  };
  p.setValueAtTime = (v2, t) => at(v2, t);
  p.linearRampToValueAtTime = (v2, t) => at(v2, t);
  p.exponentialRampToValueAtTime = (v2, t) => at(v2, t, true);
  return p;
};
const node = extra => Object.assign({ connect() {}, disconnect() {} }, extra);
const src = () => node({ start(t) { assert(Number.isFinite(t ?? 0)); starts++; }, stop(t) { assert(Number.isFinite(t ?? 0)); } });
class Ctx {
  constructor() { this.sampleRate = 8000; this.destination = node(); }
  get currentTime() { return now; }
  resume() {}
  createGain() { return node({ gain: param(1) }); }
  createBiquadFilter() { return node({ frequency: param(350), Q: param(1), gain: param(0) }); }
  createOscillator() { return Object.assign(src(), { frequency: param(440), detune: param(0) }); }
  createBufferSource() { return src(); }
  createConvolver() { return node(); }
  createBuffer(ch, len) { return { getChannelData: () => new Float32Array(len) }; }
}
global.window = { AudioContext: Ctx };
global.setInterval = f => { tick = f; return 1; };
global.clearInterval = () => {};
global.setTimeout = () => 0;
global.clearTimeout = () => {};

const { Sound } = require('../js/audio.js');
const names = new Set();
Sound.onTrack(n => names.add(n));
Sound.startMusic();
for (; now < 40 * 60; now += 0.05) tick();
assert(names.size >= 12, 'morceaux joués : ' + [...names].join(', '));
for (let k = 0; k < 20; k++) { Sound.nextTrack(); for (let e = now + 2; now < e; now += 0.05) tick(); }
console.log(`ok : ${names.size} morceaux, ${starts} sons programmés`);
