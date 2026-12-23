'use strict';
// Jazz génératif (Web Audio, aucun fichier). 14 morceaux joués dans un ordre aléatoire, transposés et à un tempo
// légèrement différent à chaque passage. Arrangement de combo : thème, chorus de solistes (phrases bebop avec
// approches chromatiques, triolets, substitutions tritoniques), échanges de 4 mesures avec la batterie, thème final, coda.
// Styles : swing (walking bass ou jeu « en 2 »), bebop, bossa, ballade aux balais, valse jazz, soul-jazz à l'orgue.
// Ambiance de club (brouhaha, verres) + bruitages.
const Sound = (() => {
  let ctx = null, master, music, sfx, bassBus, keysBus, leadBus, drums, noiseBuf;
  let timer = null, step = 0, nextT = 0, musicOn = true, pendingNext = false, onTrack = () => {};
  let tune = null, bars = [], spb = 8, swing = 0.66, plan = [], head = {}, bag = [];
  let cur = null, curVoice = [], lastVoice = null, walkBuf = [], lastBass = 36, compPat = [], phrase = [];
  let L = { m: 72, dir: 1, run: 0, arp: false };
  let room = null, clinkTimer = null;
  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
  const rnd = n => (Math.random() * n) | 0;
  const pick = a => a[rnd(a.length)];
  const near = (arr, m) => arr.reduce((a, b) => Math.abs(b - m) < Math.abs(a - m) ? b : a);
  const LO = 62, HI = 86, inLead = n => n >= LO && n <= HI;
  // Note de contrebasse de classe pc la plus proche de ref (tessiture 28..50)
  const nearR = (pc, ref) => { let m = 28 + (pc - 28 + 120) % 12; while (m + 12 <= 50 && Math.abs(m + 12 - ref) < Math.abs(m - ref)) m += 12; return m; };

  /* ---------- Harmonie ---------- */
  const NOTE = { C: 0, Db: 1, D: 2, Eb: 3, E: 4, F: 5, Gb: 6, G: 7, Ab: 8, A: 9, Bb: 10, B: 11 };
  // v = voicing sans fondamentale, s = gamme du soliste, ct = notes de l'accord (intervalles)
  const QUAL = {
    maj7: { v: [4, 7, 11, 14], s: [0, 2, 4, 7, 9, 11], ct: [0, 4, 7, 11] },
    6: { v: [4, 9, 14, 19], s: [0, 2, 4, 7, 9, 11], ct: [0, 4, 7, 9] },
    m7: { v: [3, 7, 10, 14], s: [0, 2, 3, 5, 7, 9, 10], ct: [0, 3, 7, 10] },
    m11: { v: [3, 10, 14, 17], s: [0, 2, 3, 5, 7, 9, 10], ct: [0, 3, 7, 10] },
    m6: { v: [3, 7, 9, 14], s: [0, 2, 3, 5, 7, 9, 11], ct: [0, 3, 7, 9] },
    m7b5: { v: [3, 6, 10, 14], s: [0, 2, 3, 5, 6, 8, 10], ct: [0, 3, 6, 10] },
    7: { v: [4, 10, 14, 21], s: [0, 2, 4, 5, 7, 9, 10], ct: [0, 4, 7, 10], dom: 1 },
    '7b9': { v: [4, 10, 13, 20], s: [0, 1, 3, 4, 7, 8, 10], ct: [0, 4, 7, 10], dom: 1 },
    '7alt': { v: [4, 10, 15, 20], s: [0, 1, 3, 4, 6, 8, 10], ct: [0, 4, 10], dom: 1 },
    '7#11': { v: [4, 10, 14, 18], s: [0, 2, 4, 6, 7, 9, 10], ct: [0, 4, 7, 10], dom: 1 },
    sus: { v: [5, 10, 14, 19], s: [0, 2, 5, 7, 9, 10], ct: [0, 5, 7, 10] },
    dim7: { v: [3, 6, 9, 14], s: [0, 2, 3, 5, 6, 8, 9, 11], ct: [0, 3, 6, 9] },
  };
  const ALIAS = { 9: '7', 13: '7', m9: 'm7', maj9: 'maj7' };
  function mk(pc, qn) {
    pc = (pc + 120) % 12;
    const q = QUAL[qn];
    // Dans les blues, les accords de dominante prennent la tierce mineure et la quinte diminuée (notes bleues)
    const sc = tune.blues && q.dom ? [...new Set([...q.s, 3, 6])].sort((a, b) => a - b) : q.s;
    const s = [], ct = [];
    for (let n = 55; n <= 91; n++) { const i = (n - pc + 120) % 12; if (sc.includes(i)) s.push(n); if (q.ct.includes(i)) ct.push(n); }
    return { pc, qn, v: q.v, s, ct, dom: !!q.dom, ctPc: q.ct.map(i => (pc + i) % 12), scPc: sc.map(i => (pc + i) % 12) };
  }
  const parse = (x, tr) => { const [root, q] = x.trim().split(' '); return mk(NOTE[root] + tr, ALIAS[q] || q); };

  // « A|B » = deux accords dans la mesure. meter 3 = valse.
  const TUNES = [
    { name: 'Saint-Germain, 1962', feel: 'swing', bpm: 132, two: 1, lead: 'sax', solo2: 'piano', comp: 'piano',
      chords: ['C m7', 'F 7', 'Bb maj7', 'Eb maj7', 'A m7b5', 'D 7alt', 'G m7', 'A m7b5|D 7b9'] },
    { name: 'Fumée bleue', feel: 'swing', bpm: 100, two: 1, lead: 'muted', solo2: 'guitar', comp: 'guitar',
      chords: ['D m9', 'G 13', 'C maj7', 'A 7alt', 'D m9', 'G 13', 'E m7|A 7b9', 'D m7|G 7'] },
    { name: 'Bossa du casino', feel: 'bossa', bpm: 128, lead: 'flute', solo2: 'guitar', comp: 'guitar',
      chords: ['C maj7', 'C maj7', 'D 7#11', 'D 7#11', 'D m7', 'G 7', 'C maj7', 'A 7b9', 'D m7', 'D m7', 'G 13', 'G 7alt', 'E m7', 'A 7b9', 'D m7', 'G 7'] },
    { name: 'Minuit au salon', feel: 'ballad', bpm: 62, lead: 'sax', solo2: 'piano', comp: 'piano',
      chords: ['Eb maj7', 'C m7', 'F m7', 'Bb 7', 'G m7', 'C 7b9', 'F m7|Bb 7', 'Eb maj7|Bb sus'] },
    { name: 'Lounge en mineur', feel: 'waltz', meter: 3, bpm: 138, lead: 'vibes', solo2: 'piano', comp: 'piano',
      chords: ['A m9', 'A m9', 'D m9', 'D m9', 'B m7b5', 'E 7alt', 'A m9', 'E 7alt'] },
    { name: 'Pluie sur Pigalle', feel: 'bossa', bpm: 116, lead: 'vibes', solo2: 'flute', comp: 'rhodes',
      chords: ['F maj7', 'Bb 13', 'E m7b5', 'A 7b9', 'D m7', 'G 13', 'G m7', 'C 7b9'] },
    { name: 'Le Caveau', feel: 'swing', bpm: 120, blues: 1, lead: 'trumpet', solo2: 'sax', solo3: 'piano', comp: 'piano',
      chords: ['F 7', 'Bb 7', 'F 7', 'C m7|F 7', 'Bb 7', 'B dim7', 'F 7', 'D 7alt', 'G m7', 'C 7', 'F 7|D 7', 'G m7|C 7'] },
    { name: 'Dernier verre', feel: 'ballad', bpm: 58, lead: 'muted', solo2: 'piano', comp: 'rhodes',
      chords: ['Db maj7', 'Bb m7', 'Eb m7', 'Ab 7', 'F m7', 'Bb 7b9', 'Eb m7|Ab 7', 'Db maj7|Ab sus'] },
    { name: 'Bebop au sous-sol', feel: 'swing', bpm: 184, lead: 'sax', solo2: 'trumpet', solo3: 'piano', comp: 'piano',
      chords: ['Bb maj7|G 7alt', 'C m7|F 7', 'D m7|G 7', 'C m7|F 7', 'F m7|Bb 7', 'Eb maj7|Ab 7', 'D m7|G 7alt', 'C m7|F 7'] },
    { name: 'Orgue et fumée', feel: 'soul', bpm: 104, blues: 1, lead: 'guitar', solo2: 'organ', comp: 'organ',
      chords: ['G 7', 'C 7', 'G 7', 'G 7', 'C 7', 'C 7', 'G 7', 'E 7alt', 'A m7', 'D 7', 'G 7|E 7', 'A m7|D 7'] },
    { name: 'Valse des jetons', feel: 'waltz', meter: 3, bpm: 156, lead: 'flute', solo2: 'vibes', comp: 'piano',
      chords: ['F maj7', 'F maj7', 'E m7b5', 'A 7alt', 'D m7', 'D m7', 'G 7', 'G 7', 'G m7', 'C 7', 'A m7', 'D 7b9', 'G m7', 'C 7', 'F maj7', 'C 7alt'] },
    { name: 'Modal à minuit', feel: 'swing', bpm: 144, lead: 'trumpet', solo2: 'sax', solo3: 'piano', comp: 'piano',
      chords: ['D m11', 'D m11', 'D m11', 'D m11', 'Bb maj7', 'Bb maj7', 'E m7b5|A 7alt', 'D m11'] },
    { name: 'Blues du croupier', feel: 'swing', bpm: 112, blues: 1, lead: 'guitar', solo2: 'sax', comp: 'piano',
      chords: ['C m7', 'F m7', 'C m7', 'C m7', 'F m7', 'F m7', 'C m7', 'C m7', 'Ab 7', 'G 7alt', 'C m7', 'D m7b5|G 7alt'] },
    { name: 'Rue des Martyrs', feel: 'swing', bpm: 152, lead: 'sax', solo2: 'vibes', comp: 'guitar',
      chords: ['E m7|A 7', 'D m7|G 7', 'C maj7', 'C 6', 'F m7|Bb 7', 'Eb maj7', 'D m7', 'G 7alt'] },
  ];

  /* ---------- Moteur audio ---------- */
  function init() {
    if (ctx) return;
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = 0.55; master.connect(ctx.destination);
    music = ctx.createGain(); music.connect(master);
    sfx = ctx.createGain(); sfx.gain.value = 0.9; sfx.connect(master);

    // Réverbe de club : réponse impulsionnelle générée
    const rev = ctx.createConvolver();
    const len = ctx.sampleRate * 2.4, ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
    rev.buffer = ir;
    const send = ctx.createGain(); send.gain.value = 0.3; send.connect(rev); rev.connect(music);

    bassBus = ctx.createBiquadFilter(); bassBus.type = 'lowpass'; bassBus.frequency.value = 650; bassBus.connect(music);
    keysBus = ctx.createBiquadFilter(); keysBus.type = 'lowpass'; keysBus.frequency.value = 2600; keysBus.connect(music); keysBus.connect(send);
    leadBus = ctx.createBiquadFilter(); leadBus.type = 'lowpass'; leadBus.frequency.value = 4800; leadBus.connect(music); leadBus.connect(send);
    drums = ctx.createGain(); drums.gain.value = 0.9; drums.connect(music); drums.connect(send);

    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const nd = noiseBuf.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    loadTune(nextIdx());
  }

  function env(g, t, gain, attack, dur) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }
  // Note tenue (instruments à vent) : attaque, léger fléchissement, relâche
  function held(g, t, gain, attack, dur, rel = 0.12) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.linearRampToValueAtTime(gain * 0.85, t + Math.max(attack + 0.01, dur * 0.75));
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(attack + 0.02, dur) + rel);
  }
  function tone(freq, t, dur, gain, dest, type = 'sine', attack = 0.005, detune = 0) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = freq; o.detune.value = detune;
    env(g, t, gain, attack, dur);
    o.connect(g); g.connect(dest);
    o.start(t); o.stop(t + dur + 0.05);
    return o;
  }
  function noise(t, dur, gain, dest, type, freq, q = 0.8, attack = 0.002) {
    const s = ctx.createBufferSource(); s.buffer = noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain();
    env(g, t, gain, attack, dur);
    s.connect(f); f.connect(g); g.connect(dest);
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  }
  function vib(oscs, f, t, dur, rate, depth, delay) {
    const l = ctx.createOscillator(), lg = ctx.createGain();
    l.frequency.value = rate; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * depth, t + delay);
    l.connect(lg); oscs.forEach(o => lg.connect(o.frequency));
    l.start(t); l.stop(t + dur + 0.25);
  }

  /* ---------- Instruments ---------- */
  const rhodes = (m, t, g = 0.042, dur = 1.8) => {
    const f = mtof(m);
    tone(f, t, dur, g, keysBus);
    tone(f, t, dur * 0.7, g * 0.35, keysBus, 'triangle', 0.005, 5);
    tone(f * 2, t, 0.35, g * 0.22, keysBus);
  };
  const vibes = (m, t, dur = 1.1, v = 1) => { const f = mtof(m); tone(f, t, dur, 0.04 * v, leadBus); tone(f * 4, t, 0.12, 0.007 * v, leadBus); };
  // Piano acoustique : partiels légèrement inharmoniques, attaque de marteau, extinction rapide
  const piano = (m, t, g = 0.035, dur = 1.4) => {
    const f = mtof(m);
    [[1, 1], [2.003, 0.45], [3.01, 0.22], [4.02, 0.1]].forEach(([k, a]) => tone(f * k, t, dur / k ** 0.6, g * a, keysBus, 'sine', 0.003));
    noise(t, 0.03, g * 0.25, keysBus, 'bandpass', f * 4, 1.5);
  };
  function flute(m, t, dur, v = 1) {
    const f = mtof(m), o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = f;
    held(g, t, 0.032 * v, 0.07, dur, 0.15);
    vib([o], f, t, dur, 5.2, 0.006, 0.15);
    o.connect(g); g.connect(leadBus);
    o.start(t); o.stop(t + dur + 0.3);
    noise(t, 0.12, 0.006 * v, leadBus, 'bandpass', f * 2, 2, 0.03); // souffle
  }
  // Trompette bouchée (sourdine harmon)
  function muted(m, t, dur, v = 1) {
    const f = mtof(m), o = ctx.createOscillator(), flt = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = 'sawtooth'; o.frequency.value = f;
    flt.type = 'lowpass'; flt.Q.value = 5;
    flt.frequency.setValueAtTime(500, t); flt.frequency.linearRampToValueAtTime(1300, t + 0.12); flt.frequency.linearRampToValueAtTime(900, t + Math.max(0.13, dur));
    held(g, t, 0.022 * v, 0.05, dur, 0.1);
    o.connect(flt); flt.connect(g); g.connect(leadBus);
    o.start(t); o.stop(t + dur + 0.25);
  }
  // Trompette ouverte, son chaud : petit glissé d'attaque, filtre qui s'ouvre, vibrato tardif
  function trumpet(m, t, dur, v = 1) {
    const f = mtof(m), o = ctx.createOscillator(), flt = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(f * 0.985, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.05);
    flt.type = 'lowpass'; flt.Q.value = 1.5;
    flt.frequency.setValueAtTime(700, t); flt.frequency.linearRampToValueAtTime(2600, t + 0.06); flt.frequency.linearRampToValueAtTime(1700, t + Math.max(0.07, dur));
    held(g, t, 0.019 * v, 0.03, dur, 0.1);
    vib([o], f, t, dur, 5.6, 0.008, Math.min(0.4, dur));
    o.connect(flt); flt.connect(g); g.connect(leadBus);
    o.start(t); o.stop(t + dur + 0.25);
  }
  // Sax ténor : deux dents de scie filtrées, petit glissé d'attaque, vibrato tardif, souffle
  function sax(m, t, dur, v = 1) {
    const f = mtof(m) / 2, g = ctx.createGain(), flt = ctx.createBiquadFilter(), form = ctx.createBiquadFilter();
    flt.type = 'lowpass'; flt.Q.value = 1.2;
    flt.frequency.setValueAtTime(900, t); flt.frequency.linearRampToValueAtTime(2200 + 600 * v, t + 0.08); flt.frequency.linearRampToValueAtTime(1500, t + Math.max(0.09, dur));
    form.type = 'peaking'; form.frequency.value = 1100; form.Q.value = 2; form.gain.value = 6;
    held(g, t, 0.03 * v, 0.04, dur, 0.12);
    const oscs = [0, 7].map(dt => {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.detune.value = dt;
      o.frequency.setValueAtTime(f * 0.97, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.06);
      o.connect(flt); o.start(t); o.stop(t + dur + 0.25);
      return o;
    });
    vib(oscs, f, t, dur, 5.4, 0.012, Math.min(0.35, dur));
    flt.connect(form); form.connect(g); g.connect(leadBus);
    noise(t, dur * 0.8, 0.005 * v, leadBus, 'bandpass', 2400, 1.2, 0.04); // souffle
  }
  // Guitare jazz (archtop) : attaque pincée, filtre qui se referme
  function guitar(m, t, dur, g, dest = keysBus) {
    const f = mtof(m), o = ctx.createOscillator(), o2 = ctx.createOscillator(), flt = ctx.createBiquadFilter(), out = ctx.createGain();
    const d = Math.max(0.2, dur);
    o.type = 'sawtooth'; o2.type = 'triangle'; o.frequency.value = f; o2.frequency.value = f * 1.002;
    flt.type = 'lowpass'; flt.Q.value = 0.8;
    flt.frequency.setValueAtTime(Math.min(3500, f * 7), t); flt.frequency.exponentialRampToValueAtTime(Math.max(250, f * 1.6), t + 0.35);
    out.gain.setValueAtTime(0.0001, t); out.gain.linearRampToValueAtTime(g, t + 0.004);
    out.gain.exponentialRampToValueAtTime(g * 0.4, t + 0.15); out.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.08);
    o.connect(flt); o2.connect(flt); flt.connect(out); out.connect(dest);
    [o, o2].forEach(x => { x.start(t); x.stop(t + d + 0.12); });
  }
  // Orgue à roues phoniques : tirettes (sinus harmoniques), trémolo de cabine Leslie, clic de touche
  function organ(m, t, dur, g, dest = keysBus) {
    const f = mtof(m), out = ctx.createGain();
    held(out, t, g, 0.008, dur, 0.06);
    [[0.5, 0.6], [1, 1], [1.5, 0.45], [2, 0.6], [3, 0.25], [4, 0.2]].forEach(([k, a], i) => {
      const o = ctx.createOscillator(), og = ctx.createGain();
      o.frequency.value = f * k; o.detune.value = i % 2 ? 4 : -4; og.gain.value = a;
      o.connect(og); og.connect(out); o.start(t); o.stop(t + dur + 0.15);
    });
    const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = 6.2; lg.gain.value = g * 0.2;
    l.connect(lg); lg.connect(out.gain); l.start(t); l.stop(t + dur + 0.15);
    out.connect(dest);
    noise(t, 0.012, g * 0.6, dest, 'bandpass', 2500, 1);
  }
  function lead(inst, m, t, dur, v = 1) {
    if (inst === 'sax') sax(m, t, dur, v);
    else if (inst === 'flute') flute(m, t, dur, v);
    else if (inst === 'muted') muted(m, t, dur, v);
    else if (inst === 'trumpet') trumpet(m, t, dur, v);
    else if (inst === 'vibes') vibes(m, t, Math.max(dur, 0.9), v);
    else if (inst === 'guitar') guitar(m - 12, t, dur, 0.05 * v, leadBus);
    else if (inst === 'organ') organ(m, t, dur, 0.016 * v, leadBus);
    else piano(m, t, 0.045 * v, Math.max(dur * 1.3, 0.35));
  }
  // Accompagnement (spread = arpège de l'accord en secondes par note)
  function comp(v, t, dur, g = 1, inst = tune.comp, spread = 0.008) {
    if (inst === 'rhodes') v.forEach((m, i) => rhodes(m, t + i * spread, 0.032 * g, dur));
    else if (inst === 'guitar') v.forEach((m, i) => guitar(m, t + i * Math.max(spread, 0.012), dur, 0.024 * g));
    else if (inst === 'organ') v.forEach(m => organ(m, t, dur, 0.011 * g));
    else v.forEach((m, i) => piano(m, t + i * spread, 0.03 * g, dur));
  }
  const bass = (m, t, dur = 0.55, g = 1) => {
    tone(mtof(m), t, dur, 0.28 * g, bassBus, 'triangle', 0.01); tone(mtof(m), t, dur * 0.6, 0.1 * g, bassBus, 'sine', 0.005);
    noise(t, 0.03, 0.03 * g, bassBus, 'bandpass', mtof(m) * 6, 2); // claquement de corde
  };
  const ride = (t, v = 1) => { noise(t, 0.45, 0.026 * v, drums, 'highpass', 6500); tone(5300 + Math.random() * 300, t, 0.3, 0.004 * v, drums); };
  const hat = (t, v = 1) => noise(t, 0.05, 0.026 * v, drums, 'highpass', 8500);
  const brush = (t, dur = 0.2, g = 0.02) => noise(t, dur, g, drums, 'bandpass', 2600, 0.6, dur * 0.15);
  const shaker = (t, v) => noise(t, 0.06, 0.012 * v, drums, 'highpass', 7000, 0.7, 0.01);
  const rim = t => { noise(t, 0.04, 0.05, drums, 'bandpass', 1700, 4); tone(820, t, 0.05, 0.02, drums, 'triangle'); };
  const snare = (t, g = 0.04) => { noise(t, 0.13, g, drums, 'bandpass', 1900, 0.8); tone(190, t, 0.07, g * 0.6, drums, 'triangle'); };
  const crash = (t, g = 1) => { noise(t, 1.8, 0.03 * g, drums, 'highpass', 4500, 0.5, 0.003); noise(t, 0.9, 0.012 * g, drums, 'bandpass', 3200, 0.7); };
  function skin(t, f0, f1, g, d) {
    const o = ctx.createOscillator(), k = ctx.createGain();
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + d * 0.8);
    k.gain.setValueAtTime(g, t); k.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(k); k.connect(drums); o.start(t); o.stop(t + d + 0.05);
  }
  const kick = (t, g = 0.09) => skin(t, 95, 45, g, 0.25);
  const tom = (t, f, g = 0.07) => { skin(t, f, f * 0.75, g, 0.3); noise(t, 0.05, g * 0.2, drums, 'bandpass', f * 4, 1); };
  function fill(t, B) {
    const n = pick([2, 3, 3, 4]), soft = tune.feel === 'ballad' ? 0.5 : 1;
    for (let k = 0; k < n; k++) { const tt = t + k * B / n; if (Math.random() < 0.5) snare(tt, 0.04 * soft); else tom(tt, [220, 180, 150, 120][k], 0.06 * soft); }
  }
  function drumSolo(t, B, beat) {
    const r = Math.random();
    if (r < 0.3) for (let k = 0; k < 3; k++) snare(t + k * B / 3, k ? 0.03 : 0.05);
    else if (r < 0.55) { tom(t, 170); tom(t + B * swing, 130); }
    else if (r < 0.75) { kick(t, 0.08); snare(t + B * swing, 0.045); }
    else if (r < 0.9) for (let k = 0; k < 3; k++) tom(t + k * B / 3, [210, 160, 120][k], 0.06);
    else { ride(t); kick(t, 0.06); }
    if (beat === 0 && Math.random() < 0.3) crash(t, 0.6);
  }

  /* ---------- Écriture : voicings, walking bass, phrases ---------- */
  const chordAt = st => { const form = bars.length * spb, i = (st % form + form) % form, b = bars[(i / spb) | 0]; return i % spb < spb / 2 ? b.a : b.b; };
  // Voicing le plus proche du précédent (conduite des voix), entre ~50 et ~75
  function voice(ch) {
    const pcs = ch.v.map(i => (ch.pc + i) % 12), prev = lastVoice ? lastVoice.reduce((a, b) => a + b) / lastVoice.length : 61;
    let best = null, bs = Infinity;
    for (let r = 0; r < pcs.length; r++) {
      const rot = pcs.slice(r).concat(pcs.slice(0, r)), v = [50 + (rot[0] - 50 + 120) % 12];
      for (let k = 1; k < rot.length; k++) v.push(v[k - 1] + ((rot[k] - v[k - 1] + 120) % 12 || 12));
      const avg = v.reduce((a, b) => a + b) / v.length, sc = Math.abs(avg - prev) + Math.abs(avg - 62) * 0.4;
      if (sc < bs) { bs = sc; best = v; }
    }
    return (lastVoice = best);
  }
  // Walking bass : fondamentale, notes de l'accord/gamme vers la cible, approche chromatique ou par la quinte
  function walk(ch, nx, n) {
    const out = [nearR(ch.pc, lastBass)], tgt = nearR(nx.pc, out[0]), pool = [];
    for (let m = 28; m <= 50; m++) if (ch.scPc.includes(m % 12)) pool.push(m);
    let c = out[0];
    for (let i = 1; i < n - 1; i++) {
      const dir = Math.sign(tgt - c) || (Math.random() < 0.5 ? 1 : -1);
      const cand = pool.filter(m => m !== c && Math.abs(m - c) <= 5 && (Math.sign(m - c) === dir || Math.random() < 0.2));
      const cts = cand.filter(m => ch.ctPc.includes(m % 12));
      const from = cts.length && Math.random() < 0.65 ? cts : cand;
      if (from.length) c = pick(from);
      out.push(c);
    }
    if (n > 1) {
      const r = Math.random();
      let ap = r < 0.55 ? tgt + (c > tgt ? 1 : -1) : r < 0.75 ? tgt + (c > tgt ? -1 : 1) : nearR((nx.pc + 7) % 12, tgt);
      if (ap < 28 || ap > 50) ap = tgt + (tgt > 39 ? -1 : 1);
      out.push(ap);
    }
    lastBass = out[out.length - 1];
    return out;
  }
  // Ligne de soliste : marches de gamme / arpèges, changements de direction, notes de l'accord sur les temps
  function lineNext(ch, strong) {
    if (Math.random() < 0.12) L.arp = !L.arp;
    const pool = (L.arp ? ch.ct : ch.s).filter(inLead);
    let i = pool.indexOf(near(pool, L.m));
    if (Math.random() < (L.run > 5 ? 0.5 : 0.15)) { L.dir = -L.dir; L.run = 0; }
    const r = Math.random(), k = L.arp ? 1 : r < 0.7 ? 1 : r < 0.92 ? 2 : 3;
    i += L.dir * k; L.run++;
    if (i < 0 || i >= pool.length) { L.dir = -L.dir; L.run = 0; i = Math.max(0, Math.min(pool.length - 1, i + 2 * L.dir * k)); }
    let m = pool[i];
    if (strong && !ch.ctPc.includes(m % 12)) {
      const c = ch.ct.filter(inLead), d = c.filter(n => L.dir > 0 ? n > m : n < m);
      m = near(d.length ? d : c, m);
    }
    return (L.m = m);
  }
  // Phrase improvisée de 2 mesures (croches swinguées, triolets, approches chromatiques, note finale tenue)
  function planSolo(st0, ballad) {
    const span = 2 * spb, evs = [];
    if (Math.random() < (ballad ? 0.3 : 0.2)) return evs; // on laisse respirer
    let p = ballad ? rnd(3) : pick([0, 1, 1, 2, 3, 3, 5]);
    const end = Math.min(span - 2, p + (ballad ? 4 + rnd(5) : 6 + rnd(9)));
    L.dir = Math.random() < 0.5 ? 1 : -1; L.run = 0;
    while (p < end) {
      const on = p % 2 === 0;
      if (on && p + 1 < end && Math.random() < (ballad ? 0.2 : 0.14)) {
        for (let k = 0; k < 3; k++) evs.push({ st: st0 + p, sub: k / 3, dur: 0.36 });
        p += 2; continue;
      }
      if (ballad && on && Math.random() < 0.55) { evs.push({ st: st0 + p, sub: 0, dur: 0.95 }); p += 2; continue; }
      evs.push({ st: st0 + p, sub: 0, dur: (on ? swing : 1 - swing) * 1.05, e: 1 }); p++;
    }
    evs.push({ st: st0 + p, sub: 0, dur: Math.min(span - p, 2 + rnd(5)) * 0.45, last: 1 });
    for (let i = 0; i < evs.length; i++) {
      const e = evs[i], on = e.st % 2 === 0 && !e.sub, nxt = evs[i + 1];
      if (e.e && !on && nxt && nxt.st === e.st + 1 && !nxt.sub && Math.random() < 0.3) {
        nxt.m = lineNext(chordAt(nxt.st), true);
        e.m = nxt.m + (Math.random() < 0.6 ? -1 : 1); // approche chromatique de la note visée
        e.v = 0.95; nxt.v = 0.85; i++; continue;
      }
      e.m = lineNext(chordAt(e.st), e.last || (on && (e.st % spb === 0 || Math.random() < 0.7)));
      e.v = Math.random() < 0.08 ? 0.55 : on ? 0.82 : 1; // accents sur les contretemps, quelques notes fantômes
    }
    return evs;
  }
  // Thème : motif rythmique A, réponse B, cadence C ; contour appliqué sur chaque accord (marches harmoniques)
  function newMotif(dense, span) {
    const pos = new Set([dense && Math.random() < 0.4 ? 1 : 0]);
    const n = (dense ? 4 : 3) + rnd(4);
    while (pos.size < n) pos.add(rnd(span - 3));
    const ps = [...pos].sort((a, b) => a - b);
    return ps.map((p, i) => ({ p, len: Math.min(6, (ps[i + 1] ?? span) - p), d: pick([-2, -1, -1, 1, 1, 2, 3, -3]) }));
  }
  function makeHead() {
    const span = 2 * spb, dense = tune.feel !== 'ballad';
    const A = newMotif(dense, span), Bm = newMotif(dense, span);
    const C = A.filter(n => n.p < spb).map(n => ({ ...n, len: Math.min(n.len, spb - n.p) })).concat([{ p: spb, len: spb, d: 0 }]);
    head = {};
    const nph = bars.length / 2;
    for (let k = 0; k < nph; k++) {
      const mo = k === nph - 1 || k % 4 === 3 ? C : k % 2 ? Bm : A;
      let m = null;
      for (const n of mo) {
        const rs = k * span + n.p, ch = chordAt(rs), ct = ch.ct.filter(inLead);
        if (m === null) m = near(ct, k % 2 ? 76 : 72);
        else { const sc = ch.s.filter(inLead); m = sc[Math.max(0, Math.min(sc.length - 1, sc.indexOf(near(sc, m)) + n.d))]; }
        if (n.p % spb === 0 || (spb === 8 && n.p % 4 === 0)) m = near(ct, m);
        head[rs] = { m, len: n.len, v: n.p % 2 ? 1 : 0.88 };
      }
    }
  }

  function nextIdx() {
    if (!bag.length) bag = TUNES.map((_, i) => i).filter(i => !tune || i !== tune.idx).sort(() => Math.random() - 0.5);
    return bag.pop();
  }
  function loadTune(i) {
    const T = TUNES[i], tr = rnd(7) - 3;
    tune = { ...T, idx: i, bpm: Math.round(T.bpm * (0.94 + Math.random() * 0.12)) };
    spb = (T.meter || 4) * 2;
    swing = T.feel === 'bossa' ? 0.5 : tune.bpm >= 170 ? 0.58 : tune.bpm >= 130 ? 0.62 : 0.66;
    bars = T.chords.map(c => { const [a, b] = c.split('|').map(x => parse(x, tr)); return { a, b: b || a }; });
    // Thème, chorus de solos (2 min ~ 2 min 30 au total), thème final
    const n = Math.max(3, Math.min(10, Math.round(tune.bpm * 2.3 / (bars.length * spb / 2))));
    const who = [T.lead, T.solo2 || 'piano', T.solo3 || T.lead];
    plan = [{ kind: 'head' }];
    for (let k = 0; k < n - 2; k++) plan.push({ kind: 'solo', who: who[k % 3] });
    plan.push({ kind: 'head' });
    if (T.feel === 'swing' && n >= 5 && Math.random() < 0.7) plan[n - 2].trade = true; // 4 mesures soliste / 4 batterie
    step = 0; lastVoice = null; phrase = []; lastBass = 36; L = { m: 72, dir: 1, run: 0, arp: false };
    makeHead();
    onTrack(tune.name);
  }
  // Coda : accord de tonique arpégé, neuvième tenue au soliste, cymbale
  function ending(t) {
    const B = 60 / tune.bpm, ch = bars[0].a, d = Math.max(3, B * 5);
    comp(voice(ch), t, d, 1.1, tune.comp === 'organ' ? 'organ' : 'piano', 0.06);
    bass(nearR(ch.pc, 33), t, d * 0.8);
    lead(tune.lead, 72 + (ch.pc + 2 - 72 + 120) % 12, t + 0.05, d * 0.7, 0.9);
    crash(t, tune.feel === 'ballad' ? 0.5 : 0.9); kick(t, 0.07);
    return d + 1.8;
  }

  /* ---------- Section rythmique ---------- */
  const COMP4 = [[0, 3], [3], [2, 5], [4, 7], [1, 4], [3, 6], [0, 5], [5], [7], [2, 7], [1], [3, 7]];
  const COMP3 = [[2, 4], [3], [2], [4], [1, 4], [3, 5], [0]];
  function playStep(st, t) {
    const nb = bars.length, form = nb * spb, sec = Math.min(plan.length - 1, (st / form) | 0), inF = st % form;
    const bar = (inF / spb) | 0, pos = inF % spb, beat = pos >> 1, off = pos & 1, beats = spb / 2;
    const part = plan[sec], solo = part.kind === 'solo', B = 60 / tune.bpm, feel = tune.feel;
    const split = bars[bar].a !== bars[bar].b, cb = split ? beats / 2 : beats, cs = split && beat >= beats / 2 ? beats / 2 : 0;
    const barStart = st - pos, nx = chordAt(barStart + (cs + cb) * 2);
    // L'accompagnateur laisse la place quand c'est son tour de soliste
    const ci = solo && part.who === tune.comp ? (tune.comp === 'piano' ? 'guitar' : 'piano') : tune.comp;

    if (pos === cs * 2) {
      cur = chordAt(st);
      if (solo && cur.dom && Math.random() < 0.28) cur = mk(cur.pc + 6, '7#11'); // substitution tritonique
      curVoice = voice(cur);
      const two = feel === 'swing' && tune.two && !solo;
      walkBuf = walk(cur, nx, feel === 'swing' ? (two ? Math.max(1, cb / 2) : cb) : feel === 'waltz' ? (solo ? cb : 2) : Math.max(1, cb / 2));
    }
    if (pos === 0) compPat = pick(spb === 6 ? COMP3 : COMP4);
    if (sec > 0 && inF === 0) { crash(t, feel === 'ballad' ? 0.5 : 1); kick(t, 0.08); }

    if (part.trade && ((bar >> 2) & 1)) { if (!off) drumSolo(t, B, beat); return; } // échange avec la batterie

    const k = beat - cs;
    if (feel === 'swing') {
      const two = tune.two && !solo;
      if (!off) {
        if (!two) bass(walkBuf[k], t, B * 0.92);
        else if (k % 2 === 0) bass(walkBuf[k >> 1], t, B * 1.8);
        if (solo && !two && k < cb - 1 && Math.random() < 0.07) bass(walkBuf[k], t + B * 0.66, 0.12, 0.45); // note fantôme
        ride(t, beat % 2 ? 1 : 0.8);
        if (beat % 2) hat(t);
        kick(t, 0.018); // grosse caisse « plume »
      } else {
        if (beat % 2) ride(t, 0.6);
        if (Math.random() < (solo ? 0.16 : 0.07)) snare(t, 0.012 + Math.random() * 0.012);
        if (solo && Math.random() < 0.035) kick(t, 0.07);
      }
      if (ci === 'guitar' && tune.comp === 'guitar') { if (!off) comp(curVoice.slice(0, 3), t, 0.16, beat % 2 ? 1 : 0.8, 'guitar'); } // pompe à la Basie
      else if (compPat.includes(pos) && !(solo && ci !== tune.comp && Math.random() < 0.5))
        comp(pos === spb - 1 ? voice(chordAt(barStart + spb)) : curVoice, t, pos === spb - 1 ? B * 1.2 : B * 0.4, solo ? 0.85 : 1, ci);
    } else if (feel === 'bossa') {
      const rb = nearR(cur.pc, 36), fifth = rb + 7 > 48 ? rb - 5 : rb + 7;
      if (pos === 0 || pos === 4) bass(rb, t, B * 0.9);
      if (pos === 3 || pos === 7) bass(fifth, t, B * 0.4);
      shaker(t, off ? 0.6 : 1);
      if ((bar % 2 === 0 ? [0, 3, 6] : [2, 4]).includes(pos)) rim(t);
      if (pos === 0 || pos === 3) kick(t, 0.05);
      if ((bar % 2 === 0 ? [0, 3, 6] : [2, 5]).includes(pos) && Math.random() < 0.85)
        comp(pos >= 6 ? voice(chordAt(barStart + spb)) : curVoice, t, B * 0.5, 1, ci);
    } else if (feel === 'ballad') {
      if (!off) {
        if (k % 2 === 0) bass(walkBuf[k >> 1] ?? walkBuf[0], t, B * 1.8);
        brush(t, B * 0.9, 0.011);
        if (beat % 2) hat(t, 0.6);
      }
      if (pos === cs * 2) comp(curVoice, t, B * cb * 0.8, 1.1, ci, 0.05); // accord arpégé
      if (pos === 5 && Math.random() < 0.4) piano(curVoice[curVoice.length - 1] + 12, t, 0.02, B * 2);
    } else if (feel === 'waltz') {
      if (!off) {
        if (solo) bass(walkBuf[beat], t, B * 0.92);
        else if (beat === 0) bass(walkBuf[0], t, B * 1.9);
        else if (beat === 2) bass(walkBuf[1], t, B * 0.9);
        ride(t, beat === 0 ? 0.9 : 0.7);
        if (beat === 1) hat(t);
        if (beat === 0) kick(t, 0.03);
      } else if (beat === 1) ride(t, 0.55);
      if (compPat.includes(pos)) comp(curVoice, t, B * 0.6, 0.9, ci);
    } else { // soul-jazz
      const rb = nearR(cur.pc, 33), riff = { 0: [0, 0.8], 3: [0, 0.35], 4: [7, 0.7], 6: [10, 0.4], 7: [12, 0.3] }[pos];
      if (riff) bass(rb + riff[0], t, B * riff[1]);
      if (pos === 0 || pos === 4 || (pos === 3 && Math.random() < 0.5)) kick(t, 0.075);
      if (pos === 2 || pos === 6) snare(t, 0.055);
      hat(t, off ? 0.55 : 0.9);
      if (pos === 7 && Math.random() < 0.3) noise(t, 0.2, 0.014, drums, 'highpass', 7000); // charleston ouvert
      if ((pos === 1 || pos === 5) && Math.random() < 0.8) comp(curVoice, t, B * 0.3, 1, ci);
      else if (pos === 0 && Math.random() < 0.25) comp(curVoice, t, B * 1.6, 0.7, ci);
    }
    if (!off && bar === nb - 1 && sec < plan.length - 1 && beat >= beats - (Math.random() < 0.5 ? 1 : 2)) fill(t, B);
    else if (!off && bar % 8 === 7 && beat === beats - 1 && Math.random() < 0.4) snare(t + B * swing, 0.03);

    // Soliste
    if (part.kind === 'head') {
      const h = head[inF];
      if (h) lead(tune.lead, h.m, t, h.len * B * 0.5 * 0.92, h.v);
    } else {
      if (pos === 0 && bar % 2 === 0 && !phrase.some(e => e.st >= st)) phrase = planSolo(st, feel === 'ballad');
      for (const e of phrase) if (e.st === st) lead(part.who, e.m, t + e.sub * B, e.dur * B, e.v);
      phrase = phrase.filter(e => e.st > st);
    }
  }

  function schedule() {
    while (nextT < ctx.currentTime + 0.25) {
      if (step % spb === 0 && (pendingNext || step >= bars.length * spb * plan.length)) {
        nextT += pendingNext ? 0.8 : ending(nextT); // petite respiration entre deux morceaux
        pendingNext = false;
        loadTune(nextIdx());
      }
      playStep(step, nextT);
      const B = 60 / tune.bpm;
      nextT += step % 2 === 0 ? B * swing : B * (1 - swing); // croches (swinguées sauf en bossa)
      step++;
    }
  }

  // Ambiance de club : brouhaha de conversations (bruit filtré modulé) et verres qui tintent
  function startRoom() {
    if (room) return;
    room = ctx.createGain(); room.gain.value = 1; room.connect(master);
    room.nodes = [];
    for (let v = 0; v < 4; v++) {
      const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 380 + v * 180; bp.Q.value = 1.4;
      const g = ctx.createGain(); g.gain.value = 0.012;
      const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 2.2 + v * 0.9; lg.gain.value = 0.009;
      const slow = ctx.createOscillator(), sg = ctx.createGain(); slow.frequency.value = 0.07 + v * 0.05; sg.gain.value = 0.006;
      lfo.connect(lg); lg.connect(g.gain); slow.connect(sg); sg.connect(g.gain);
      src.connect(bp); bp.connect(g); g.connect(room);
      src.start(ctx.currentTime, Math.random()); lfo.start(); slow.start();
      room.nodes.push(src, lfo, slow);
    }
    const clink = () => {
      if (!room) return;
      const t = ctx.currentTime, f = 2600 + Math.random() * 1800, n = Math.random() < 0.4 ? 2 : 1;
      for (let k = 0; k < n; k++) { tone(f, t + k * 0.09, 0.5, 0.008, room); tone(f * 2.76, t + k * 0.09, 0.25, 0.003, room); }
      clinkTimer = setTimeout(clink, 2500 + Math.random() * 7000);
    };
    clinkTimer = setTimeout(clink, 3000);
  }
  function stopRoom() {
    if (!room) return;
    clearTimeout(clinkTimer);
    room.nodes.forEach(n => { try { n.stop(); } catch (e) { /* déjà arrêté */ } });
    room.disconnect(); room = null;
  }

  function startMusic() {
    init();
    ctx.resume();
    startRoom();
    if (timer) return;
    nextT = ctx.currentTime + 0.1;
    timer = setInterval(schedule, 50);
  }
  function stopMusic() { clearInterval(timer); timer = null; stopRoom(); }

  return {
    init, startMusic,
    resume() { if (musicOn) startMusic(); }, // démarre / relance la musique sauf si l'utilisateur l'a coupée
    toggleMusic() { musicOn = !musicOn; if (musicOn) startMusic(); else stopMusic(); return musicOn; },
    nextTrack() { if (!ctx) return; if (timer) pendingNext = true; else loadTune(nextIdx()); },
    onTrack(cb) { onTrack = cb; if (tune) cb(tune.name); },
    setVolume(v) { if (master) master.gain.value = v; },
    card() { if (!ctx) return; const t = ctx.currentTime; noise(t, 0.08, 0.25, sfx, 'bandpass', 3800, 1.2); },
    chip() {
      if (!ctx) return; const t = ctx.currentTime;
      for (let k = 0; k < 3; k++) tone(2800 + Math.random() * 1800, t + k * 0.035, 0.09, 0.05, sfx);
      noise(t, 0.05, 0.06, sfx, 'highpass', 5000);
    },
    turn() { if (!ctx) return; const t = ctx.currentTime; tone(660, t, 0.35, 0.06, sfx); tone(990, t + 0.09, 0.4, 0.05, sfx); },
    notify() { if (!ctx) return; const t = ctx.currentTime; tone(1046, t, 0.5, 0.05, sfx); tone(1568, t + 0.12, 0.6, 0.045, sfx); },
    win() { if (!ctx) return; const t = ctx.currentTime; [523, 659, 784, 1047].forEach((f, i) => tone(f, t + i * 0.08, 0.6, 0.05, sfx)); },
  };
})();
if (typeof module !== 'undefined') module.exports = { Sound };
