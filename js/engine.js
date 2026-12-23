'use strict';
// Cartes : entier 0..51 -> rang = c>>2 (0=2 ... 12=As), couleur = c&3 (0=♠ 1=♥ 2=♦ 3=♣)
const RANKS = '23456789TJQKA';
const SUIT_SYM = ['♠', '♥', '♦', '♣'];
const HAND_NAMES = ['Hauteur', 'Paire', 'Double paire', 'Brelan', 'Quinte', 'Couleur', 'Full', 'Carré', 'Quinte flush'];
const RANK_ONE = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'Valet', 'Dame', 'Roi', 'As'];
const RANK_MANY = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'Valets', 'Dames', 'Rois', 'As'];
const P5 = 16 ** 5;

function newDeck() {
  const d = [];
  for (let i = 0; i < 52; i++) d.push(i);
  for (let i = 51; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [d[i], d[j]] = [d[j], d[i]]; }
  return d;
}

// Rang le plus haut d'une quinte dans le masque de rangs, -1 sinon (gère la roue A-2-3-4-5)
function straightHigh(m) {
  const m2 = (m << 1) | ((m >> 12) & 1);
  for (let t = 13; t >= 4; t--) if (((m2 >> (t - 4)) & 31) === 31) return t - 1;
  return -1;
}

function pack(cat, ks) {
  let v = cat;
  for (let i = 0; i < 5; i++) v = v * 16 + ((ks[i] ?? -1) + 1);
  return v;
}

function topRanks(cnt, excl, n) {
  const out = [];
  for (let r = 12; r >= 0 && out.length < n; r--) if (cnt[r] && !excl.includes(r)) out.push(r);
  return out;
}

// Évalue la meilleure main parmi 2..7 cartes. Score plus grand = meilleure main.
function eval7(cards) {
  const cnt = new Array(13).fill(0), sc = [0, 0, 0, 0], sm = [0, 0, 0, 0];
  let mask = 0;
  for (const c of cards) { const r = c >> 2, s = c & 3; cnt[r]++; sc[s]++; sm[s] |= 1 << r; mask |= 1 << r; }
  // Avec 7 cartes, une couleur exclut full et carré : on peut retourner directement.
  for (let s = 0; s < 4; s++) if (sc[s] >= 5) {
    const h = straightHigh(sm[s]);
    if (h >= 0) return pack(8, [h]);
    const ks = [];
    for (let r = 12; r >= 0 && ks.length < 5; r--) if (sm[s] & (1 << r)) ks.push(r);
    return pack(5, ks);
  }
  const quads = [], trips = [], pairs = [];
  for (let r = 12; r >= 0; r--) {
    if (cnt[r] === 4) quads.push(r); else if (cnt[r] === 3) trips.push(r); else if (cnt[r] === 2) pairs.push(r);
  }
  if (quads.length) return pack(7, [quads[0], ...topRanks(cnt, [quads[0]], 1)]);
  if (trips.length && (trips.length > 1 || pairs.length)) return pack(6, [trips[0], Math.max(trips[1] ?? -1, pairs[0] ?? -1)]);
  const sh = straightHigh(mask);
  if (sh >= 0) return pack(4, [sh]);
  if (trips.length) return pack(3, [trips[0], ...topRanks(cnt, [trips[0]], 2)]);
  if (pairs.length >= 2) return pack(2, [pairs[0], pairs[1], ...topRanks(cnt, [pairs[0], pairs[1]], 1)]);
  if (pairs.length) return pack(1, [pairs[0], ...topRanks(cnt, [pairs[0]], 3)]);
  return pack(0, topRanks(cnt, [], 5));
}

const handCat = score => Math.floor(score / P5);
const kicker = (score, i) => (Math.floor(score / 16 ** (4 - i)) % 16) - 1;

function handDesc(score) {
  const cat = handCat(score), k0 = kicker(score, 0), k1 = kicker(score, 1);
  switch (cat) {
    case 0: return 'Hauteur ' + RANK_ONE[k0];
    case 1: return 'Paire de ' + RANK_MANY[k0];
    case 2: return 'Double paire ' + RANK_MANY[k0] + ' et ' + RANK_MANY[k1];
    case 3: return 'Brelan de ' + RANK_MANY[k0];
    case 4: return 'Quinte au ' + RANK_ONE[k0];
    case 5: return 'Couleur hauteur ' + RANK_ONE[k0];
    case 6: return 'Full aux ' + RANK_MANY[k0] + ' par les ' + RANK_MANY[k1];
    case 7: return 'Carré de ' + RANK_MANY[k0];
    default: return k0 === 12 ? 'Quinte flush royale' : 'Quinte flush au ' + RANK_ONE[k0];
  }
}

