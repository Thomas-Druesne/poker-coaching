'use strict';
const HANDS_PER_LEVEL = 5; // tapis de départ : selon la difficulté (AI.LEVELS[...].stack)
// Niveaux de blindes (petite / grosse) : +1 niveau toutes les 5 mains pour que la partie avance.
const LEVELS = [[10, 20], [20, 40], [30, 60], [50, 100], [80, 160], [100, 200], [150, 300], [200, 400], [300, 600], [500, 1000], [800, 1600]];
let SB = 10, BB = 20;
// Coordonnées dans la scène 1280x720. Sièges face à face, sens horaire : toi (bas-droite), bas-gauche, haut-gauche, haut-droite.
// Sièges du bas : y = bord inférieur de la case (ancrés par le bas, cf. .seat:not(.top)) ; sièges du haut : y = centre.
const SEATS = [{ x: 835, y: 656 }, { x: 445, y: 656 }, { x: 445, y: 92 }, { x: 835, y: 92 }];
const BETS = [{ x: 750, y: 452 }, { x: 530, y: 452 }, { x: 530, y: 240 }, { x: 750, y: 240 }];
const DBTN = [{ x: 875, y: 462 }, { x: 405, y: 462 }, { x: 405, y: 226 }, { x: 875, y: 226 }];
// Piles de chaque joueur : ancre (bord), sens de croissance, et centre visé par les jetons qui volent.
const STACKS = [
  { x: 725, y: 652, anchor: 'right', cx: 690, cy: 630 }, { x: 355, y: 652, anchor: 'right', cx: 320, cy: 630 },
  { x: 340, y: 128, anchor: 'right', cx: 305, cy: 108 }, { x: 940, y: 128, anchor: 'left', cx: 975, cy: 108 },
];
const DEAL_FROM = { x: 640, y: 150 };
const POT_POS = { x: 640, y: 262 };

const $ = s => document.querySelector(s);
// sleep respecte la pause (bilan ouvert) : la partie se fige au prochain temps mort.
const sleep = async ms => {
  await new Promise(r => setTimeout(r, ms));
  while (S.paused) await new Promise(r => setTimeout(r, 150));
};
const S = { players: [], dealer: 0, board: [], deck: [], pot: 0, currentBet: 0, minRaise: BB, handNo: 0, street: 'preflop',
  turn: -1, preRaises: 0, handAggr: new Set(), decisions: [], heroStart: 0 };
const stats = { hands: 0, decisions: 0, good: 0, ok: 0, errors: 0, items: [] };
let scale = 1;

/* ---------------- Utilitaires ---------------- */
const inHandP = p => !p.out && !p.folded;
const inHand = () => S.players.filter(inHandP);
const active = () => S.players.filter(p => !p.out);
const totalPot = () => S.pot + S.players.reduce((s, p) => s + p.bet, 0);
const nextActive = i => { for (let k = 1; k <= 4; k++) { const j = (i + k) % 4; if (!S.players[j].out) return j; } return i; };
// Rythme : un peu posé quand tu joues la main, accéléré quand il ne reste que les IA
const heroSlow = () => (S.auto || S.players[0].folded || S.players[0].out ? 0.55 : 1.3);

Cards.init();
$("#croupierArt").innerHTML = People.croupier();
const cardHTML = Cards.html;
const miniCard = c => { const r = RANKS[c >> 2]; return `<span class="mc${(c & 3) === 1 || (c & 3) === 2 ? ' red' : ''}">${r === 'T' ? '10' : r}${SUIT_SYM[c & 3]}</span>`; };
const miniCards = cs => `<span class="mini">${cs.map(miniCard).join('')}</span>`;

/* ---------------- Jetons : la pile reflète le montant ---------------- */
// 1 jeton = 100 (couleur alternée par colonne pour la lisibilité), appoint en jetons de 50 et 10 :
// le nombre de jetons est proportionnel au montant.
const HUNDREDS = ['#4a4e69', '#3fbf8a', '#a77ee8', '#ffc75a'];
function breakdown(amount) {
  const out = [], h = Math.floor(amount / 100), f = Math.floor((amount % 100) / 50), t = Math.floor((amount % 50) / 10);
  if (h) out.push([h, null]);
  if (f) out.push([f, '#ff6b81']);
  if (t) out.push([t, '#5aa9ff']);
  return out;
}
// Colonnes de jetons vus de côté ; plus le montant est gros, plus les piles montent.
function stackHTML(amount, maxCols = 6) {
  if (amount <= 0) return '';
  const parts = breakdown(amount);
  const total = parts.reduce((s, [n]) => s + n, 0);
  const perCol = Math.max(10, Math.ceil(total / maxCols));
  let h = '<div class="cstack">', colIdx = 0;
  for (const [n, c0] of parts) {
    for (let left = n; left > 0; left -= perCol) {
      const k = Math.min(perCol, left), col = c0 || HUNDREDS[colIdx % HUNDREDS.length];
      colIdx++;
      h += `<div class="ccol" style="height:${8 + k * 4}px">`;
      for (let i = 0; i < k; i++) h += `<i class="cchip" style="--c:${col};bottom:${i * 4}px"></i>`;
      h += '</div>';
    }
  }
  return h + '</div>';
}
const chipColors = amount => breakdown(amount).flatMap(([n, col], j) => Array(Math.min(n, 5)).fill(col).map((c, i) => c || HUNDREDS[i % HUNDREDS.length]));

function say(text, ms = 1800) {
  const b = $('#bubble'); b.textContent = text; b.classList.add('show');
  clearTimeout(say.t); say.t = setTimeout(() => b.classList.remove('show'), ms);
}
function log(html) {
  const l = $('#log'), d = document.createElement('div'); d.innerHTML = html; l.appendChild(d);
  while (l.children.length > 11) l.firstChild.remove();
}

