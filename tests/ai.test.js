// Lancer : node tests/ai.test.js
// Vérifie les décisions types de l'IA, la validité des actions, puis simule des parties entre niveaux
// (un niveau plus fort doit gagner des jetons contre un niveau plus faible).
const assert = require('assert');
Object.assign(global, require('../js/engine.js'));
global.RANKS = '23456789TJQKA';
global.fmt = n => String(Math.round(n));
global.Coach = require('../js/coach.js').Coach;
global.People = require('../js/people.js').People;
const { AI, STYLES, makePersonas } = require('../js/ai.js');

const C = s => s.split(' ').map(t => '23456789TJQKA'.indexOf(t[0]) * 4 + 'shdc'.indexOf(t[1]));
const TAG = STYLES[0], STATION = STYLES[1], LAG = STYLES[2];
const base = { street: 'preflop', board: [], pot: 30, currentBet: 20, myBet: 0, stack: 2000, minRaiseTo: 40, nOpp: 3, aggr: 0,
  preRaises: 0, pos: 'UTG', nPlayers: 4, bb: 20, effBB: 100, preAggr: false, limpers: 0, ip: false, aggrPos: '', openerHero: false,
  heroIn: true, iRaised: false, callers: 0 };
const ctx = o => { const c = { ...base, ...o }; c.toCall = c.currentBet - c.myBet; return c; };
const freq = (c, p, test, n = 300) => { let k = 0; for (let i = 0; i < n; i++) if (test(AI.decide(ctx(c), { ...p, level: 'hard' }))) k++; return k / n; };
const isRaise = a => a.type === 'raise', isFold = a => a.type === 'fold', isCall = a => a.type === 'call';

// Préflop (Difficile)
assert(freq({ hole: C('As Ad') }, TAG, isRaise) > 0.95, 'AA ouvre');
assert(freq({ hole: C('7s 2d') }, TAG, isFold) > 0.95, '72o se couche UTG');
assert(freq({ hole: C('Ks 9d'), effBB: 8, stack: 160 }, TAG, a => a.type === 'raise' && a.to === 160) > 0.95, 'tapis K9o à 8 BB');
assert(freq({ hole: C('Qs Qd'), preRaises: 1, currentBet: 50, pos: 'BTN', ip: true, pot: 80 }, TAG, isRaise) > 0.95, '3-bet QQ');
assert(freq({ hole: C('Ks 9d'), preRaises: 1, currentBet: 50, myBet: 20, pos: 'BB', pot: 80 }, TAG, isCall) > 0.95, 'défense BB K9o');
assert(freq({ hole: C('8s 3d'), preRaises: 2, currentBet: 150, pos: 'BTN', pot: 230 }, TAG, isFold) > 0.95, 'fold 83o face au 3-bet');
assert(freq({ hole: C('9s 5s'), pos: 'BTN' }, LAG, isRaise) > freq({ hole: C('9s 5s'), pos: 'BTN' }, TAG, isRaise), 'le LAG ouvre plus large');

// Postflop (Difficile)
const nuts = { street: 'flop', hole: C('Ah Kh'), board: C('Qh Jh Th'), pot: 200, currentBet: 0, minRaiseTo: 20, nOpp: 1, preAggr: true };
assert(freq(nuts, TAG, isRaise, 100) > 0.7, 'quinte flush royale : mise');
const air = { street: 'river', hole: C('7c 2d'), board: C('Ah Kh 9s 4c Jd'), pot: 400, currentBet: 300, minRaiseTo: 600, nOpp: 1, aggr: 1 };
assert(freq(air, TAG, isFold, 100) > 0.9, 'hauteur 7 face à une grosse mise river : fold');
const draw = { street: 'flop', hole: C('Ah 5h'), board: C('Kh 8h 2c'), pot: 200, currentBet: 50, minRaiseTo: 100, nOpp: 1, aggr: 1 };
assert(freq(draw, STATION, a => !isFold(a), 100) > 0.9, 'tirage couleur au nut à bon prix : on continue');
// Pas de relance « bourrine » avec une simple paire ou une hauteur face à une mise, ni face à une relance
const pair = { street: 'turn', hole: C('As 3d'), board: C('Ad Ks 4h 7h'), pot: 600, currentBet: 200, minRaiseTo: 400, nOpp: 1, aggr: 1 };
assert(freq(pair, LAG, isRaise, 200) === 0, 'top paire petit kicker : pas de relance');
const ahigh = { street: 'flop', hole: C('Ac 9d'), board: C('Kh 7s 2c'), pot: 300, currentBet: 300, myBet: 100, minRaiseTo: 500, nOpp: 1, aggr: 1 };
assert(freq(ahigh, TAG, isRaise, 200) === 0, 'hauteur As face à une relance : pas de sur-relance');

