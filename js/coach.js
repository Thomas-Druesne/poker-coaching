'use strict';
// Coach : analyse chaque décision du joueur après la main et dit ce qu'il aurait fallu faire.
// Principes repris des méthodes de coaching courantes (charts d'ouverture par position, « raise or fold »,
// 3-bet value/bluff, défense de grosse blinde, push/fold à tapis court, cotes du pot et implicites,
// limpers (isolation / overlimp), resteal à tapis court, outs (règle du 2 et du 4), texture du board, position,
// c-bet, check-raise, taille des mises de valeur, value à la river, MDF à la river).
// shortcut: ranges simplifiées 6-max/100 BB adaptées à 4 joueurs, pas un solveur GTO ; à remplacer par des charts exportés si besoin.
const Coach = (() => {
  const pct = x => Math.round(x * 100) + ' %';
  const STREET_FR = { preflop: 'Préflop', flop: 'Flop', turn: 'Turn', river: 'River' };
  const POS_FR = { BTN: 'au bouton', SB: 'en petite blinde', BB: 'en grosse blinde', UTG: 'en premier de parole (UTG)' };
  const r10 = x => Math.max(10, Math.round(x / 10) * 10);

  /* ---------- Notation de ranges : "22+, A2s+, KTo+, A5s-A2s, 99-66, T9s" ---------- */
  const RK = '23456789TJQKA', ri = c => RK.indexOf(c);
  function expand(tok) {
    const out = []; let m;
    if ((m = tok.match(/^([2-9TJQKA])\1\+$/))) for (let r = ri(m[1]); r < 13; r++) out.push(RK[r] + RK[r]);
    else if ((m = tok.match(/^([2-9TJQKA])\1-([2-9TJQKA])\2$/))) {
      const [a, b] = [ri(m[1]), ri(m[2])].sort((x, y) => x - y);
      for (let r = a; r <= b; r++) out.push(RK[r] + RK[r]);
    } else if ((m = tok.match(/^([2-9TJQKA])([2-9TJQKA])([so])\+$/))) {
      for (let r = ri(m[2]); r < ri(m[1]); r++) out.push(m[1] + RK[r] + m[3]);
    } else if ((m = tok.match(/^([2-9TJQKA])([2-9TJQKA])([so])-\1([2-9TJQKA])\3$/))) {
      const [a, b] = [ri(m[2]), ri(m[4])].sort((x, y) => x - y);
      for (let r = a; r <= b; r++) out.push(m[1] + RK[r] + m[3]);
    } else if ((m = tok.match(/^([2-9TJQKA])([2-9TJQKA])([so]?)$/))) {
      if (m[1] === m[2]) out.push(tok); else if (m[3]) out.push(tok); else out.push(tok + 's', tok + 'o');
    } else throw new Error('range invalide : ' + tok);
    return out;
  }
  const range = s => new Set(s.split(',').map(t => t.trim()).filter(Boolean).flatMap(expand));

  // Ouvertures (RFI). À 4 joueurs, UTG joue comme le cut-off d'une table à 6.
  const RFI = {
    UTG: range('22+, A2s+, K6s+, Q8s+, J8s+, T8s+, 97s+, 87s, 76s, 65s, 54s, A8o+, KTo+, QTo+, JTo'),
    BTN: range('22+, A2s+, K2s+, Q4s+, J6s+, T6s+, 96s+, 85s+, 74s+, 64s+, 53s+, 43s, A2o+, K8o+, Q9o+, J9o+, T8o+, 98o, 87o'),
    SB: range('22+, A2s+, K3s+, Q5s+, J7s+, T7s+, 97s+, 86s+, 75s+, 64s+, 54s, A4o+, K9o+, Q9o+, J9o+, T9o'),
    HU: range('22+, A2s+, K2s+, Q2s+, J4s+, T5s+, 95s+, 84s+, 74s+, 63s+, 53s+, 43s, A2o+, K4o+, Q7o+, J8o+, T8o+, 98o, 87o, 76o'),
  };
  const RFI_PCT = { UTG: '~27 %', BTN: '~45 %', SB: '~40 %', HU: '~70 %' };
  const THREEBET_VALUE = range('TT+, AQs+, AKo');
  const THREEBET_BLUFF = range('A5s-A2s, K9s, 76s, 65s');
  const CALL_OPEN = range('22-99, A9s-AJs, KTs+, QTs+, JTs, T9s, 98s, 87s, AJo, KQo');
  const BB_DEFEND = range('22+, A2s+, K2s+, Q6s+, J7s+, T7s+, 96s+, 85s+, 74s+, 64s+, 53s+, 43s, A2o+, K8o+, Q9o+, J9o+, T8o+, 98o, 87o');
  const BB_DEFEND_BIG = range('22+, A2s+, K9s+, QTs+, JTs, T9s, 98s, ATo+, KJo+');
  const FOURBET = range('QQ+, AKs, AKo');
  const CALL_3BET = range('TT-JJ, AQs, AJs, KQs, AQo');
  const VS_4BET = range('KK+, AKs');
  const JAM_12 = range('22+, A2s+, A7o+, A5o, K8s+, KTo+, QTs+, QJo, JTs, T9s');
  const JAM_9 = range('22+, A2s+, A2o+, K5s+, K9o+, Q8s+, QTo+, J8s+, JTo, T8s+, 98s, 87s');
  const ISO = range('77+, ATs+, KJs+, QJs, AJo+, KQo');
  const OVERLIMP = range('22-66, A2s-A9s, KTs, QTs, J9s+, T9s, 98s, 87s, 76s, 65s');
  const RESTEAL = range('77+, A9s+, ATo+, KQs');
  const RESTEAL_LATE = range('55+, A7s+, A9o+, KTs+, QJs, KQo');
  const JAM_6 = range('22+, A2s+, A2o+, K2s+, K5o+, Q5s+, Q9o+, J7s+, J9o+, T7s+, T9o, 97s+, 86s+, 76s, 65s');

  /* ---------- Lecture du board ---------- */
  function texture(board) {
    if (board.length < 3) return { wet: false, label: '' };
    const suits = [0, 0, 0, 0]; board.forEach(c => suits[c & 3]++);
    const maxSuit = Math.max(...suits);
    const ranks = [...new Set(board.map(c => c >> 2))].sort((a, b) => a - b);
    let connected = false;
    for (let i = 0; i + 2 < ranks.length; i++) if (ranks[i + 2] - ranks[i] <= 4) connected = true;
    const paired = ranks.length < board.length;
    const wet = maxSuit >= (board.length === 3 ? 2 : 3) || connected;
    const parts = [];
    if (maxSuit >= 3) parts.push('couleur possible'); else if (maxSuit === 2 && board.length === 3) parts.push('tirage couleur possible');
    if (connected) parts.push('cartes connectées');
    if (paired) parts.push('board pairé');
    return { wet, label: (wet ? 'humide' : 'sec') + (parts.length ? ' (' + parts.join(', ') + ')' : '') };
  }

  // Outs : cartes qui donnent quinte ou mieux quand on ne l'a pas encore (tirages couleur / quinte).
  function drawInfo(hole, board) {
    if (board.length < 3 || board.length > 4) return { outs: 0, label: '' };
    const now = handCat(eval7([...hole, ...board]));
    if (now >= 2) return { outs: 0, label: '' }; // déjà double paire ou mieux : on ne parle plus de tirage
    const seen = new Set([...hole, ...board]);
    let outs = 0, flush = false, straight = false;
    for (let c = 0; c < 52; c++) {
      if (seen.has(c)) continue;
      const cat = handCat(eval7([...hole, ...board, c]));
      if (cat === 4 || cat === 5 || cat === 8) { outs++; if (cat === 4) straight = true; else flush = true; }
    }
    const label = flush && straight ? 'tirage couleur + quinte' : flush ? 'tirage couleur' : outs >= 8 ? 'tirage quinte par les deux bouts' : outs > 0 ? 'tirage quinte ventral' : '';
    return { outs, label };
  }

  function madeHand(hole, board) {
    if (!board.length) return '';
    const s = eval7([...hole, ...board]), cat = handCat(s);
    const top = Math.max(...board.map(c => c >> 2));
    const [h1, h2] = hole.map(c => c >> 2);
    if (cat >= 2) return handDesc(s).toLowerCase();
    if (cat === 1) {
      if (h1 === h2 && h1 > top) return 'overpair';
      if (h1 === top || h2 === top) return 'top paire';
      if (h1 === h2 || board.some(c => (c >> 2) === h1 || (c >> 2) === h2)) return 'paire moyenne ou faible';
      return 'paire du board seulement';
    }
    return 'hauteur';
  }

  const R = (verdict, concept, why, should) => ({ verdict, concept, why, should });

  function describe(a, c) {
    const allin = (a.type === 'raise' && a.to >= c.myBet + c.stack) || (a.type === 'call' && c.toCall >= c.stack);
    switch (a.type) {
      case 'fold': return "Tu t'es couché" + (c.toCall > 0 ? ` face à ${fmt(c.toCall)} à suivre` : '');
      case 'check': return 'Tu as checké';
      case 'call': return allin ? `Tu as payé ton tapis (${fmt(Math.min(c.toCall, c.stack))})` : `Tu as suivi ${fmt(c.toCall)}`;
      default: return allin ? `Tu as fait tapis (${fmt(a.to)})` : (c.currentBet === 0 ? `Tu as misé ${fmt(a.to)}` : `Tu as relancé à ${fmt(a.to)}`);
    }
  }

  /* ---------- Préflop ---------- */
  function preflop(c, a, label) {
    const H = holeHTML(c.hole), HC = H[0].toUpperCase() + H.slice(1); // HC : en début de phrase
    const bb = c.bb, pos = POS_FR[c.pos] || c.pos, eff = c.effBB;
    const allin = a.type === 'raise' && a.to >= c.myBet + c.stack;
    const key = c.nPlayers === 2 && c.pos === 'BTN' ? 'HU' : c.pos;

    // Tapis court : push or fold
    if (c.preRaises === 0 && eff <= 12 && c.pos !== 'BB') {
      const jam = (eff <= 6 ? JAM_6 : eff <= 9 ? JAM_9 : JAM_12).has(label);
      const ref = `Ton tapis ne vaut plus que ${Math.round(eff)} grosses blindes : à ce stade on part à tapis ou on se couche, relancer petit puis abandonner gaspille tes jetons.`;
      if (allin) return jam ? R('good', 'Push/fold', `${ref} ${H} fait partie de la range de tapis.`, 'Tapis.')
        : R('mistake', 'Push/fold', `${ref} Mais ${H} est trop faible pour partir à tapis ici.`, 'Se coucher.');
      if (a.type === 'fold') return jam ? R('mistake', 'Push/fold', `${ref} ${H} est assez forte pour partir à tapis.`, 'Tapis.')
        : R('good', 'Push/fold', `${ref} ${H} n'est pas dans la range de tapis. Bon fold.`, 'Se coucher.');
      return R(jam ? 'ok' : 'mistake', 'Push/fold', ref, jam ? 'Tapis directement.' : 'Se coucher.');
    }

    if (c.preRaises === 0) {
      if (c.pos === 'BB' && c.toCall === 0) {
        if (a.type === 'raise') return (THREEBET_VALUE.has(label) || RFI.UTG.has(label))
          ? R('good', 'Isolation', `${HC} est assez forte pour relancer les limpers et prendre l'initiative.`, 'Relancer.')
          : R('ok', 'Isolation', `Relancer ${H} contre des limpers fait grossir un pot que tu joueras hors position avec une main moyenne.`, 'Checker et voir le flop gratuitement.');
        return THREEBET_VALUE.has(label)
          ? R('ok', 'Isolation', `Avec ${H}, tu laisses passer de la valeur : les limpers ont des ranges faibles.`, 'Relancer.')
          : R('good', 'Option de la grosse blinde', 'Check gratuit en grosse blinde : correct.', 'Checker.');
      }
      if (c.limpers > 0) {
        const lp = c.limpers > 1 ? `${c.limpers} joueurs ont` : 'un joueur a';
        const iso = ISO.has(label), over = OVERLIMP.has(label);
        if (a.type === 'raise') return iso
          ? R('good', 'Isolation', `${lp} juste suivi la grosse blinde : relancer ${H} isole un adversaire faible et te donne l'initiative.`, 'Relancer.')
          : R(over ? 'ok' : 'mistake', 'Isolation', `Relancer ${H} derrière des limpers gonfle un pot que tu joueras souvent à plusieurs avec une main moyenne.`, over ? 'Suivre derrière (overlimp).' : 'Se coucher.');
        if (a.type === 'call') return iso
          ? R('mistake', 'Isolation', `${HC} est trop forte pour juste suivre derrière : relance pour jouer contre un seul joueur faible, avec l'initiative.`, 'Relancer.')
          : over ? R('good', 'Overlimp', `${lp} suivi : avec ${H}, payer peu pour voir le flop à plusieurs est rentable (gros coup possible si tu touches).`, `Suivre ${fmt(c.toCall)}`)
            : R('mistake', 'Overlimp', `${HC} est trop faible même pour suivre derrière : tu toucheras surtout des mains dominées.`, 'Se coucher.');
        return iso ? R('mistake', 'Isolation', `${HC} est assez forte pour relancer les limpers.`, 'Relancer.')
          : over ? R('ok', 'Overlimp', `Avec ${H}, suivre derrière pour ${fmt(c.toCall)} était possible à bon prix.`, `Suivre ${fmt(c.toCall)}`)
            : R('good', 'Overlimp', `${HC} est trop faible, même derrière des limpers. Bon fold.`, 'Se coucher.');
      }
      const inRange = RFI[key].has(label);
      const openSize = 'Relancer.';
      const chart = `La range d'ouverture ${pos} représente ${RFI_PCT[key]} des mains`;
      if (a.type === 'fold') return inRange
        ? R(THREEBET_VALUE.has(label) ? 'blunder' : 'mistake', "Range d'ouverture", `${chart}, et ${H} en fait partie : personne n'a relancé avant toi, c'est une ouverture rentable.`, openSize)
        : R('good', "Range d'ouverture", `${chart} ; ${H} n'en fait pas partie. Bon fold.`, 'Se coucher.');
      if (a.type === 'call' && inRange && c.pos === 'SB') return R('ok', 'Raise or fold', `En petite blinde, compléter avec ${H} se joue, mais relancer gagne plus souvent le pot tout de suite et évite de jouer hors position sans initiative.`, openSize);
      if (a.type === 'call' || a.type === 'check') return inRange
        ? R('mistake', 'Raise or fold', `Les coachs enseignent « raise or fold » : ne jamais limper en premier. Avec ${H}, relance pour prendre l'initiative et pouvoir gagner le pot tout de suite.`, openSize)
        : R(c.pos === 'SB' ? 'ok' : 'mistake', 'Raise or fold', `${HC} n'est pas dans la range d'ouverture ${pos}. Limper te fait jouer un pot hors initiative avec une main faible.`, 'Se coucher.');
      if (!inRange) return R('mistake', "Range d'ouverture", `${chart} ; ${H} est trop faible pour ouvrir ici.`, 'Se coucher.');
      return R('good', "Range d'ouverture", `${HC} est dans ta range d'ouverture ${pos} : bonne relance.`, openSize);
    }

    const potOdds = c.toCall / (c.pot + c.toCall);
    if (c.preRaises === 1 && eff <= 15 && !(c.pos === 'BB' && c.toCall <= bb)) {
      const late = c.aggrPos === 'BTN' || c.aggrPos === 'SB';
      const jam = (late ? RESTEAL_LATE : RESTEAL).has(label);
      const ref = `Avec ${Math.round(eff)} grosses blindes de tapis, payer une relance puis jouer le flop te laisse à moitié engagé : on fait tapis (resteal) ou on se couche${late ? ", et contre une ouverture tardive (souvent large) on peut faire tapis plus large" : ''}.`;
      if (allin) return jam ? R('good', 'Resteal', `${ref} ${HC} est assez forte : bon tapis.`, 'Tapis.') : R('mistake', 'Resteal', `${ref} Mais ${H} est trop faible.`, 'Se coucher.');
      if (a.type === 'fold') return jam ? R('mistake', 'Resteal', `${ref} ${HC} est assez forte pour faire tapis.`, 'Tapis.') : R('good', 'Resteal', `${ref} Bon fold avec ${H}.`, 'Se coucher.');
      return R(jam ? 'ok' : 'mistake', 'Resteal', ref, jam ? 'Tapis.' : 'Se coucher.');
    }
    if (c.preRaises === 1) {
      const isBB = c.pos === 'BB', raiseBB = c.currentBet / bb;
      const defend = isBB ? (raiseBB <= 3 ? BB_DEFEND : BB_DEFEND_BIG) : CALL_OPEN;
      const value = THREEBET_VALUE.has(label), bluff = THREEBET_BLUFF.has(label);
      const reraise = 'Sur-relancer (3-bet).';
      if (a.type === 'fold') {
        if (value) return R('blunder', '3-bet', `${HC} fait partie des mains à sur-relancer pour valeur (TT+, AQs+, AK). Te coucher ici est une grosse perte.`, reraise);
        if (defend.has(label)) return R('mistake', isBB ? 'Défense de la grosse blinde' : 'Call vs relance', isBB
          ? `En grosse blinde tu as déjà ${fmt(bb)} dans le pot : il ne te faut que ${pct(potOdds)} d'équité. ${H} se défend.` : `${HC} est assez jouable pour suivre cette relance.`, `Suivre ${fmt(c.toCall)}`);
        return R('good', 'Call vs relance', `${HC} est trop faible face à une relance. Bon fold.`, 'Se coucher.');
      }
      if (a.type === 'call') {
        if (value) return R('ok', '3-bet', `${HC} est une main de valeur : la sur-relancer fait payer les mains plus faibles et isole.`, reraise);
        if (defend.has(label)) return R('good', isBB ? 'Défense de la grosse blinde' : 'Call vs relance', `Call correct avec ${H}${isBB ? ` (cote du pot : ${pct(potOdds)})` : ''}.`, `Suivre ${fmt(c.toCall)}`);
        if (bluff) return R('ok', '3-bet bluff', `${HC} se joue mieux en 3-bet bluff (bloqueur et jouabilité) qu'en call, où elle est souvent dominée.`, reraise);
        return R('mistake', 'Call vs relance', `Payer avec ${H} face à une relance est trop large : tu seras souvent dominé.`, 'Se coucher.');
      }
      if (value) return R('good', '3-bet', `3-bet pour valeur avec ${H} : parfait.`, reraise);
      if (bluff) return R('good', '3-bet bluff', `${HC} est un bon 3-bet bluff : bloqueurs et jouabilité si on te paie.`, reraise);
      if (defend.has(label)) return R('ok', '3-bet', `${HC} se joue mieux en call : en 3-bet tu fais coucher les mains plus faibles et te fais payer par les meilleures.`, `Suivre ${fmt(c.toCall)}`);
      return R('mistake', '3-bet', `Sur-relancer avec ${H} est un bluff sans bloqueur ni jouabilité : si on te relance, tu dois jeter ta main.`, 'Se coucher.');
    }

    // Face à un 3-bet ou plus
    const four = c.preRaises >= 3;
    const cont = four ? VS_4BET : FOURBET, callR = four ? range('QQ, AKo') : CALL_3BET;
    const next = four ? 'Tapis.' : 'Relancer à nouveau (4-bet).';
    if (a.type === 'fold') {
      if (cont.has(label)) return R('blunder', four ? 'Face au 4-bet' : 'Face au 3-bet', `${HC} est en haut de range : on ne la jette jamais face à ${four ? 'un 4-bet' : 'un 3-bet'}.`, next);
      if (callR.has(label)) return R('mistake', 'Face au 3-bet', `${HC} est assez forte pour payer ce ${four ? '4-bet' : '3-bet'}.`, `Suivre ${fmt(c.toCall)}`);
      return R('good', 'Face au 3-bet', `${HC} ne tient pas face à une range de ${four ? '4-bet' : '3-bet'}. Bon fold.`, 'Se coucher.');
    }
    if (a.type === 'call') {
      if (cont.has(label)) return R('ok', 'Face au 3-bet', `${HC} : la ${four ? 'mettre à tapis' : '4-bet'} rapporte plus.`, next);
      if (callR.has(label)) return R('good', 'Face au 3-bet', `Call correct avec ${H}.`, `Suivre ${fmt(c.toCall)}`);
      return R('mistake', 'Face au 3-bet', `${HC} est trop faible face à une range de ${four ? '4-bet' : '3-bet'} serrée.`, 'Se coucher.');
    }
    if (cont.has(label)) return R('good', 'Face au 3-bet', `Relance avec ${H} : main premium, bien joué.`, next);
    return R('mistake', 'Face au 3-bet', `Relancer ${H} contre une range aussi forte est très risqué.`, callR.has(label) ? `Suivre ${fmt(c.toCall)}` : 'Se coucher.');
  }

  /* ---------- Après le flop (et gros tapis préflop) ---------- */
  function postflop(c, a, e, p) {
    const tex = texture(c.board), draw = drawInfo(c.hole, c.board), made = madeHand(c.hole, c.board);
    const sz = f => fmt(r10(c.pot * f));
    const allin = a.type === 'raise' && a.to >= c.myBet + c.stack;
    const river = c.street === 'river', pre = c.street === 'preflop';
    const spr = c.effBB * c.bb / Math.max(1, c.pot);
    const implied = !river && !pre && draw.outs >= 8 && spr > 3 && c.toCall < c.stack;
    const outsTxt = draw.outs ? ` ${draw.label[0].toUpperCase() + draw.label.slice(1)} : ${draw.outs} outs ≈ ${draw.outs * (c.street === 'flop' && allin ? 4 : 2)} % par la règle du ${c.street === 'flop' && allin ? '4' : '2'}.` : '';
    const handTxt = made ? `Ta main : ${made}.` : '';
    const eqTxt = `${handTxt} Équité estimée : ${pct(e)}.${outsTxt}`.trim();
    const texTxt = tex.label ? ` Board ${tex.label}.` : '';

    if (c.toCall > 0) {
      const need = `Il te fallait ${pct(p)} pour suivre (cote du pot : ${fmt(c.toCall)} pour un pot de ${fmt(c.pot + c.toCall)}).`;
      const mdf = river ? ` À la river, la défense minimale (MDF) face à cette mise est ~${pct(1 - p)} de ta range : avec une main qui bat les bluffs, on paie.` : '';
      const raise3 = 'Relancer.';
      const ok = e + (implied ? 0.06 : 0);
      if (a.type === 'fold') {
        if (ok > p + 0.2) return R('blunder', 'Cote du pot', `${eqTxt} ${need} Te coucher abandonne beaucoup de valeur.${mdf}`, e > 0.65 ? raise3 : `Suivre ${fmt(c.toCall)}`);
        if (ok > p + 0.07) return R('mistake', implied ? 'Cotes implicites' : 'Cote du pot', `${eqTxt} ${need}${implied ? ' Avec un gros tirage et des tapis profonds, les cotes implicites rendent le call rentable.' : ' Le call était rentable.'}${mdf}`, `Suivre ${fmt(c.toCall)}`);
        return R('good', 'Cote du pot', `${eqTxt} ${need} Fold discipliné.`, 'Se coucher.');
      }
      if (a.type === 'call') {
        if (ok < p - 0.15) return R('blunder', 'Cote du pot', `${eqTxt} ${need} Ce call perd beaucoup sur le long terme.`, 'Se coucher.');
        if (ok < p - 0.06) return R('mistake', 'Cote du pot', `${eqTxt} ${need} Pas assez d'équité pour payer.`, 'Se coucher.');
        if (e > 0.75 && c.stack > c.toCall) return R('ok', 'Value bet', `${eqTxt} Main très forte : relance pour faire grossir le pot${tex.wet ? ' et faire payer les tirages (board humide)' : ''}.`, raise3);
        return R('good', implied && e < p ? 'Cotes implicites' : 'Cote du pot', `${eqTxt} ${need} Call rentable.`, `Suivre ${fmt(c.toCall)}`);
      }
      if (e >= 0.6) return R('good', 'Value bet', `${eqTxt} Relance pour valeur, bien joué.`, allin ? 'Tapis.' : raise3);
      if (draw.outs >= 8 && !river) return R('good', 'Semi-bluff', `${eqTxt} Relancer un gros tirage est un semi-bluff classique : tu gagnes le pot tout de suite ou tu as encore des outs.`, raise3);
      if (e >= Math.max(p, 0.4)) return R('ok', 'Relance', `${eqTxt} Relance jouable mais risquée : suivre contrôle mieux la taille du pot.`, `Suivre ${fmt(c.toCall)}`);
      return c.nOpp >= 2 ? R('mistake', 'Bluff', `${eqTxt} Relancer en bluff contre ${c.nOpp} adversaires réussit rarement.`, 'Se coucher.')
        : R('ok', 'Bluff', `${eqTxt} Relance-bluff : possible en tête-à-tête, mais tu risques gros avec peu d'équité.`, e > p ? `Suivre ${fmt(c.toCall)}` : 'Se coucher.');
    }

    const cbetSpot = c.preAggr && c.street === 'flop' && c.nOpp === 1;
    if (a.type === 'check') {
      if (e > 0.7 && river) return R('mistake', 'Value bet', `${eqTxt} À la river il n'y a plus de carte à venir : checker une main aussi forte laisse de l'argent sur la table, personne ne misera pour toi à coup sûr.`, `Miser 1/2–2/3 du pot (${sz(0.5)}–${sz(0.66)})`);
      if (e > 0.7 && c.ip === false && !c.preAggr && c.nOpp === 1 && c.aggrPos)
        return R('ok', 'Check-raise', `${eqTxt}${texTxt} Hors position face au relanceur préflop, checker pour relancer quand il mise est un bon plan, à condition de relancer ensuite${tex.wet ? " ; sur ce board humide, miser toi-même est plus sûr" : ''}.`, tex.wet ? `Miser 2/3 du pot (${sz(0.66)})` : 'Checker puis relancer sa mise.');
      if (e > 0.7) return tex.wet
        ? R('mistake', 'Slowplay', `${eqTxt}${texTxt} Tu es devant, et sur un board humide chaque carte gratuite peut compléter un tirage adverse. Mise pour la valeur et la protection.`, `Miser 2/3 du pot (${sz(0.66)})`)
        : R('ok', 'Value bet', `${eqTxt}${texTxt} Le slowplay est possible sur board sec, mais miser petit rapporte plus en moyenne.`, `Miser 1/3–1/2 du pot (${sz(0.33)}–${sz(0.5)})`);
      if (cbetSpot && !tex.wet) return R('ok', 'C-bet', `${eqTxt}${texTxt} Tu as relancé préflop : sur un board sec qui favorise ta range, un petit c-bet est rentable avec presque toutes tes mains.`, `C-bet 1/3 du pot (${sz(0.33)})`);
      if (draw.outs >= 8 && c.nOpp === 1 && !river) return R('ok', 'Semi-bluff', `${eqTxt} Un gros tirage est idéal pour miser : tu peux gagner tout de suite, ou toucher.`, `Miser 1/2–2/3 du pot (${sz(0.5)}–${sz(0.66)})`);
      if (e > 0.6) return R('ok', 'Value bet', `${eqTxt}${texTxt} Une mise de valeur était possible.`, `Miser 1/2 du pot (${sz(0.5)})`);
      return R('good', 'Contrôle du pot', `${eqTxt} Check prudent, correct.`, 'Checker.');
    }

    const f = a.to / Math.max(1, c.pot);
    if (e >= 0.6) {
      if (tex.wet && f < 0.45 && !allin) return R('ok', 'Taille de mise', `${eqTxt}${texTxt} Sur un board humide, mise plus gros pour faire payer cher les tirages.`, `Miser 2/3 du pot ou plus (${sz(0.66)})`);
      if (!tex.wet && f > 1.1 && !allin) return R('ok', 'Taille de mise', `${eqTxt}${texTxt} Sur un board sec, une grosse mise ne fait payer que mieux.`, `Miser 1/3–1/2 du pot (${sz(0.33)}–${sz(0.5)})`);
      if (f < 0.25 && !allin) return R('ok', 'Taille de mise', `${eqTxt} Mise trop petite pour une main aussi forte.`, `Miser 1/2–2/3 du pot (${sz(0.5)}–${sz(0.66)})`);
      return R('good', 'Value bet', `${eqTxt}${texTxt} Mise de valeur avec une bonne taille.`, `Miser (${sz(tex.wet ? 0.66 : 0.5)})`);
    }
    if (draw.outs >= 8 && !river) return R('good', 'Semi-bluff', `${eqTxt} Semi-bluff avec un gros tirage : très bon coup.`, `Miser ${sz(0.5)}–${sz(0.66)}`);
    if (cbetSpot && !tex.wet && f <= 0.55) return R('good', 'C-bet', `${eqTxt}${texTxt} Petit c-bet sur board sec en tant qu'agresseur préflop : standard.`, `C-bet 1/3 du pot (${sz(0.33)})`);
    if (e >= 0.4) return R('ok', 'Mise fine', `${eqTxt} Mise de protection ou de valeur fine : jouable, checker était aussi correct.`, 'Checker ou petite mise.');
    if (c.nOpp >= 2) return R('mistake', 'Bluff', `${eqTxt} Bluffer contre ${c.nOpp} adversaires réussit rarement : il suffit qu'un seul paie.`, 'Checker.');
    return R('ok', 'Bluff', `${eqTxt}${texTxt} Bluff en tête-à-tête : choisis plutôt des mains avec tirage ou bloqueurs.`, river ? 'Checker, ou bluffer avec des bloqueurs.' : 'Checker, ou bluffer avec des tirages.');
  }

  function analyzeDecision(d) {
    const c = d.ctx, a = d.act;
    const potOdds = c.toCall > 0 ? c.toCall / (c.pot + c.toCall) : 0;
    const allin = a.type === 'raise' && a.to >= c.myBet + c.stack;
    // Gros tapis préflop face à une grosse mise : on raisonne en équité contre la range adverse.
    const bigPre = c.street === 'preflop' && c.toCall > 0.3 * (c.stack + c.myBet) && !(allin && c.preRaises === 0);
    let r, eq = null;
    if (c.street === 'preflop' && !bigPre) r = preflop(c, a, handLabel(c.hole));
    else { eq = equity(c.hole, c.board, c.nOpp, 2000, c.aggr); r = postflop(c, a, eq, potOdds); }
    return { ...r, eq, potOdds, street: c.street, did: describe(a, c), board: c.board, pot: c.pot, toCall: c.toCall, before: c.before || [] };
  }

  function analyzeHand(decisions) {
    const items = decisions.map(analyzeDecision);
    const count = v => items.filter(i => i.verdict === v).length;
    return { items, errors: count('mistake') + count('blunder'), oks: count('ok'), goods: count('good') };
  }

  // Une consigne courte et concrète par notion, pour le bilan de fin de partie.
  const FIX = {
    "Range d'ouverture": "Ouvre seulement les mains de ta position : large au bouton (~45 %), plus serré en premier de parole (~27 %).",
    'Raise or fold': "Quand personne n'a relancé : relance ou couche-toi, ne suis jamais juste la grosse blinde.",
    'Isolation': 'Contre des joueurs qui ont juste suivi la grosse blinde, relance tes bonnes mains, checke les autres.',
    'Option de la grosse blinde': 'En grosse blinde sans relance, checke tes mains moyennes, relance seulement les très fortes.',
    'Overlimp': 'Derrière des limpers : relance tes bonnes mains, suis avec petites paires et mains assorties, jette le reste.',
    'Resteal': "Avec un petit tapis face à une relance : tapis avec tes bonnes mains, sinon couche-toi ; ne paie pas à moitié.",
    'Check-raise': 'Hors position avec une main forte face au relanceur : check puis relance, ou mise directement si le board est humide.',
    'Push/fold': "Quand ton tapis ne vaut plus qu'une douzaine de grosses blindes, oublie les petites relances : tapis ou couche-toi.",
    '3-bet': 'Sur-relance pour valeur 10-10+, AQs+, AK ; ne paie pas une relance avec une main de 3-bet.',
    '3-bet bluff': 'Tes 3-bets bluffs : A5s–A2s et quelques connecteurs assortis, pas des mains au hasard.',
    'Défense de la grosse blinde': "En grosse blinde tu as un prix réduit : défends large contre une petite relance, plus serré si elle est grosse.",
    'Call vs relance': 'Face à une relance, suis avec les paires, les As assortis et les connecteurs assortis ; jette le reste.',
    'Face au 3-bet': 'Face à un 3-bet : relance QQ+/AK, suis TT–JJ/AQs, jette le reste.',
    'Face au 4-bet': 'Face à un 4-bet, continue seulement avec KK+ et AK.',
    'Cote du pot': "Avant de payer, compare ton équité à la cote du pot : il te faut plus d'équité que « à payer ÷ (pot + à payer) ».",
    'Cotes implicites': "Avec un gros tirage et des tapis profonds, tu peux payer un peu plus cher : tu gagneras plus quand tu toucheras.",
    'Value bet': 'Avec une main forte, mise ou relance pour faire grossir le pot au lieu de juste suivre.',
    'Semi-bluff': 'Avec un gros tirage (8+ outs), mise ou relance : tu gagnes souvent tout de suite, sinon tu peux toucher.',
    'Relance': 'Relance avec les mains fortes et les gros tirages ; avec une main moyenne, suis pour contrôler le pot.',
    'Bluff': 'Bluffe surtout en tête-à-tête et avec des tirages ou des bloqueurs, jamais contre plusieurs joueurs.',
    'Slowplay': 'Sur un board humide, mise tes mains fortes tout de suite : chaque carte gratuite peut te coûter le pot.',
    'C-bet': "Après avoir relancé préflop, fais un petit c-bet (1/3 du pot) sur les boards secs.",
    'Taille de mise': 'Mise 1/3–1/2 du pot sur board sec, 2/3 du pot ou plus sur board humide.',
    'Mise fine': 'Avec une main moyenne, préfère checker si la mise ne fait payer que mieux.',
    'Contrôle du pot': 'Avec une main moyenne, garde le pot petit.',
  };

  // Bilan : erreurs les plus fréquentes (erreur = 1, grosse erreur = 2, imprécision = 0,5) et points forts.
  function summarize(items) {
    const w = { blunder: 2, mistake: 1, ok: 0.5, good: 0 };
    const by = {};
    for (const it of items) {
      const b = (by[it.concept] ||= { concept: it.concept, score: 0, errors: 0, good: 0, total: 0, example: null });
      b.total++; b.score += w[it.verdict];
      if (it.verdict === 'mistake' || it.verdict === 'blunder') { b.errors++; b.example ||= it; }
      if (it.verdict === 'good') b.good++;
    }
    const all = Object.values(by);
    const weak = all.filter(b => b.score > 0).sort((a, b) => b.score - a.score || b.errors - a.errors).slice(0, 3)
      .map(b => ({ ...b, fix: FIX[b.concept] || '' }));
    const strong = all.filter(b => b.good >= 2 && b.errors === 0).sort((a, b) => b.good - a.good).slice(0, 2);
    const count = v => items.filter(i => i.verdict === v).length;
    const errors = count('mistake') + count('blunder');
    const precision = items.length ? Math.round(100 * (count('good') + count('ok') * 0.5) / items.length) : 0;
    return { weak, strong, errors, blunders: count('blunder'), decisions: items.length, precision };
  }

  const RANGES = { RFI, THREEBET_VALUE, THREEBET_BLUFF, CALL_OPEN, BB_DEFEND, BB_DEFEND_BIG, FOURBET, CALL_3BET, VS_4BET, JAM_12, JAM_9, JAM_6, ISO, OVERLIMP, RESTEAL, RESTEAL_LATE };
  return { analyzeHand, summarize, FIX, STREET_FR, pct, range, texture, drawInfo, RANGES };
})();

if (typeof module !== 'undefined') module.exports = { Coach };