/* ---------------- Rendu ---------------- */
function buildSeats() {
  const stage = $('#stage');
  S.players.forEach((p, i) => {
    const el = document.createElement('div');
    el.className = 'seat' + (p.hero ? ' hero' : '') + (SEATS[i].y < 360 ? ' top' : ''); el.id = 'seat' + i;
    el.style.left = SEATS[i].x + 'px'; el.style.top = SEATS[i].y + 'px';
    el.innerHTML = `<div class="cards"><div class="slot"></div><div class="slot"></div></div>
      <div class="plate" style="--pc:${p.hero ? '#f2c14e' : p.color}"><div class="avatar" style="background:${p.color}">${People.avatar(p)}</div>
      <div class="info"><div class="name">${p.name}</div><div class="stack"></div></div></div>
      <div class="tag"></div><div class="hn"></div><div class="badge"></div>`;
    stage.appendChild(el);
    const b = document.createElement('div'); b.className = 'bet'; b.id = 'bet' + i;
    b.style.left = BETS[i].x + 'px'; b.style.top = BETS[i].y + 'px'; stage.appendChild(b);
    const ps = document.createElement('div'); ps.className = 'pstack ' + STACKS[i].anchor; ps.id = 'pstack' + i;
    ps.style.left = STACKS[i].x + 'px'; ps.style.top = STACKS[i].y + 'px'; stage.appendChild(ps);
  });
}
// Met à jour un conteneur seulement si le montant affiché change (évite de reconstruire le DOM à chaque rendu).
function setChips(el, amount, maxCols, label = true) {
  const v = String(amount);
  if (el.dataset.v === v) return;
  el.dataset.v = v;
  el.innerHTML = amount > 0 ? stackHTML(amount, maxCols) + (label ? `<span>${fmt(amount)}</span>` : '') : '';
  el.classList.toggle('show', amount > 0);
}

function setSlot(slot, want, html) {
  if (slot.dataset.v === want) return;
  slot.dataset.v = want; slot.innerHTML = html;
}

function render() {
  S.players.forEach((p, i) => {
    const el = $('#seat' + i);
    el.classList.toggle('folded', p.folded && !p.out);
    el.classList.toggle('out', p.out);
    if (p.out && !p.koShown) { p.koShown = true; el.querySelector('.avatar').innerHTML = People.avatar(p, true); } // éliminé : portrait KO
    el.classList.toggle('turn', S.turn === i);
    el.classList.toggle('winner', !!p.win);
    el.querySelector('.stack').textContent = p.out ? 'Éliminé' : fmt(p.stack);
    const tag = el.querySelector('.tag');
    tag.textContent = p.tag || ''; tag.className = 'tag ' + (p.tagCls || '') + (p.tag ? ' show' : '');
    const hn = el.querySelector('.hn'); hn.textContent = p.handName || ''; hn.classList.toggle('show', !!p.handName);
    el.querySelectorAll('.slot').forEach((s, k) => {
      const c = p.hole[k];
      if (k >= p.shown) return setSlot(s, '', '');
      const faceUp = p.hero || p.reveal;
      const win = p.winCards && p.winCards.includes(c) ? ' win' : '';
      setSlot(s, faceUp ? 'f' + c + win : 'b', faceUp ? cardHTML(c, 'flip' + win) : '<div class="card back"></div>');
    });
    setChips($('#bet' + i), p.bet - (p.betFlying || 0), 5);
    setChips($('#pstack' + i), p.out ? 0 : p.stack, 4, false);
  });
  setChips($('#potChips'), S.pot - (S.potFlying || 0), 8, false);
  $('#board').querySelectorAll('.slot').forEach((s, k) => {
    const c = S.board[k];
    if (c === undefined) return setSlot(s, '', '');
    const win = S.winCards && S.winCards.includes(c) ? ' win' : '';
    setSlot(s, 'f' + c + win, cardHTML(c, 'flip' + win));
  });
  $('#pot').textContent = 'Pot : ' + fmt(totalPot());
  const d = DBTN[S.dealer]; $('#dbtn').style.left = d.x + 'px'; $('#dbtn').style.top = d.y + 'px';
  $('#handinfo').textContent = `${AI.LEVELS[AI.level].label} · Main #${S.handNo} · Blindes ${SB}/${BB} · hausse dans ${HANDS_PER_LEVEL - (Math.max(0, S.handNo - 1) % HANDS_PER_LEVEL)} main(s) · ${active().length} joueurs`;
}

function fitStage() {
  const w = $('#stageWrap');
  // petits écrans : on rogne le décor autour de la table (900 px utiles sur 1280) pour l'afficher plus grande
  scale = Math.min(w.clientWidth / (document.body.classList.contains('compact') ? 900 : 1280), w.clientHeight / 720);
  $('#stage').style.transform = `scale(${scale})`;
}

/* ---------------- Animations ---------------- */
function stageRect(el) {
  const r = el.getBoundingClientRect(), sr = $('#stage').getBoundingClientRect();
  return { x: (r.left - sr.left) / scale, y: (r.top - sr.top) / scale, w: r.width / scale, h: r.height / scale };
}

const EASE = 'cubic-bezier(.22,1,.36,1)'; // ease-out doux

// Carte qui part du croupier en arc, tourne sur elle-même et se pose.
async function flyCard(slot) {
  const t = stageRect(slot);
  const g = document.createElement('div');
  g.className = 'card back ghost'; g.style.width = t.w + 'px'; g.style.height = t.h + 'px';
  $('#stage').appendChild(g);
  Sound.card();
  const x0 = DEAL_FROM.x - t.w / 2, y0 = DEAL_FROM.y - t.h / 2;
  const mx = (x0 + t.x) / 2, my = Math.min(y0, t.y) - 40;
  // Arc avec une vrille, puis léger dépassement (rebond) à l'arrivée
  await g.animate([
    { transform: `translate3d(${x0}px,${y0}px,0) rotate(-200deg) scale(.35)`, opacity: 0 },
    { transform: `translate3d(${mx}px,${my}px,0) rotate(-30deg) scale(.95)`, opacity: 1, offset: 0.5 },
    { transform: `translate3d(${t.x}px,${t.y - 6}px,0) rotate(5deg) scale(1.08)`, opacity: 1, offset: 0.82 },
    { transform: `translate3d(${t.x}px,${t.y}px,0) rotate(0deg) scale(1)`, opacity: 1 },
  ], { duration: 520, easing: 'cubic-bezier(.3,.7,.4,1)', fill: 'forwards' }).finished;
  g.remove();
}

