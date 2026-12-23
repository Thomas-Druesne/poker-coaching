'use strict';
// IA des 3 adversaires.
// Préflop : charts par position (mêmes ranges que le coach) — ouverture, isolation des limpers, 3-bet valeur/bluff,
// défense de grosse blinde, 4-bet, push/fold et resteal à tapis court. Face à un gros tapis : équité contre la range adverse.
// Postflop : équité Monte-Carlo, tirages (outs), texture du board, position, c-bet, value bet, semi-bluff,
// relance de valeur, piège occasionnel, bluffs en tête-à-tête, cotes du pot et implicites.
// Difficulté : Facile (joueurs de loisir : trop de calls, peu d'agressivité), Normal (réguliers avec leurs défauts),
// Difficile (jeu solide), Extrême (solide + s'adapte à tes tendances observées).
// wide : élargit les ouvertures d'un cran · aggr : fréquence des mises · bluff : fréquence de bluff · call : tolérance aux calls
// Styles de jeu (cachés au joueur) : wide -1/0/1 resserre ou élargit les ouvertures · aggr : fréquence des mises ·
// bluff : fréquence de bluff · call : tolérance aux calls (négatif = paie moins) · station : paie beaucoup ·
// limper : entre en suivant au lieu de relancer · maniac : sur-relance en bluff très souvent · trap : piège plus souvent
const STYLES = [
  { style: 'Serré-agressif', wide: 0, aggr: 1, bluff: 0.12, call: 0 },
  { style: 'Calling station', wide: 0, aggr: 0.45, bluff: 0.04, call: 0.07, station: true },
  { style: 'Loose-agressif', wide: 1, aggr: 1.25, bluff: 0.22, call: 0.02 },
  { style: 'Serré-passif (roc)', wide: -1, aggr: 0.55, bluff: 0.03, call: -0.03 },
  { style: 'Loose-passif', wide: 1, aggr: 0.5, bluff: 0.05, call: 0.05, limper: true },
  { style: 'Maniaque', wide: 1, aggr: 1.6, bluff: 0.35, call: 0.03, maniac: true },
  { style: 'Piégeur', wide: 0, aggr: 0.9, bluff: 0.1, call: 0.01, trap: 3.5 },
];
// Toi (Thomas), puis trois adversaires tirés au sort à chaque partie : portrait, prénom et style de jeu tous différents.
function makePersonas() {
  const styles = STYLES.slice().sort(() => Math.random() - 0.5);
  return [{ name: 'Thomas', hero: true, color: '#d4af37', style: '' }, ...People.draft(3).map((p, i) => ({ ...styles[i], ...p }))];
}