// Formule de Chen : force d'une main de départ (≈ -1 .. 20)
function chen(a, b) {
  let r1 = a >> 2, r2 = b >> 2;
  if (r1 < r2) [r1, r2] = [r2, r1];
  const base = [1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 6, 7, 8, 10];
  let s = base[r1];
  if (r1 === r2) return Math.max(5, s * 2);
  if ((a & 3) === (b & 3)) s += 2;
  const gap = r1 - r2 - 1;
  s -= [0, 1, 2, 4][Math.min(gap, 3)] + (gap >= 4 ? 1 : 0);
  if (gap <= 1 && r1 < 10) s += 1;
  return Math.ceil(s);
}

function handLabel(hole) {
  let [a, b] = hole;
  if ((a >> 2) < (b >> 2)) [a, b] = [b, a];
  const r1 = RANKS[a >> 2], r2 = RANKS[b >> 2];
  if (r1 === r2) return r1 + r2;
  return r1 + r2 + ((a & 3) === (b & 3) ? 's' : 'o');
}

// Un adversaire agressif (qui a misé/relancé) n'a pas une main aléatoire :
// on filtre ses mains tirées pour garder surtout du jeu (paire+, tirage couleur, bonne main préflop).
function plausibleForAggressor(a, b, board, rng) {
  if (board.length === 0) return chen(a, b) >= 6 || rng() < 0.25;
  if (handCat(eval7([a, b, ...board])) > handCat(eval7(board))) return true;
  const sc = [0, 0, 0, 0];
  for (const c of [a, b, ...board]) sc[c & 3]++;
  if (sc[a & 3] >= 4 || sc[b & 3] >= 4) return true;
  return rng() < 0.3;
}

// Équité Monte-Carlo de `hole` contre nOpp adversaires (les `aggr` premiers ont une range filtrée).
// shortcut: ranges adverses approximées (aléatoire + filtre), passer à de vraies ranges par position si besoin de précision GTO.
function equity(hole, board, nOpp, iters, aggr = 0, rng = Math.random) {
  if (nOpp <= 0) return 1;
  const known = new Set([...hole, ...board]);
  const d = [];
  for (let i = 0; i < 52; i++) if (!known.has(i)) d.push(i);
  const need = 5 - board.length;
  let win = 0;
  for (let it = 0; it < iters; it++) {
    let n = d.length;
    const draw = () => { const i = (rng() * n) | 0; const c = d[i]; d[i] = d[n - 1]; d[n - 1] = c; n--; return c; };
    const opps = [];
    for (let o = 0; o < nOpp; o++) {
      let a, b;
      for (let tries = 0; ; tries++) {
        a = draw(); b = draw();
        if (o >= aggr || tries >= 6 || plausibleForAggressor(a, b, board, rng)) break;
        n += 2; // remet les 2 cartes dans le paquet
      }
      opps.push(a, b);
    }
    const full = board.slice();
    for (let k = 0; k < need; k++) full.push(draw());
    const me = eval7([...hole, ...full]);
    let ties = 0, lose = false;
    for (let o = 0; o < nOpp; o++) {
      const s = eval7([opps[2 * o], opps[2 * o + 1], ...full]);
      if (s > me) { lose = true; break; }
      if (s === me) ties++;
    }
    if (!lose) win += 1 / (ties + 1);
  }
  return win / iters;
}

const fmt = n => Math.round(n).toLocaleString('fr-FR');

// Noms de cartes en toutes lettres avec le picto de l'enseigne : « Roi de cœur ♥ »
const SUIT_NAME = ['pique', 'cœur', 'carreau', 'trèfle'];
const cardName = c => `${RANK_ONE[c >> 2]} de ${SUIT_NAME[c & 3]}`;
const cardNameHTML = c => `<span class="cn${(c & 3) % 3 ? ' red' : ''}">${cardName(c)} <b>${SUIT_SYM[c & 3]}</b></span>`;
const cardsHTML = cs => cs.map(cardNameHTML).join(', ');
// Main de départ lisible : « ta paire de 9 (9 de pique ♠, 9 de cœur ♥) » ou « As de pique ♠ et Roi de pique ♠ (assorties) »
function holeHTML(hole) {
  let [a, b] = hole;
  if ((a >> 2) < (b >> 2)) [a, b] = [b, a];
  if ((a >> 2) === (b >> 2)) return `ta paire de ${RANK_MANY[a >> 2]} (${cardNameHTML(a)}, ${cardNameHTML(b)})`;
  return `${cardNameHTML(a)} et ${cardNameHTML(b)}${(a & 3) === (b & 3) ? ' (assorties)' : ''}`;
}

if (typeof module !== 'undefined') module.exports = { eval7, handCat, handDesc, chen, handLabel, equity, straightHigh, newDeck, cardName, holeHTML, cardsHTML };