// Quelques jetons qui volent en arc l'un après l'autre (couleurs fidèles au montant).
async function flyChips(from, to, amount) {
  const cols = chipColors(amount).slice(0, 9);
  if (!cols.length) return;
  Sound.chip();
  await Promise.all(cols.map((col, i) => {
    const g = document.createElement('i');
    g.className = 'cchip chipfly'; g.style.setProperty('--c', col);
    $('#stage').appendChild(g);
    const jx = (Math.random() - 0.5) * 16, jy = (Math.random() - 0.5) * 8, tilt = (Math.random() - 0.5) * 16;
    const A = { x: from.x - 11 + jx, y: from.y - 4 + jy }, B = { x: to.x - 11 + jx * 0.4, y: to.y - 4 };
    const peak = Math.min(A.y, B.y) - 40 - Math.random() * 18;
    // Trajectoire en cloche (Bézier quadratique dont le sommet passe par « peak »)
    const C = { x: (A.x + B.x) / 2, y: 2 * peak - (A.y + B.y) / 2 };
    const at = t => ({ x: (1 - t) ** 2 * A.x + 2 * (1 - t) * t * C.x + t * t * B.x, y: (1 - t) ** 2 * A.y + 2 * (1 - t) * t * C.y + t * t * B.y });
    const tf = (t, rot, sx, sy, dy = 0) => { const p = at(t); return `translate3d(${p.x}px,${p.y + dy}px,0) rotate(${rot}deg) scale(${sx},${sy})`; };
    // Le jeton reste à plat : il « se cabre » en l'air (on voit sa face ronde : scaleY ↑), puis retombe
    // à plat, s'écrase légèrement et rebondit. Seule une petite inclinaison, jamais à la verticale.
    return g.animate([
      { transform: tf(0, 0, .8, .8), opacity: 0 },
      { transform: tf(0.12, tilt * 0.5, .95, 1.4), opacity: 1, offset: 0.1 },
      { transform: tf(0.35, tilt, 1.05, 2.1), offset: 0.3 },
      { transform: tf(0.55, -tilt * 0.5, 1.12, 2.5), offset: 0.48 },
      { transform: tf(0.8, tilt * 0.3, 1.05, 1.6), offset: 0.66 },
      { transform: tf(1, 0, 1.14, .75, 1), offset: 0.8 },
      { transform: tf(1, 0, .96, 1.08, -4), offset: 0.9 },
      { transform: tf(1, 0, 1, 1), opacity: 1 },
    ], { duration: 640, delay: i * 45, easing: 'ease-in-out', fill: 'forwards' }).finished.then(() => g.remove());
  }));
}

// Petite gerbe d'étoiles (gains, pot qui se remplit)
function sparkle(x, y, n = 12, colors = ['#ffd84a', '#fff4c8', '#ff9db4', '#8fe3c8']) {
  for (let i = 0; i < n; i++) {
    const s = document.createElement('i');
    s.className = 'spark'; s.style.setProperty('--c', colors[i % colors.length]);
    $('#stage').appendChild(s);
    const a = (i / n) * Math.PI * 2 + Math.random() * 0.5, d = 34 + Math.random() * 38, k = 0.6 + Math.random() * 0.9;
    s.animate([
      { transform: `translate3d(${x}px,${y}px,0) scale(0) rotate(0deg)`, opacity: 1 },
      { transform: `translate3d(${x + Math.cos(a) * d * 0.7}px,${y + Math.sin(a) * d * 0.7 - 8}px,0) scale(${k * 1.3}) rotate(90deg)`, opacity: 1, offset: 0.45 },
      { transform: `translate3d(${x + Math.cos(a) * d}px,${y + Math.sin(a) * d + 6}px,0) scale(0) rotate(180deg)`, opacity: 0 },
    ], { duration: 750 + Math.random() * 300, delay: Math.random() * 120, easing: EASE }).finished.then(() => s.remove());
  }
}

// Le joueur pousse des jetons de sa pile vers sa zone de mise.
async function chipsToBet(p, added) {
  if (added <= 0) return;
  p.betFlying = added; render();
  await flyChips({ x: STACKS[p.idx].cx, y: STACKS[p.idx].cy }, BETS[p.idx], added);
  p.betFlying = 0; render();
}

async function collectBets() {
  const bettors = S.players.filter(p => p.bet > 0);
  if (!bettors.length) return;
  let flying = 0;
  const moves = bettors.map((p, k) => {
    const amt = p.bet; p.bet = 0; S.pot += amt; flying += amt;
    return sleep(k * 70).then(() => flyChips(BETS[p.idx], POT_POS, amt));
  });
  S.potFlying = flying;
  render(); // les mises quittent la table pendant que les jetons volent
  await Promise.all(moves);
  S.potFlying = 0;
  render();
  $('#pot').classList.add('bump'); setTimeout(() => $('#pot').classList.remove('bump'), 260);
  sparkle(POT_POS.x, POT_POS.y - 10, 7, ['#ffd84a', '#fff4c8']);
}

/* ---------------- Actions ---------------- */
function putChips(p, amt) {
  amt = Math.min(amt, p.stack);
  p.stack -= amt; p.bet += amt; p.contrib += amt;
  if (p.stack === 0) p.allIn = true;
}