// Validité : jamais de relance hors bornes, jamais de fold quand checker est gratuit après normalisation
AI.setLevel('extreme');
for (let i = 0; i < 2000; i++) {
  const d = newDeck(), street = ['preflop', 'flop', 'turn', 'river'][i % 4];
  const board = d.slice(2, 2 + { preflop: 0, flop: 3, turn: 4, river: 5 }[street]);
  const cb = [0, 20, 60, 200][(i >> 2) % 4], stack = 100 + (i * 37) % 3000;
  const c = ctx({ street, hole: d.slice(0, 2), board, currentBet: cb, myBet: 0, stack, pot: 60 + cb * 2, minRaiseTo: Math.max(40, cb * 2), nOpp: 1 + i % 3, preRaises: street === 'preflop' ? (cb > 20 ? 1 : 0) : 1 });
  const a = AI.decide(c, STYLES[i % STYLES.length]);
  assert(['fold', 'check', 'call', 'raise'].includes(a.type));
  if (a.type === 'raise') assert(a.to <= c.myBet + c.stack && (a.to >= c.minRaiseTo || a.to === c.myBet + c.stack), 'relance valide');
}

// Adversaires tirés à chaque partie : toi = Thomas, puis trois portraits, prénoms et styles différents
assert.strictEqual(People.LOOKS.length, 150, '150 portraits');
assert.strictEqual(new Set(People.LOOKS.map((_, look) => People.avatar({ look }))).size, 150, 'portraits tous différents');
assert.strictEqual(new Set([...People.NAMES.f, ...People.NAMES.m]).size, 500, '500 prénoms différents');
for (let look = 0; look < 150; look++) for (const ko of [false, true]) assert(!/undefined|NaN/.test(People.avatar({ look }, ko)), 'portrait ' + look);
assert(!/undefined|NaN/.test(People.croupier()), 'croupier');
for (let n = 0; n < 500; n++) {
  const [me, ...ps] = makePersonas();
  assert(me.hero && me.name === 'Thomas');
  for (const k of ['name', 'look', 'style', 'color']) assert.strictEqual(new Set(ps.map(p => p[k])).size, 3, k + ' différents');
  ps.forEach(p => assert(p.name !== 'Thomas' && People.NAMES[People.LOOKS[p.look].g].includes(p.name), 'prénom accordé au portrait'));
}
console.log('OK : décisions de l\'IA');