const AI = (() => {
  // iters : précision du calcul d'équité · noise : part de décisions approximatives · slack : tendance à trop payer
  // chart : joue les ranges préflop · semi : fréquence des semi-bluffs · trap : fréquence de slowplay · exploit : s'adapte à toi
  const LEVELS = {
    // tame : part des défauts du style de jeu gommée (0 = style brut, 1 = jeu équilibré) · stack : tapis de départ
    easy: { label: 'Facile', stack: 2000, iters: 150, noise: 0.18, slack: 0.14, bluff: 0.3, aggr: 0.5, chart: false, semi: 0.12, trap: 0.25, exploit: false, tame: 0 },
    normal: { label: 'Normal', stack: 4000, iters: 300, noise: 0.05, slack: 0.04, bluff: 0.8, aggr: 0.9, chart: true, semi: 0.45, trap: 0.15, exploit: false, tame: 0.1 },
    hard: { label: 'Difficile', stack: 6000, iters: 550, noise: 0.005, slack: 0, bluff: 1, aggr: 1.05, chart: true, semi: 0.6, trap: 0.12, exploit: true, tame: 0.45 },
    extreme: { label: 'Extrême', stack: 8000, iters: 1200, noise: 0, slack: 0, bluff: 1.1, aggr: 1.1, chart: true, semi: 0.65, trap: 0.12, exploit: true, tame: 1 },
  };
  let level = 'normal', rnd = Math.random;

  // Ce que l'IA observe de toi (utilisé en Extrême) : fréquence de jeu préflop, fold face aux mises
  const stats = { hands: 0, vpip: 0, facedBet: 0, foldBet: 0, lastHand: -1, vpipHand: -1 };
  function observe(c, a, handNo) {
    if (c.street === 'preflop') {
      if (stats.lastHand !== handNo) { stats.lastHand = handNo; stats.hands++; }
      if ((a.type === 'call' || a.type === 'raise') && stats.vpipHand !== handNo && !(c.pos === 'BB' && c.toCall === 0)) { stats.vpipHand = handNo; stats.vpip++; }
    } else if (c.toCall > 0) { stats.facedBet++; if (a.type === 'fold') stats.foldBet++; }
  }
  const heroFold = () => (stats.foldBet + 2) / (stats.facedBet + 4); // a priori 50 %
  const heroLoose = () => (stats.vpip + 1) / (stats.hands + 3);

  let RG = null; // ranges du coach + quelques ranges propres à l'IA (construites au premier appel)
  function ranges() {
    if (RG) return RG;
    const r = Coach.range;
    RG = {
      ...Coach.RANGES,
      CALL_WIDE: r('22+, A2s+, K8s+, Q9s+, J9s+, T8s+, 97s+, 86s+, 75s+, 64s+, 54s, A9o+, KTo+, QTo+, JTo'),
      VALUE_VS_LOOSE: r('99+, AJs+, KQs, AQo+'),
      BLUFF_4BET: r('A5s-A4s'),
    };
    return RG;
  }
  const WIDER = { UTG: 'BTN', BTN: 'HU', SB: 'BTN', HU: 'HU' };

  // Plus le niveau est haut, plus le style garde sa couleur mais perd ses défauts (calls trop larges, bluffs à tout va, limps)
  function tame(p, t) {
    if (!t) return p;
    const toward = (v, target) => v === undefined ? v : v + (target - v) * t;
    return { ...p, call: toward(p.call || 0, 0), aggr: toward(p.aggr ?? 1, 1), bluff: toward(p.bluff ?? 0.12, 0.12), trap: toward(p.trap, 1),
      wide: t >= 0.7 ? 0 : p.wide, station: t < 0.5 && p.station, limper: t < 0.5 && p.limper, maniac: t < 0.5 && p.maniac };
  }

  function decide(c, p0) {
    const L = LEVELS[p0.level || level], allInTo = c.myBet + c.stack; // p.level : niveau propre à un joueur (simulations)
    const p = tame(p0, L.tame);
    const to = x => ({ type: 'raise', to: Math.min(allInTo, Math.max(c.minRaiseTo, Math.round(x / 10) * 10)) });
    const shove = { type: 'raise', to: allInTo };
    // Une mise qui engage plus de ~55 % du tapis : autant faire tapis
    const raiseTo = x => (x - c.myBet >= 0.55 * c.stack ? shove : to(x));
    const check = { type: 'check' }, call = { type: 'call' }, fold = { type: 'fold' };
    const passive = c.toCall === 0 ? check : fold;
    const potOdds = c.toCall / (c.pot + c.toCall);
    const aggr = (p.aggr ?? 1) * L.aggr, bluffK = (p.bluff ?? 0.1) * L.bluff;

    // Décision approximative (joueurs moins forts) : on paie ou on checke au lieu de réfléchir
    if (L.noise && rnd() < L.noise) {
      if (c.toCall === 0) return rnd() < 0.7 ? check : to(c.street === 'preflop' ? c.bb * 3 : c.pot * 0.5);
      return c.toCall <= c.stack * 0.25 && rnd() < 0.7 ? call : fold;
    }

    if (c.street === 'preflop') {
      const bigBet = c.toCall > 0.35 * (c.stack + c.myBet);
      if (!bigBet) return L.chart ? preflopChart(c, p, L, raiseTo, shove, passive) : preflopLoose(c, raiseTo, passive);
      // Face à un tapis (ou presque) : équité contre une range de relanceur, comparée à la cote du pot
      const e = equity(c.hole, [], c.nOpp, L.iters, Math.max(1, c.aggr), rnd);
      return e >= potOdds + 0.02 - L.slack - (p.call || 0) ? call : fold;
    }
    return postflop(c, p, L, raiseTo, shove, passive, aggr, bluffK, potOdds);
  }

  // Facile : force de main approximative (formule de Chen), sans notion de position
  function preflopLoose(c, raiseTo, passive) {
    const ch = chen(c.hole[0], c.hole[1]);
    if (c.preRaises === 0) {
      if (ch >= 9) return raiseTo(c.bb * 3);
      if (c.toCall === 0) return { type: 'check' };
      return ch >= 4 ? { type: 'call' } : passive;
    }
    if (ch >= 12) return raiseTo(c.currentBet * 3);
    if (ch >= (c.preRaises >= 2 ? 9 : 5) && c.toCall <= c.stack * 0.2) return { type: 'call' };
    return passive;
  }

  function preflopChart(c, p, L, raiseTo, shove, passive) {
    const R = ranges(), lab = handLabel(c.hole), eff = c.effBB, bb = c.bb;
    const key = c.nPlayers === 2 && c.pos === 'BTN' ? 'HU' : c.pos === 'BB' ? 'BB' : c.pos;
    const ip = c.ip;

    if (c.preRaises === 0) {
      if (c.pos === 'BB') { // personne n'a relancé : isoler les limpers avec les bonnes mains
        if (R.THREEBET_VALUE.has(lab) || (R.ISO.has(lab) && rnd() < 0.6 * (p.aggr ?? 1))) return raiseTo(bb * (4 + c.limpers));
        return { type: 'check' };
      }
      if (eff <= 12) return (eff <= 6 ? R.JAM_6 : eff <= 9 ? R.JAM_9 : R.JAM_12).has(lab) ? shove : passive;
      if (c.limpers > 0) {
        if (R.ISO.has(lab) && !p.station) return raiseTo(bb * (3.5 + c.limpers));
        if (R.ISO.has(lab) || R.OVERLIMP.has(lab) || (p.station && R.CALL_WIDE.has(lab))) return { type: 'call' };
        return passive;
      }
      const rk = p.wide > 0 ? WIDER[key] : key;
      const opens = R.RFI[rk].has(lab) && (p.wide >= 0 || R.ISO.has(lab)); // le roc n'ouvre que les mains solides
      if (opens && p.limper && !R.THREEBET_VALUE.has(lab)) return { type: 'call' }; // le loose-passif entre en suivant
      if (opens) return raiseTo(bb * (c.pos === 'SB' ? 3 : 2.5));
      if (p.station && c.pos === 'SB' && R.CALL_WIDE.has(lab)) return { type: 'call' }; // complète la petite blinde
      return passive;
    }

    if (c.preRaises === 1) {
      // Petit tapis : on ne paie pas une relance, on fait tapis (resteal) ou on se couche
      if (eff <= 15 && !(c.pos === 'BB' && c.toCall <= bb)) {
        const late = c.aggrPos === 'BTN' || c.aggrPos === 'SB';
        return (late ? R.RESTEAL_LATE : R.RESTEAL).has(lab) ? shove : passive;
      }
      const looseOpener = L.exploit && c.openerHero && heroLoose() > 0.45;
      const value = p.station ? R.VS_4BET.has(lab) || lab === 'QQ' : R.THREEBET_VALUE.has(lab) || (looseOpener && R.VALUE_VS_LOOSE.has(lab));
      const size = c.currentBet * (ip ? 3 : 3.8) + c.callers * c.currentBet;
      if (value) return raiseTo(size);
      if (R.THREEBET_BLUFF.has(lab) && !c.callers && rnd() < 0.45 * (p.maniac ? 2.2 : p.wide > 0 ? 1.5 : 1) * L.bluff) return raiseTo(size);
      const raiseBB = c.currentBet / bb;
      const defend = c.pos === 'BB' ? (raiseBB <= 3 ? R.BB_DEFEND : R.BB_DEFEND_BIG) : R.CALL_OPEN;
      if ((defend.has(lab) && (p.wide >= 0 || R.ISO.has(lab))) || R.THREEBET_VALUE.has(lab) || (p.station && R.CALL_WIDE.has(lab) && c.toCall <= c.stack * 0.1)) return { type: 'call' };
      return passive;
    }

    if (c.preRaises === 2) {
      if (R.FOURBET.has(lab)) return raiseTo(c.currentBet * 2.3);
      if (R.CALL_3BET.has(lab)) return c.toCall <= c.stack * 0.3 ? { type: 'call' } : (['JJ', 'AQs'].includes(lab) ? shove : passive);
      if (R.BLUFF_4BET.has(lab) && c.iRaised && rnd() < 0.2 * L.bluff * (p.maniac ? 2.5 : p.wide > 0 ? 1.5 : 1)) return raiseTo(c.currentBet * 2.3);
      return passive;
    }
    if (R.VS_4BET.has(lab)) return shove;
    if (['QQ', 'AKo'].includes(lab)) return c.toCall <= c.stack * 0.4 ? { type: 'call' } : shove;
    return passive;
  }

  // Main faite qui utilise nos cartes : double paire (dont au moins une paire à nous), brelan ou mieux
  function madeStrong(c) {
    const cat = handCat(eval7([...c.hole, ...c.board])), bcat = handCat(eval7(c.board));
    if (cat <= bcat || cat < 2) return false;
    if (cat === 2 && bcat >= 1) { // double paire dont une paire vient du board : il faut que notre paire soit la plus haute du board
      const top = Math.max(...c.board.map(x => x >> 2));
      return c.hole.some(h => (h >> 2) >= top && c.board.some(b => (b >> 2) === (h >> 2))) || (c.hole[0] >> 2) === (c.hole[1] >> 2) && (c.hole[0] >> 2) > top;
    }
    return true;
  }

  function postflop(c, p, L, raiseTo, shove, passive, aggr, bluffK, potOdds) {
    const e = equity(c.hole, c.board, c.nOpp, L.iters, L.chart ? c.aggr : 0, rnd);
    const tex = Coach.texture(c.board), draw = Coach.drawInfo(c.hole, c.board);
    const river = c.street === 'river', hu = c.nOpp === 1, bigDraw = draw.outs >= 8 && !river;
    const valueF = L === LEVELS.easy ? 0.35 : tex.wet ? 0.7 : 0.5;
    const bet = f => raiseTo(c.myBet + c.pot * f);
    // Extrême : bluffe plus si tu te couches souvent, moins si tu paies tout ; value plus fine contre un payeur
    let ex = 1, thin = 0;
    if (L.exploit && c.heroIn) { const f = heroFold(); ex = Math.min(1.8, Math.max(0.5, f / 0.45)); thin = f < 0.3 ? 0.05 : 0; }

    if (c.toCall === 0) {
      const valueTh = (hu ? 0.62 : 0.68) - thin;
      if (e >= valueTh) {
        if (e > 0.85 && !tex.wet && !river && rnd() < L.trap * (p.trap || 1)) return { type: 'check' }; // piège : on laisse miser
        if (river && e > 0.88 && L.exploit && rnd() < 0.25) return bet(1.2); // overbet de valeur
        return rnd() < Math.min(1, 0.75 * aggr + 0.2) ? bet(valueF) : { type: 'check' };
      }
      if (bigDraw && rnd() < L.semi * aggr) return bet(valueF);
      if (c.preAggr && c.street === 'flop') { // c-bet
        let f = (hu ? (tex.wet ? 0.5 : 0.75) : 0.3) * aggr;
        if (e >= 0.4) f += 0.15;
        if (rnd() < f) return bet(tex.wet ? 0.6 : 0.33);
      }
      if (c.preAggr && c.street === 'turn' && hu && (e >= 0.5 || draw.outs >= 8 || rnd() < 0.25 * bluffK * 4 * ex)) return bet(0.6);
      if (e >= 0.5 && c.ip && hu && rnd() < 0.4 * aggr) return bet(0.4); // value fine en position
      if (hu && c.ip && !river && rnd() < 0.3 * bluffK * 3 * ex) return bet(0.5); // on attaque un check
      if (river && hu && e < 0.25 && rnd() < (0.15 + bluffK) * ex) return bet(valueF); // bluff river (même taille que la valeur)
      return { type: 'check' };
    }

    const implied = bigDraw && c.stack > c.toCall * 3 ? 0.06 : 0;
    // L'équité Monte-Carlo surestime une simple paire face à quelqu'un qui mise fort : on la corrige.
    // Mise ≥ 3/4 du pot : -5 pts ; on nous relance (on avait déjà misé dans ce tour) : -8 pts de plus.
    const eAdj = e - (c.toCall >= 0.75 * c.pot ? 0.05 : 0) - (c.myBet > 0 ? 0.08 : 0);
    // On ne relance pour la valeur qu'avec une vraie main faite : double paire (pas celle du board) ou mieux
    const raiseTh = (river ? 0.82 : 0.72) + (hu ? 0 : 0.05) - thin + (c.myBet > 0 ? 0.08 : 0);
    if (madeStrong(c) && eAdj >= raiseTh && rnd() < 0.7 * aggr) return raiseTo(c.currentBet * 2.8 + c.pot * 0.2);
    // Semi-bluff : gros tirage au flop, seulement face à une première mise (jamais en relance de relance)
    if (draw.outs >= 9 && c.street === 'flop' && hu && c.myBet === 0 && rnd() < L.semi * 0.5 * aggr) return raiseTo(c.currentBet * 2.8 + c.pot * 0.2);
    // À la river en Difficile/Extrême on paie un peu plus léger (défense minimale face aux bluffs)
    const mdf = river && L.chart ? 0.02 : 0;
    const need = potOdds - L.slack - (p.call || 0) - implied - mdf;
    if (eAdj >= need) return { type: 'call' };
    return passive;
  }

  return {
    decide, observe, LEVELS, stats,
    get level() { return level; },
    setLevel(l) { if (LEVELS[l]) level = l; },
    setRng(f) { rnd = f; }, // pour les tests
  };
})();

if (typeof module !== 'undefined') module.exports = { AI, makePersonas, STYLES };