function normalize(p, a) {
  const toCall = S.currentBet - p.bet;
  if (a.type === 'check' && toCall > 0) return { type: 'fold' };
  if (a.type === 'fold' && toCall <= 0) return { type: 'check' };
  if (a.type === 'call' && toCall <= 0) return { type: 'check' };
  if (a.type === 'raise') {
    const othersCanAct = S.players.some(q => q !== p && inHandP(q) && !q.allIn);
    const max = p.bet + p.stack;
    let to = Math.min(a.to, max);
    const minTo = S.currentBet + S.minRaise;
    if (to < minTo) to = Math.min(minTo, max);
    if (to <= S.currentBet || !othersCanAct) return toCall > 0 ? { type: 'call' } : { type: 'check' };
    return { type: 'raise', to };
  }
  return a;
}

// Applique l'action ; retourne true si la relance rouvre les enchères.
// Gros badge animé au-dessus du siège pour bien voir chaque action.
function popBadge(p) {
  const b = $('#seat' + p.idx + ' .badge');
  const label = { fold: '✕ Couché', call: p.tag, raise: p.tag, allin: 'Tapis' }[p.tagCls] || p.tag;
  b.textContent = label; b.className = 'badge ' + p.tagCls;
  void b.offsetWidth; b.classList.add('pop');
}

function applyAction(p, a) {
  let reopen = false;
  const name = `<b style="color:${p.color}">${p.name}</b>`;
  if (a.type === 'fold') { p.folded = true; p.tag = 'Se couche'; p.tagCls = 'fold'; log(`${name} se couche`); }
  else if (a.type === 'check') { p.tag = 'Check'; p.tagCls = 'call'; log(`${name} check`); }
  else if (a.type === 'call') {
    putChips(p, S.currentBet - p.bet);
    p.tag = p.allIn ? 'Tapis !' : 'Suit ' + fmt(p.bet); p.tagCls = p.allIn ? 'allin' : 'call';
    log(`${name} suit ${fmt(p.bet)}${p.allIn ? ' (tapis)' : ''}`);
  } else {
    const wasBet = S.currentBet === 0;
    putChips(p, a.to - p.bet);
    const inc = p.bet - S.currentBet;
    if (inc >= S.minRaise) { S.minRaise = inc; reopen = true; }
    S.currentBet = p.bet;
    S.handAggr.add(p.idx);
    if (S.street === 'preflop') { S.preRaises++; S.preAggr = p.idx; }
    p.tag = p.allIn ? 'Tapis !' : (wasBet ? 'Mise ' : 'Relance ') + fmt(p.bet); p.tagCls = p.allIn ? 'allin' : 'raise';
    log(`${name} ${p.allIn ? 'fait tapis' : wasBet ? 'mise' : 'relance à'} ${fmt(p.bet)}`);
    if (p.allIn) say(`${p.name} : tapis !`);
  }
  if (a.type === 'check') p.tagCls = 'check';
  popBadge(p);
  if (!p.hero) S.sinceHero.push(`${p.name} ${{ fold: 'se couche', check: 'checke', call: `suit ${fmt(p.bet)}`, raise: `${p.allIn ? 'fait tapis à' : 'relance à'} ${fmt(p.bet)}` }[a.type]}`);
  return reopen;
}

function ctxFor(p) {
  const opp = S.players.filter(q => q !== p && inHandP(q));
  // En position = dernier à parler après le flop parmi les joueurs qui peuvent encore agir
  const order = [1, 2, 3, 4].map(k => (S.dealer + k) % 4).filter(i => i === p.idx || (inHandP(S.players[i]) && !S.players[i].allIn));
  return {
    ip: order[order.length - 1] === p.idx,
    aggrPos: S.preAggr >= 0 ? S.players[S.preAggr].pos : '',
    openerHero: S.preAggr >= 0 && S.players[S.preAggr].hero,
    heroIn: opp.some(q => q.hero),
    iRaised: S.handAggr.has(p.idx),
    callers: S.street === 'preflop' && S.preRaises > 0 ? opp.filter(q => q.bet === S.currentBet && q.idx !== S.preAggr).length : 0,
    street: S.street, hole: p.hole.slice(), board: S.board.slice(), pot: totalPot(), toCall: S.currentBet - p.bet,
    currentBet: S.currentBet, myBet: p.bet, stack: p.stack, minRaiseTo: S.currentBet + S.minRaise, nOpp: opp.length,
    aggr: opp.filter(q => S.handAggr.has(q.idx)).length, preRaises: S.preRaises, pos: p.pos, nPlayers: active().length, bb: BB,
    before: S.sinceHero.slice(),
    effBB: Math.min(p.stack + p.bet, Math.max(0, ...opp.map(q => q.stack + q.bet))) / BB,
    preAggr: S.preAggr === p.idx,
    limpers: S.street === 'preflop' && S.preRaises === 0 ? opp.filter(q => q.bet === BB && q.pos !== 'BB').length : 0,
  };
}

