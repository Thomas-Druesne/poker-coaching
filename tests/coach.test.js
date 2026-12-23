// Lancer : node tests/coach.test.js
const assert = require('assert');
Object.assign(global, require('../js/engine.js'));
global.RANKS = '23456789TJQKA';
global.fmt = n => String(Math.round(n));
const { Coach } = require('../js/coach.js');

const C = s => s.split(' ').map(t => '23456789TJQKA'.indexOf(t[0]) * 4 + 'shdc'.indexOf(t[1]));
const combos = set => [...set].reduce((n, h) => n + (h.length === 2 ? 6 : h[2] === 's' ? 4 : 12), 0);

// Notation de ranges
assert.strictEqual(Coach.range('22+').size, 13);
assert.strictEqual(Coach.range('A2s+').size, 12);
assert.deepStrictEqual([...Coach.range('A5s-A2s')].sort(), ['A2s', 'A3s', 'A4s', 'A5s']);
assert.deepStrictEqual([...Coach.range('99-77')].sort(), ['77', '88', '99']);
assert.strictEqual(Coach.range('AK').size, 2);
assert.throws(() => Coach.range('XYZ'));

// Les ranges d'ouverture ont la bonne largeur (~27 % UTG, ~45 % BTN)
const utg = combos(Coach.range('22+, A2s+, K6s+, Q8s+, J8s+, T8s+, 97s+, 87s, 76s, 65s, 54s, A8o+, KTo+, QTo+, JTo')) / 1326;
const btn = combos(Coach.range('22+, A2s+, K2s+, Q4s+, J6s+, T6s+, 96s+, 85s+, 74s+, 64s+, 53s+, 43s, A2o+, K8o+, Q9o+, J9o+, T8o+, 98o, 87o')) / 1326;
assert(utg > 0.22 && utg < 0.32, 'UTG ' + utg);
assert(btn > 0.4 && btn < 0.52, 'BTN ' + btn);

// Lecture du board et tirages
assert.strictEqual(Coach.texture(C('Ks 7d 2c')).wet, false);
assert.strictEqual(Coach.texture(C('9h 8h 6c')).wet, true);
assert.strictEqual(Coach.drawInfo(C('Ah Kh'), C('7h 2h 9c')).outs, 9);
assert.strictEqual(Coach.drawInfo(C('9s 8d'), C('7h 6c 2s')).outs, 8);

// Décisions types
const base = { street: 'preflop', board: [], pot: 30, currentBet: 20, myBet: 0, stack: 2000, minRaiseTo: 40, nOpp: 3, aggr: 0,
  preRaises: 0, pos: 'BTN', nPlayers: 4, bb: 20, effBB: 100, preAggr: false, limpers: 0 };
const verdict = (ctx, act) => Coach.analyzeHand([{ ctx: { ...base, ...ctx, toCall: (ctx.currentBet ?? base.currentBet) - (ctx.myBet ?? 0) }, act }]).items[0];
assert.strictEqual(verdict({ hole: C('As Ks') }, { type: 'fold' }).verdict, 'blunder', 'fold AKs au bouton');
assert.strictEqual(verdict({ hole: C('7s 2d') }, { type: 'fold' }).verdict, 'good', 'fold 72o');
assert.strictEqual(verdict({ hole: C('Qs Js') }, { type: 'call' }).verdict, 'mistake', 'limp QJs');
assert.strictEqual(verdict({ hole: C('Qs Js') }, { type: 'raise', to: 50 }).verdict, 'good', 'open QJs 2,5 BB');
assert.strictEqual(verdict({ hole: C('Ks 9d'), effBB: 8, stack: 160 }, { type: 'raise', to: 160 }).verdict, 'good', 'tapis K9o à 8 BB');
assert.strictEqual(verdict({ hole: C('Ks 9d'), pos: 'BB', preRaises: 1, currentBet: 50, myBet: 20, pot: 80 }, { type: 'fold' }).verdict, 'mistake', 'défense BB');
assert.strictEqual(verdict({ hole: C('5s 5d'), limpers: 1, pot: 50 }, { type: 'call' }).verdict, 'good', 'overlimp 55');
assert.strictEqual(verdict({ hole: C('As Qd'), limpers: 1, pot: 50 }, { type: 'call' }).verdict, 'mistake', 'AQo doit isoler');
assert.strictEqual(verdict({ hole: C('As Td'), effBB: 12, stack: 240, preRaises: 1, currentBet: 50, aggrPos: 'BTN', pos: 'BB', myBet: 20 }, { type: 'raise', to: 260 }).verdict, 'good', 'resteal ATo');
assert.strictEqual(verdict({ hole: C('As Td'), effBB: 12, stack: 240, preRaises: 1, currentBet: 50, aggrPos: 'BTN', pos: 'BB', myBet: 20 }, { type: 'call' }).verdict, 'ok', 'call à moitié engagé');
const riverCheck = Coach.analyzeHand([{ ctx: { ...base, street: 'river', hole: C('Ah Ad'), board: C('As Kd 7c 4h 2s'), currentBet: 0, toCall: 0, pot: 200, nOpp: 1, aggr: 0 }, act: { type: 'check' } }]).items[0];
assert.strictEqual(riverCheck.concept, 'Value bet', "brelan d'As checké à la river");

console.log('OK : tous les tests coach passent');

// Bilan de fin de partie
const sum = Coach.summarize([
  { concept: 'Cote du pot', verdict: 'mistake' }, { concept: 'Cote du pot', verdict: 'blunder' },
  { concept: 'Raise or fold', verdict: 'mistake' }, { concept: 'C-bet', verdict: 'good' }, { concept: 'C-bet', verdict: 'good' },
]);
assert.strictEqual(sum.weak[0].concept, 'Cote du pot');
assert.strictEqual(sum.errors, 3);
assert.strictEqual(sum.strong[0].concept, 'C-bet');
assert(sum.weak.every(w => w.fix), 'chaque faiblesse a une consigne');
console.log('OK : bilan');