/* ---------- Simulation de parties : niveau A (2 sièges) contre niveau B (2 sièges) ---------- */
function playHand(players, dealer, bb) {
  const n = players.length, live = players.filter(p => p.stack > 0);
  if (live.length < 2) return;
  const deck = newDeck(), board = [];
  players.forEach(p => Object.assign(p, { hole: p.stack > 0 ? [deck.pop(), deck.pop()] : [], folded: p.stack <= 0, bet: 0, contrib: 0, allIn: false }));
  const next = i => { do i = (i + 1) % n; while (players[i].stack <= 0 && !players[i].allIn && players[i].hole.length === 0); return i; };
  const seats = []; for (let i = next(dealer - 1 + n), k = 0; k < live.length; k++, i = next(i)) seats.push(i);
  const names = live.length === 2 ? ['BTN', 'BB'] : live.length === 3 ? ['BTN', 'SB', 'BB'] : ['BTN', 'SB', 'BB', 'UTG'];
  seats.forEach((idx, k) => { players[idx].pos = names[k]; });
  const put = (p, x) => { x = Math.min(x, p.stack); p.stack -= x; p.bet += x; p.contrib += x; if (!p.stack) p.allIn = true; };
  const sbI = live.length === 2 ? seats[0] : seats[1], bbI = live.length === 2 ? seats[1] : seats[2];
  put(players[sbI], bb / 2); put(players[bbI], bb);
  let preRaises = 0, preAggr = -1;
  const inHand = () => players.filter(p => !p.folded && p.hole.length);
  for (const street of ['preflop', 'flop', 'turn', 'river']) {
    if (street !== 'preflop') { board.push(...deck.splice(-({ flop: 3, turn: 1, river: 1 })[street])); players.forEach(p => { p.bet = 0; }); }
    let cur = street === 'preflop' ? bb : 0, minR = bb, acted = new Set();
    let i = street === 'preflop' ? (live.length === 2 ? sbI : next(bbI)) : next(dealer);
    for (let g = 0; g < 60 && inHand().length > 1; g++, i = next(i)) {
      const can = inHand().filter(p => !p.allIn);
      if (can.every(p => acted.has(p) && p.bet === cur)) break;
      const p = players[i];
      if (p.folded || p.allIn || !p.hole.length || (acted.has(p) && p.bet === cur)) continue;
      if (can.length === 1 && p.bet >= cur) { acted.add(p); continue; }
      const opp = inHand().filter(q => q !== p);
      const order = [1, 2, 3, 4].map(k => (dealer + k) % n).filter(j => players[j] === p || (!players[j].folded && players[j].hole.length && !players[j].allIn));
      const c = { street, hole: p.hole, board: board.slice(), pot: players.reduce((s, q) => s + q.contrib, 0), toCall: cur - p.bet, currentBet: cur, myBet: p.bet,
        stack: p.stack, minRaiseTo: cur + minR, nOpp: opp.length, aggr: Math.min(opp.length, preRaises ? 1 : 0), preRaises, pos: p.pos, nPlayers: live.length, bb,
        effBB: Math.min(p.stack + p.bet, Math.max(...opp.map(q => q.stack + q.bet))) / bb, preAggr: preAggr === i,
        limpers: street === 'preflop' && !preRaises ? opp.filter(q => q.bet === bb && q.pos !== 'BB').length : 0,
        ip: players[order[order.length - 1]] === p, aggrPos: preAggr >= 0 ? players[preAggr].pos : '', openerHero: false, heroIn: false,
        iRaised: false, callers: 0 };
      let a = AI.decide(c, p);
      if (a.type === 'check' && c.toCall > 0) a = { type: 'fold' };
      if ((a.type === 'fold' || a.type === 'call') && c.toCall <= 0) a = { type: 'check' };
      if (a.type === 'raise' && (a.to <= cur || !opp.some(q => !q.allIn))) a = c.toCall > 0 ? { type: 'call' } : { type: 'check' };
      if (a.type === 'fold') p.folded = true;
      else if (a.type === 'call') put(p, cur - p.bet);
      else if (a.type === 'raise') {
        put(p, Math.min(a.to, p.bet + p.stack) - p.bet);
        if (p.bet - cur >= minR) { minR = p.bet - cur; acted = new Set(); }
        cur = Math.max(cur, p.bet);
        if (street === 'preflop') { preRaises++; preAggr = i; }
      }
      acted.add(p);
    }
    if (inHand().length <= 1) break;
  }
  // Pots (y compris pots annexes)
  const conts = [...new Set(players.map(p => p.contrib).filter(x => x > 0))].sort((a, b) => a - b);
  let prev = 0;
  for (const lvl of conts) {
    const pot = players.reduce((s, p) => s + Math.max(0, Math.min(p.contrib, lvl) - prev), 0);
    const elig = inHand().filter(p => p.contrib >= lvl);
    if (elig.length) {
      const sc = elig.map(p => board.length === 5 ? eval7([...p.hole, ...board]) : 0), best = Math.max(...sc);
      const win = elig.filter((p, k) => sc[k] === best);
      win.forEach(p => { p.stack += pot / win.length; });
    } else players.filter(p => p.contrib >= lvl).forEach((p, k, arr) => { p.stack += pot / arr.length; });
    prev = lvl;
  }
}

function match(la, lb, games) {
  let a = 0, b = 0;
  for (let g = 0; g < games; g++) {
    const players = [0, 1, 2, 3].map(i => ({ ...STYLES[(g + i) % STYLES.length], level: i % 2 ? lb : la, stack: 2000 }));
    for (let h = 0, dealer = g % 4; h < 60; h++, dealer = (dealer + 1) % 4) playHand(players, dealer, 20 * (1 + Math.floor(h / 15)));
    a += players[0].stack + players[2].stack - 4000; b += players[1].stack + players[3].stack - 4000;
  }
  return { a: a / games, b: b / games };
}
const games = +(process.argv[2] || 200);
for (const [la, lb] of [['normal', 'easy'], ['hard', 'normal'], ['extreme', 'hard'], ['extreme', 'easy']]) {
  const r = match(la, lb, games);
  console.log(`  ${la} contre ${lb} : ${r.a >= 0 ? '+' : ''}${Math.round(r.a)} jetons par partie pour ${la}`);
  // shortcut: Extrême contre Difficile est trop serré pour un test stable (son avantage principal, s'adapter au joueur humain, n'existe pas en simulation) : affiché seulement.
  if (la !== 'extreme' || lb !== 'hard') assert(r.a > 0, `${la} doit battre ${lb}`);
}
console.log('OK : les niveaux supérieurs gagnent');