/* ---------------- Tour du joueur ---------------- */
let heroResolve = null;
function heroTurn(p) {
  Sound.turn();
  const toCall = S.currentBet - p.bet, maxTo = p.bet + p.stack, pot = totalPot();
  const minTo = Math.min(maxTo, S.currentBet + S.minRaise);
  const canRaise = maxTo > S.currentBet && S.players.some(q => q !== p && inHandP(q) && !q.allIn);
  const range = $('#raiseRange');
  const raiseLabel = v => (v >= maxTo ? 'Tapis ' : S.currentBet === 0 ? 'Miser ' : 'Relancer à ') + fmt(v);
  const setVal = v => {
    v = Math.max(minTo, Math.min(maxTo, Math.round(v / 10) * 10));
    if (v > maxTo - 10) v = maxTo;
    range.value = v; $('#raiseVal').textContent = fmt(v);
    $('#btnRaise').innerHTML = raiseLabel(v) + ' <kbd>R</kbd>';
  };
  range.min = minTo; range.max = maxTo; range.step = 10;
  range.oninput = () => setVal(+range.value);

  // Tailles rapides
  const sizes = [['½ pot', 0.5], ['⅔ pot', 0.66], ['Pot', 1], ['Tapis', 'all']].map(([l, f]) =>
    [l, f === 'all' ? maxTo : S.currentBet + f * (pot + toCall)]);
  $('#abSizes').innerHTML = sizes.map(([l], i) => `<button data-i="${i}">${l}</button>`).join('');
  $('#abSizes').querySelectorAll('button').forEach(b => b.onclick = () => setVal(sizes[+b.dataset.i][1]));
  setVal(S.currentBet + 0.66 * (pot + toCall));

  $('#abSizes').classList.toggle('hidden', !canRaise || minTo >= maxTo);
  document.querySelector('.ab-slider').classList.toggle('hidden', !canRaise || minTo >= maxTo);
  $('#btnRaise').disabled = !canRaise;
  $('#btnFold').disabled = toCall <= 0; // jamais se coucher quand le check est gratuit
  $('#btnCall').innerHTML = (toCall <= 0 ? 'Check' : toCall >= p.stack ? 'Tapis ' + fmt(p.stack) : 'Suivre ' + fmt(toCall)) + ' <kbd>C</kbd>';
  $('#abInfo').innerHTML = toCall > 0
    ? `À toi : <b>${fmt(Math.min(toCall, p.stack))}</b> à suivre · pot ${fmt(pot)} · cote <b>${Coach.pct(Math.min(toCall, p.stack) / (pot + Math.min(toCall, p.stack)))}</b>`
    : `À toi de parler · pot <b>${fmt(pot)}</b>`;
  $('#actionbar').classList.remove('hidden');

  return new Promise(res => {
    heroResolve = a => { heroResolve = null; $('#actionbar').classList.add('hidden'); res(a); };
  });
}
$('#btnFold').onclick = () => heroResolve && heroResolve({ type: 'fold' });
$('#btnCall').onclick = () => heroResolve && heroResolve({ type: 'call' });
$('#btnRaise').onclick = () => heroResolve && !$('#btnRaise').disabled && heroResolve({ type: 'raise', to: +$('#raiseRange').value });

/* ---------------- Tour d'enchères ---------------- */
async function bettingRound(start) {
  const acted = new Set();
  let i = start;
  for (let guard = 0; guard < 400; guard++) {
    if (inHand().length <= 1) return;
    const canAct = S.players.filter(p => inHandP(p) && !p.allIn);
    if (canAct.every(p => acted.has(p.idx) && p.bet === S.currentBet)) return;
    const p = S.players[i];
    if (inHandP(p) && !p.allIn && (!acted.has(i) || p.bet < S.currentBet)) {
      if (canAct.length === 1 && p.bet >= S.currentBet) acted.add(i); // seul à pouvoir parler, rien à payer
      else {
        S.turn = i; render();
        let a;
        const ctx = ctxFor(p);
        // En jeu automatique, Thomas est joué par l'IA et ses coups ne sont ni coachés ni observés
        let byAI = !p.hero || S.auto;
        if (byAI) { await sleep((550 + Math.random() * 650) * heroSlow()); a = AI.decide(ctx, p); }
        else {
          a = await heroTurn(p);
          if (a.type === 'auto') { byAI = true; a = AI.decide(ctx, p); } // jeu auto activé pendant que Thomas réfléchissait
        }
        a = normalize(p, a);
        if (!byAI) { S.decisions.push({ ctx, act: a }); S.sinceHero = []; AI.observe(ctx, a, S.handNo); }
        const before = p.bet;
        if (applyAction(p, a)) acted.clear();
        acted.add(i);
        S.turn = -1;
        await chipsToBet(p, p.bet - before);
        render();
        await sleep(180 * heroSlow());
      }
    }
    i = (i + 1) % 4;
  }
}

/* ---------------- Déroulé d'une main ---------------- */
async function dealBoard(n, label) {
  S.deck.pop(); // carte brûlée
  say(label, 1400);
  await sleep(350 * heroSlow());
  const start = S.board.length, cards = Array.from({ length: n }, () => S.deck.pop()), shown = [];
  const flights = cards.map((c, k) => sleep(k * 150).then(() => flyCard($('#board').querySelectorAll('.slot')[start + k])).then(() => {
    shown[k] = c;
    while (S.board.length - start < n && shown[S.board.length - start] !== undefined) S.board.push(shown[S.board.length - start]);
    render();
  }));
  await Promise.all(flights);
  log(`— ${label} : ${S.board.map(c => (RANKS[c >> 2] === 'T' ? '10' : RANKS[c >> 2]) + SUIT_SYM[c & 3]).join(' ')}`);
}

function revealAll() {
  inHand().forEach(p => { if (!p.hero) p.reveal = true; });
  render();
}

