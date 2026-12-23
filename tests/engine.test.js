// Lancer : node tests/engine.test.js
const assert = require('assert');
const { eval7, handCat, handDesc, chen, handLabel, equity } = require('../js/engine.js');

// "As" -> carte : rang * 4 + couleur (s,h,d,c)
const C = s => s.split(' ').map(t => '23456789TJQKA'.indexOf(t[0]) * 4 + 'shdc'.indexOf(t[1]));

assert.strictEqual(handCat(eval7(C('Ah Kh Qh Jh Th 2c 3d'))), 8, 'quinte flush royale');
assert.strictEqual(handCat(eval7(C('Ah 2h 3h 4h 5h 9c 9d'))), 8, 'quinte flush roue');
assert.strictEqual(handCat(eval7(C('9s 9h 9d 9c 2h 3d 4s'))), 7, 'carré');
assert.strictEqual(handCat(eval7(C('9s 9h 9d 2c 2h 3d 4s'))), 6, 'full');
assert.strictEqual(handCat(eval7(C('9s 9h 9d 2c 2h 2d 4s'))), 6, 'double brelan = full');
assert.strictEqual(handCat(eval7(C('Ah 9h 7h 4h 2h Kc Kd'))), 5, 'couleur');
assert.strictEqual(handCat(eval7(C('As 2h 3d 4c 5h Kc Qd'))), 4, 'quinte roue');
assert.strictEqual(handCat(eval7(C('7s 7h 7d Kc 2h 4d 9s'))), 3, 'brelan');
assert.strictEqual(handCat(eval7(C('7s 7h Kd Kc 2h 2d 9s'))), 2, 'double paire');
assert.strictEqual(handCat(eval7(C('7s 7h Kd Qc 2h 4d 9s'))), 1, 'paire');
assert.strictEqual(handCat(eval7(C('As 7h Kd Qc 2h 4d 9s'))), 0, 'hauteur');

// Comparaisons / kickers
assert(eval7(C('As Ah Kd 7c 2h 4d 9s')) > eval7(C('As Ah Qd 7c 2h 4d 9s')), 'kicker');
assert(eval7(C('6s 7h 8d 9c Th 2d 3s')) > eval7(C('As 2h 3d 4c 5h Kc 9d')), 'quinte 10 > roue');
assert.strictEqual(eval7(C('As Ah Kd Kc 2h 2d 9s')), eval7(C('Ad Ac Kh Ks 3h 3d 9c')), 'double paire: 3e paire ignorée, kicker 9');
assert.strictEqual(handDesc(eval7(C('9s 9h 9d 2c 2h 3d 4s'))), 'Full aux 9 par les 2');

// Chen
assert.strictEqual(chen(...C('As Ah')), 20);
assert.strictEqual(chen(...C('As Ks')), 12);
assert.strictEqual(chen(...C('2s 2h')), 5);
assert(chen(...C('7s 2h')) < 1);
assert.strictEqual(handLabel(C('Ks As')), 'AKs');
assert.strictEqual(handLabel(C('Ts 9h')), 'T9o');

// Équité : AA vs 1 main aléatoire ≈ 85 %
const e = equity(C('As Ah'), [], 1, 4000);
assert(e > 0.8 && e < 0.9, 'AA equity ' + e);
// Main faite imbattable
assert.strictEqual(equity(C('Ah Kh'), C('Qh Jh Th'), 2, 200), 1);

console.log('OK : tous les tests moteur passent');