async function playHand() {
  S.handNo++;
  const lvl = Math.min(LEVELS.length - 1, Math.floor((S.handNo - 1) / HANDS_PER_LEVEL));
  const raised = LEVELS[lvl][1] !== BB;
  [SB, BB] = LEVELS[lvl];
  S.deck = newDeck(); S.board = []; S.pot = 0; S.currentBet = 0; S.minRaise = BB; S.preRaises = 0;
  S.handAggr = new Set(); S.decisions = []; S.winCards = null; S.preAggr = -1; S.sinceHero = [];
  S.players.forEach(p => Object.assign(p, { hole: [], folded: p.out, allIn: false, bet: 0, contrib: 0, tag: '', tagCls: '', shown: 0, reveal: false, handName: '', win: false, winCards: null, betFlying: 0 }));
  S.heroStart = S.players[0].stack;
  S.dealer = nextActive(S.dealer);

  const n = active().length;
  const sbI = n === 2 ? S.dealer : nextActive(S.dealer), bbI = nextActive(sbI);
  // Noms de position
  const order = []; for (let i = S.dealer, k = 0; k < n; k++, i = nextActive(i)) order.push(i);
  const names = n === 2 ? ['BTN', 'BB'] : n === 3 ? ['BTN', 'SB', 'BB'] : ['BTN', 'SB', 'BB', 'UTG'];
  order.forEach((idx, k) => { S.players[idx].pos = names[k]; });
  if (n === 2) S.players[S.dealer].pos = 'BTN';

  render();
  const hc = $('#handCounter');
  hc.classList.remove('hidden'); hc.querySelector('b').textContent = S.handNo;
  hc.classList.remove('bump'); void hc.offsetWidth; hc.classList.add('bump');
  log(`<b>Main #${S.handNo}</b> — bouton : ${S.players[S.dealer].name}`);
  if (raised) { say(`Les blindes montent : ${SB} / ${BB}`, 2200); log(`<b>Blindes : ${SB} / ${BB}</b>`); await sleep(1400); }
  await sleep(500);

  // Blindes
  S.street = 'preflop';
  putChips(S.players[sbI], SB); S.players[sbI].tag = 'Petite blinde ' + fmt(S.players[sbI].bet); S.players[sbI].tagCls = 'call';
  putChips(S.players[bbI], BB); S.players[bbI].tag = 'Grosse blinde ' + fmt(S.players[bbI].bet); S.players[bbI].tagCls = 'call';
  S.currentBet = Math.max(S.players[sbI].bet, S.players[bbI].bet, BB);
  [[sbI, 'petite'], [bbI, 'grosse']].forEach(([i, w]) => { if (!S.players[i].hero) S.sinceHero.push(`${S.players[i].name} paie la ${w} blinde (${fmt(S.players[i].bet)})`); });
  say('Blindes, s\'il vous plaît', 1200);
  await Promise.all([chipsToBet(S.players[sbI], S.players[sbI].bet), sleep(120).then(() => chipsToBet(S.players[bbI], S.players[bbI].bet))]);
  await sleep(250);

  // Distribution : 2 tours en partant de la petite blinde ; les cartes s'enchaînent sans attendre l'atterrissage.
  const flights = [];
  for (let k = 0; k < 2; k++) {
    for (let j = 0, i = sbI; j < n; j++, i = nextActive(i)) {
      const p = S.players[i], kk = k;
      p.hole.push(S.deck.pop());
      flights.push(flyCard($('#seat' + i).querySelectorAll('.slot')[k]).then(() => { p.shown = Math.max(p.shown, kk + 1); render(); }));
      await sleep(130);
    }
  }
  await Promise.all(flights);
  S.players.forEach(p => { if (p.tag.startsWith('Petite blinde') || p.tag.startsWith('Grosse blinde')) p.tag = ''; });

  await bettingRound(nextActive(bbI));

  const streets = [['flop', 3, 'Le flop'], ['turn', 1, 'La turn'], ['river', 1, 'La river']];
  for (const [st, cnt, label] of streets) {
    await collectBets();
    if (inHand().length <= 1) break;
    const canAct = inHand().filter(p => !p.allIn).length;
    if (canAct < 2) revealAll();
    S.street = st; S.currentBet = 0; S.minRaise = BB;
    S.players.forEach(p => { if (!p.folded && p.tag && !p.allIn) p.tag = ''; });
    await dealBoard(cnt, label);
    if (canAct >= 2) await bettingRound(nextActive(S.dealer));
  }
  await collectBets();
  await showdown();
}

async function showdown() {
  const cont = inHand();
  const won = new Array(4).fill(0);
  S.turn = -1;
  if (cont.length === 1) {
    won[cont[0].idx] = S.pot;
    say(`${cont[0].name} remporte ${fmt(S.pot)}`);
  } else {
    revealAll();
    await sleep(600);
    const score = {};
    cont.forEach(p => { score[p.idx] = eval7([...p.hole, ...S.board]); p.handName = handDesc(score[p.idx]); });
    render();
    // Pots annexes
    const levels = [...new Set(S.players.filter(p => p.contrib > 0).map(p => p.contrib))].sort((a, b) => a - b);
    let prev = 0;
    for (const L of levels) {
      const amt = S.players.reduce((s, p) => s + Math.max(0, Math.min(p.contrib, L) - prev), 0);
      let elig = cont.filter(p => p.contrib >= L);
      if (!elig.length) elig = cont;
      const best = Math.max(...elig.map(p => score[p.idx]));
      const winners = elig.filter(p => score[p.idx] === best);
      const share = Math.floor(amt / winners.length / 10) * 10;
      winners.forEach((w, k) => { won[w.idx] += share + (k === 0 ? amt - share * winners.length : 0); });
      prev = L;
    }
    const top = S.players.filter(p => won[p.idx] > 0);
    say(top.map(p => p.name).join(' & ') + ' gagne' + (top.length > 1 ? 'nt' : '') + ' avec ' + top[0].handName, 2600);
  }
  // Distribution des gains
  const winners = S.players.filter(p => won[p.idx] > 0);
  S.potFlying = S.pot; render(); // le pot part vers le(s) gagnant(s)
  await Promise.all(winners.map((p, k) => sleep(k * 90).then(() => flyChips(POT_POS, { x: STACKS[p.idx].cx, y: STACKS[p.idx].cy }, won[p.idx]))));
  S.potFlying = 0;
  winners.forEach(p => {
    sparkle(STACKS[p.idx].cx, STACKS[p.idx].cy - 10, 16);
    p.stack += won[p.idx]; p.win = true; p.tag = '+' + fmt(won[p.idx]); p.tagCls = 'win';
    log(`<b style="color:${p.color}">${p.name}</b> gagne ${fmt(won[p.idx])}${p.handName ? ' (' + p.handName + ')' : ''}`);
  });
  S.pot = 0;
  if (won[0] > 0) Sound.win(); else Sound.chip();
  render();

  coachReport(won);

  S.players.forEach(p => { if (!p.out && p.stack === 0) { p.out = true; log(`<b>${p.name}</b> est éliminé(e)`); } });
  render();
}

/* ---------------- Coach ---------------- */
function coachReport(won) {
  const hero = S.players[0];
  const delta = hero.stack - S.heroStart;
  stats.hands++;
  const el = document.createElement('div');
  el.className = 'msg coach';
  const deltaHTML = `<span class="delta ${delta >= 0 ? 'pos' : 'neg'}">${delta >= 0 ? '+' : ''}${fmt(delta)}</span>`;
  const meta = `<span>Ta main : ${holeHTML(hero.hole)}</span><span>Position : ${hero.pos} · Blindes ${SB}/${BB}</span>${S.board.length ? `<span>Tableau : ${cardsHTML(S.board)}</span>` : ''}`;
  let body;
  if (!S.decisions.length) {
    body = `<div class="summary"><span class="pill">Aucune décision à prendre sur cette main</span></div>`;
  } else {
    const rep = Coach.analyzeHand(S.decisions);
    stats.decisions += rep.items.length; stats.good += rep.goods; stats.ok += rep.oks; stats.errors += rep.errors;
    stats.items.push(...rep.items);
    bumpTally(rep.items);
    const plural = (n, w) => `${n} ${w}${n > 1 ? 's' : ''}`;
    body = `<div class="summary">
      <span class="pill ${rep.errors ? 'mistake' : 'good'}">${rep.errors ? plural(rep.errors, 'erreur') : 'Aucune erreur'}</span>
      ${rep.oks ? `<span class="pill ok">${plural(rep.oks, 'imprécision')}</span>` : ''}
      ${rep.goods ? `<span class="pill good">${plural(rep.goods, 'bonne décision')}</span>` : ''}</div>`;
    const VERDICT = { good: '✔ Bon', ok: '≈ Imprécision', mistake: '✖ Erreur', blunder: '‼ Grosse erreur' };
    body += rep.items.map((it, n) => `<div class="dec ${it.verdict}">
      <div class="dt"><span class="step">Étape ${n + 1} · ${Coach.STREET_FR[it.street]}</span><span class="vlabel ${it.verdict}">${VERDICT[it.verdict]}</span><span class="concept">${it.concept}</span></div>
      ${it.board.length ? `<div class="ctxline">Tableau : ${cardsHTML(it.board)}</div>` : ''}
      ${it.before.length ? `<div class="ctxline">Avant toi : ${it.before.join(' · ')}</div>` : ''}
      <div class="ctxline">Pot ${fmt(it.pot)}${it.toCall > 0 ? ` · à suivre ${fmt(it.toCall)}` : ' · rien à payer'}</div>
      <div class="did">${it.did}</div>
      <div class="why">${it.why}</div>
      ${it.verdict !== 'good' ? `<div class="should"><b>À faire :</b> ${it.should}</div>` : ''}</div>`).join('');
  }
  // Mains montrées par les adversaires
  const shown = S.players.filter(p => !p.hero && p.reveal);
  if (shown.length) body += `<div class="showdown">Abattage : ${shown.map(p => `<span>${p.name} : ${cardsHTML(p.hole)}${p.handName ? ' · ' + p.handName : ''}</span>`).join('')}</div>`;
  el.innerHTML = `<div class="msg-head"><b>Main #${S.handNo}</b>${deltaHTML}</div><div class="meta">${meta}</div><div class="msg-body">${body}</div>`;
  $('#cpMsgs').appendChild(el);

  const acc = stats.decisions ? Math.round(100 * (stats.good + stats.ok * 0.5) / stats.decisions) : 100;
  $('#cpStats').textContent = `${stats.hands} mains · ${stats.decisions} décisions · ${stats.errors} erreurs · précision ${acc} %`;
  // Fin de main : le panneau s'ouvre tout seul sur le bilan de cette main (clic à côté pour le fermer)
  if (S.auto) return; // pas d'ouverture du coach pendant le jeu automatique
  toggleCoach(true);
  $('#cpMsgs').scrollTop = el.offsetTop - $('#cpMsgs').offsetTop - 8;
  Sound.notify();
}

// Compteur de décisions au-dessus du bouton Coach : chaque catégorie qui augmente rebondit et lâche un « +n »
const tally = { good: 0, ok: 0, mistake: 0, blunder: 0 };
function bumpTally(items) {
  const add = { good: 0, ok: 0, mistake: 0, blunder: 0 };
  items.forEach(it => add[it.verdict]++);
  Object.keys(add).filter(k => add[k]).forEach((k, i) => setTimeout(() => {
    tally[k] += add[k];
    const box = $('#tally .' + k);
    box.querySelector('b').textContent = tally[k];
    box.classList.remove('bump'); void box.offsetWidth; box.classList.add('bump');
    const f = document.createElement('em'); f.textContent = '+' + add[k];
    f.addEventListener('animationend', () => f.remove());
    box.appendChild(f);
  }, 450 + i * 260));
}

function toggleCoach(open = !$('#coachPanel').classList.contains('open')) {
  $('#coachPanel').classList.toggle('open', open);
  if (open) { $('#badge').classList.add('hidden'); $('#toast').classList.remove('show'); }
}
$('#coachBtn').onclick = () => toggleCoach();
$('#cpClose').onclick = () => toggleCoach(false);
$('#toast').onclick = () => toggleCoach(true);
// Clic n'importe où hors du panneau (et hors du bouton coach) = fermer
document.addEventListener('pointerdown', e => {
  if ($('#coachPanel').classList.contains('open') && !e.target.closest('#coachPanel, #coachBtn, #toast')) toggleCoach(false);
});

/* ---------------- Boucle de jeu ---------------- */
function waitNext() {
  $('#btnNext').classList.remove('hidden');
  const p = new Promise(res => { waitNext.res = () => { waitNext.res = null; $('#btnNext').classList.add('hidden'); res(); }; });
  if (S.auto) autoNext();
  return p;
}
$('#btnNext').onclick = () => waitNext.res && waitNext.res();
// Jeu automatique : la main suivante part toute seule après une courte pause (sauf bilan ouvert)
function autoNext() {
  setTimeout(() => { if (!S.auto || !waitNext.res) return; if (S.paused) return autoNext(); waitNext.res(); }, 2200);
}
$('#autoBtn').onclick = () => {
  S.auto = !S.auto;
  $('#autoBtn').classList.toggle('on', S.auto);
  $('#autoBtn').textContent = S.auto ? 'Jeu automatique : ON' : 'Jeu automatique';
  if (S.auto) {
    toggleCoach(false);
    if (heroResolve) heroResolve({ type: 'auto' });
    if (waitNext.res) autoNext();
  }
};

// Bilan global : résultat, précision, erreurs les plus fréquentes et comment les corriger.
function showRecap(title, over) {
  S.paused = !over;
  const sum = Coach.summarize(stats.items);
  const delta = S.players.length ? S.players[0].stack - AI.LEVELS[AI.level].stack : 0;
  const weak = sum.weak.length
    ? sum.weak.map((w, i) => `<div class="rc-item">
        <div class="rc-rank">${i + 1}</div>
        <div><div class="rc-name">${w.concept} <span class="rc-count">${w.errors ? `${w.errors} erreur${w.errors > 1 ? 's' : ''}` : 'imprécisions'} sur ${w.total} coup${w.total > 1 ? 's' : ''}</span></div>
        <div class="rc-fix">👉 ${w.fix}</div></div></div>`).join('')
    : `<p class="rc-empty">${sum.decisions ? 'Aucune erreur récurrente. Continue comme ça !' : "Pas encore assez de décisions pour un bilan : joue quelques mains."}</p>`;
  const strong = sum.strong.length ? `<h3>Tes points forts</h3><div class="rc-strong">${sum.strong.map(s => `<span class="pill good">✔ ${s.concept}</span>`).join('')}</div>` : '';
  $('#recapBody').innerHTML = `
    <h1>${title}</h1>
    <div class="rc-stats">
      <div><b>${S.handNo}</b><span>mains</span></div>
      <div><b class="${delta >= 0 ? 'pos' : 'neg'}">${delta >= 0 ? '+' : ''}${fmt(delta)}</b><span>jetons</span></div>
      <div><b>${sum.precision} %</b><span>précision</span></div>
      <div><b>${sum.errors}</b><span>erreurs</span></div>
    </div>
    <h3>À corriger en priorité</h3>${weak}${strong}`;
  $('#recapResume').classList.toggle('hidden', over);
  $('#recapModal').classList.remove('hidden');
}
function endGame(title) { showRecap(title, true); }
$('#endBtn').onclick = () => { if (S.players.length) showRecap('Bilan de ta partie', false); };
$('#recapResume').onclick = () => { $('#recapModal').classList.add('hidden'); S.paused = false; };
$('#recapNew').onclick = () => location.reload();

async function gameLoop() {
  for (;;) {
    await playHand();
    if (S.players[0].out) return endGame('Éliminé — ton bilan');
    if (active().length === 1) return endGame('Victoire — ton bilan');
    await waitNext();
    S.players.forEach(p => { p.reveal = false; p.handName = ''; p.win = false; p.tag = ''; p.shown = 0; p.winCards = null; });
    S.board = []; render();
    await sleep(250);
  }
}

document.addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT' && e.target.type !== 'range') return;
  const k = e.key.toLowerCase();
  if (k === 'tab') { e.preventDefault(); toggleCoach(); return; }
  if (k === 'm') { $('#musicBtn').click(); return; }
  if (k === 'n') { Sound.nextTrack(); return; }
  if (k === ' ' && waitNext.res) { e.preventDefault(); waitNext.res(); return; }
  if (!heroResolve) return;
  if (k === 'f') $('#btnFold').click();
  else if (k === 'c') $('#btnCall').click();
  else if (k === 'r') $('#btnRaise').click();
});

$('#musicBtn').onclick = () => { const on = Sound.toggleMusic(); $('#musicBtn').textContent = 'Musique : ' + (on ? 'ON' : 'OFF'); };
$('#vol').oninput = e => Sound.setVolume(+e.target.value);
$('#nextTrackBtn').onclick = () => Sound.nextTrack();
Sound.onTrack(name => { $('#trackName').textContent = '♪ ' + name; });
window.addEventListener('resize', fitStage);

const personas = makePersonas();
$('#introOpps').innerHTML = personas.slice(1).map(p => `<div><span class="mini-av" style="background:${p.color}">${People.avatar(p)}</span><b>${p.name}</b></div>`).join('');

// Difficulté : Normal par défaut, dernier choix retenu sur ce poste
let level = 'normal';
try { level = localStorage.getItem('pc.level') || 'normal'; } catch (e) { /* stockage indisponible */ }
function pickLevel(l) {
  if (!AI.LEVELS[l]) l = 'normal';
  level = l;
  document.querySelectorAll('#levels button').forEach(b => b.classList.toggle('on', b.dataset.level === l));
  $('#introStack').textContent = fmt(AI.LEVELS[l].stack);
}
document.querySelectorAll('#levels button').forEach(b => b.onclick = () => pickLevel(b.dataset.level));
pickLevel(level);

$('#startBtn').onclick = () => {
  if (S.players.length) return; // une seule partie à la fois
  AI.setLevel(level);
  try { localStorage.setItem('pc.level', level); } catch (e) { /* stockage indisponible */ }
  $('#intro').classList.add('hidden');
  Sound.resume();
  S.players = personas.map((p, i) => ({ ...p, idx: i, stack: AI.LEVELS[level].stack, hole: [], out: false, folded: false, bet: 0, contrib: 0, shown: 0, tag: '' }));
  S.dealer = Math.floor(Math.random() * 4);
  buildSeats();
  say('Bienvenue à la table !', 1600);
  gameLoop();
};
fitStage();
// Musique dès l'ouverture (le lanceur autorise la lecture automatique) ; dans un navigateur qui la bloque,
// elle démarre au premier clic ou à la première touche.
Sound.resume();
['pointerdown', 'keydown'].forEach(ev => window.addEventListener(ev, () => Sound.resume(), { once: true }));
