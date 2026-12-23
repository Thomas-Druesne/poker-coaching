'use strict';
// Faces de cartes « mignonnes » en SVG : coins arrondis, enseignes dodues et brillantes, index en police ronde,
// figures (Valet, Dame, Roi) à double tête sur fond pastel. Toutes les faces sont générées une fois dans un sprite <symbol>.
const Cards = (() => {
  const RED = '#e2425f', BLACK = '#2c2a4a';
  const GOLD = '#f0b93a';
  const FONT = "Fredoka, Nunito, 'Arial Rounded MT Bold', 'Segoe UI', sans-serif";
  // Enseignes dodues dessinées dans une boîte d'environ -40..40, avec un reflet blanc (aspect bonbon)
  const shine = (x, y, a) => `<ellipse cx="${x}" cy="${y}" rx="8" ry="4.5" transform="rotate(${a} ${x} ${y})" fill="#fff" opacity=".42"/>`;
  const SUIT_PATHS = [
    // pique
    '<path d="M0,-38 C10,-26 40,-12 40,8 C40,24 26,30 14,26 C9,24 5,20 3,16 C4,26 8,32 14,36 Q15,39 11,39 L-11,39 Q-15,39 -14,36 C-8,32 -4,26 -3,16 C-5,20 -9,24 -14,26 C-26,30 -40,24 -40,8 C-40,-12 -10,-26 0,-38Z"/>' + shine(-18, -2, -40),
    // cœur
    '<path d="M0,36 C-10,26 -40,10 -40,-12 C-40,-30 -24,-38 -12,-36 C-5,-35 -1,-30 0,-24 C1,-30 5,-35 12,-36 C24,-38 40,-30 40,-12 C40,10 10,26 0,36Z"/>' + shine(-20, -20, -35),
    // carreau
    '<path d="M0,-38 Q4,-38 8,-32 L28,-5 Q32,0 28,5 L8,32 Q4,38 0,38 Q-4,38 -8,32 L-28,5 Q-32,0 -28,-5 L-8,-32 Q-4,-38 0,-38Z"/>' + shine(-10, -14, -55),
    // trèfle
    '<g><circle cx="0" cy="-17" r="16"/><circle cx="-18" cy="7" r="16"/><circle cx="18" cy="7" r="16"/><circle cx="0" cy="3" r="9"/>' +
      '<path d="M-3,6 C-4,22 -8,31 -13,36 Q-14,39 -10,39 L10,39 Q14,39 13,36 C8,31 4,22 3,6Z"/></g>' + shine(-6, -24, -30),
  ];
  const colorOf = s => (s === 1 || s === 2 ? RED : BLACK);
  const pip = (s, x, y, k, flip = false) =>
    `<use href="#suit${s}" transform="translate(${x} ${y}) scale(${k})${flip ? ' rotate(180)' : ''}"/>`;

  // Positions classiques (x, y, retournée ?) dans une carte 100x140
  const L = 30, M = 50, R = 70, T = 26, B = 114;
  const LAYOUT = {
    2: [[M, T], [M, B, 1]],
    3: [[M, T], [M, 70], [M, B, 1]],
    4: [[L, T], [R, T], [L, B, 1], [R, B, 1]],
    5: [[L, T], [R, T], [M, 70], [L, B, 1], [R, B, 1]],
    6: [[L, T], [R, T], [L, 70], [R, 70], [L, B, 1], [R, B, 1]],
    7: [[L, T], [R, T], [M, 48], [L, 70], [R, 70], [L, B, 1], [R, B, 1]],
    8: [[L, T], [R, T], [M, 48], [L, 70], [R, 70], [M, 92, 1], [L, B, 1], [R, B, 1]],
    9: [[L, T], [R, T], [L, 55], [R, 55], [M, 70], [L, 85, 1], [R, 85, 1], [L, B, 1], [R, B, 1]],
    10: [[L, T], [R, T], [M, 41], [L, 55], [R, 55], [L, 85, 1], [R, 85, 1], [M, 99, 1], [L, B, 1], [R, B, 1]],
  };

  // Moitié haute d'une figure, illustration « flat » aux formes rondes, dessinée dans une boîte locale 60x54
  // (placée en 20..80 x 16..70), puis copiée retournée pour la double tête.
  const SKIN = '#f9dcc6', SHADE = '#efc0a3', INK = '#3a3350';
  function figureHalf(rank, s) {
    const red = s === 1 || s === 2;
    const robe = red ? '#e85d75' : '#4f72d8', trim = red ? '#4f72d8' : '#e85d75', robeDark = red ? '#c94660' : '#3b5bbd';
    const hair = rank === 11 ? '#eceaf3' : rank === 10 ? '#eba94c' : '#7a4a2a';
    const round = 'stroke-linecap="round" stroke-linejoin="round"';
    let back = '', front = '', props = '';
    if (rank === 10) back = `<path d="M16.5 50 C13.5 34 15 12 30 12 C45 12 46.5 34 43.5 50 Q30 46 16.5 50Z" fill="${hair}"/>`;
    const body = `
      <circle cx="30" cy="24" r="18" fill="#fff" opacity=".55"/>
      ${back}
      <path d="M4 54 C4 43 15 37 30 37 C45 37 56 43 56 54Z" fill="${robe}"/>
      <path d="M4 54 C4 47 8 42 14 39.5 C11 44 10 49 11 54Z" fill="${robeDark}"/>
      ${[[12, 48], [17, 44.5], [43, 44.5], [48, 48], [46, 52.5], [14, 52.5]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.3" fill="#fff" opacity=".4"/>`).join('')}
      <path d="M23 38 L30 49 L37 38 Q30 40.5 23 38Z" fill="#fff8ee"/>
      <path d="M21.5 38.3 L30 50.5 L38.5 38.3" stroke="${GOLD}" stroke-width="2.4" fill="none" ${round}/>
      <rect x="26.5" y="29" width="7" height="9.5" rx="3.2" fill="${SHADE}"/>
      <circle cx="21" cy="25" r="2.3" fill="${SHADE}"/><circle cx="39" cy="25" r="2.3" fill="${SHADE}"/>
      <ellipse cx="30" cy="24" rx="9" ry="10" fill="${SKIN}"/>
      <ellipse cx="26.6" cy="24.6" rx="1.05" ry="1.4" fill="${INK}"/><ellipse cx="33.4" cy="24.6" rx="1.05" ry="1.4" fill="${INK}"/>
      <path d="M25 21.6 Q26.6 20.6 28.2 21.4 M31.8 21.4 Q33.4 20.6 35 21.6" stroke="${rank === 11 ? '#b9b4c6' : hair}" stroke-width=".9" fill="none" ${round}/>
      <path d="M30 25.6 Q29.2 28 30.7 28.3" stroke="${SHADE}" stroke-width=".9" fill="none" ${round}/>
      <path d="M27.8 30.6 Q30 32.1 32.2 30.6" stroke="${rank === 10 ? '#d6587a' : '#c46060'}" stroke-width="1" fill="none" ${round}/>`;
    if (rank === 11) { // Roi : cheveux et barbe blancs, couronne à pointes rondes, col d'hermine, sceptre
      front = `<path d="M20.5 24 Q20 14.5 30 14.5 Q40 14.5 39.5 24 Q38 19 30 19 Q22 19 20.5 24Z" fill="${hair}"/>
        <path d="M21 25 Q21.5 37.5 30 39.5 Q38.5 37.5 39 25 Q37 30.5 33.5 31.2 Q30 30 26.5 31.2 Q23 30.5 21 25Z" fill="${hair}"/>
        <path d="M25 30.4 Q27.5 28.3 30 29.6 Q32.5 28.3 35 30.4 Q32.5 31.6 30 30.6 Q27.5 31.6 25 30.4Z" fill="#dcd8e6"/>
        <path d="M8 46.5 Q30 33 52 46.5" stroke="#fff" stroke-width="4.2" fill="none" ${round}/>
        ${[[13, 43.2], [21, 39.6], [39, 39.6], [47, 43.2]].map(([x, y]) => `<path d="M${x} ${y - 1} v2" stroke="${INK}" stroke-width="1" ${round}/>`).join('')}
        <path d="M19.5 17 L19.5 8 Q19.5 6.4 21 7.4 L25 10.6 L28.8 4.4 Q30 2.7 31.2 4.4 L35 10.6 L39 7.4 Q40.5 6.4 40.5 8 L40.5 17 Q30 19 19.5 17Z" fill="${GOLD}" stroke="#d99a1e" stroke-width=".8" ${round}/>
        <circle cx="19.5" cy="6.6" r="1.4" fill="${GOLD}"/><circle cx="30" cy="3" r="1.5" fill="${GOLD}"/><circle cx="40.5" cy="6.6" r="1.4" fill="${GOLD}"/>
        <circle cx="30" cy="13.4" r="1.9" fill="${trim}"/><circle cx="24" cy="14.4" r="1.1" fill="#fff"/><circle cx="36" cy="14.4" r="1.1" fill="#fff"/>`;
      props = `<path d="M51 54 L51 19" stroke="${GOLD}" stroke-width="2.2" ${round}/><circle cx="51" cy="15.5" r="3.3" fill="${trim}" stroke="${GOLD}" stroke-width="1.1"/><circle cx="50" cy="14.5" r=".9" fill="#fff" opacity=".7"/>`;
    } else if (rank === 10) { // Dame : longs cheveux, frange, diadème, collier, fleur
      front = `<path d="M20.8 25 Q21 13.5 30 13.5 Q39 13.5 39.2 25 Q36.5 17.5 31 18.6 Q26 16.6 20.8 25Z" fill="${hair}"/>
        <path d="M23 14.6 Q30 9.6 37 14.6" stroke="${GOLD}" stroke-width="2" fill="none" ${round}/>
        <path d="M30 8.2 l1.9 2.7 -1.9 2.7 -1.9 -2.7Z" fill="${trim}"/>
        <circle cx="21" cy="29.5" r="1.2" fill="${GOLD}"/><circle cx="39" cy="29.5" r="1.2" fill="${GOLD}"/>
        <path d="M24.5 37.3 Q30 42 35.5 37.3" stroke="${GOLD}" stroke-width="1" fill="none" ${round}/><circle cx="30" cy="40.4" r="1.3" fill="#fff"/>`;
      props = `<path d="M10 54 Q9 47 10.5 40" stroke="#4caf7a" stroke-width="1.6" fill="none" ${round}/><path d="M10 47 Q6 45 5.5 42 Q9 42.5 10 46Z" fill="#4caf7a"/>
        ${[0, 72, 144, 216, 288].map(a => `<circle cx="${(10.5 + 2.6 * Math.cos((a - 90) * Math.PI / 180)).toFixed(2)}" cy="${(37.5 + 2.6 * Math.sin((a - 90) * Math.PI / 180)).toFixed(2)}" r="2.2" fill="${trim}"/>`).join('')}<circle cx="10.5" cy="37.5" r="1.5" fill="${GOLD}"/>`;
    } else { // Valet : cheveux bruns, béret à plume, épée
      front = `<path d="M20.8 25 Q19.5 13.5 30 13.5 Q40.5 13.5 39.2 25 Q38 20 34 19 Q30 21 26 19 Q22 20 20.8 25Z" fill="${hair}"/>
        <circle cx="21.2" cy="28.4" r="2.4" fill="${hair}"/><circle cx="38.8" cy="28.4" r="2.4" fill="${hair}"/>
        <path d="M18.5 16 Q19 7.5 31 7.5 Q43 7.5 43.5 16 Q31 18.6 18.5 16Z" fill="${trim}"/>
        <path d="M19 15.6 Q31 18.2 43 15.6" stroke="${GOLD}" stroke-width="1.6" fill="none" ${round}/>
        <path d="M38 10.5 C44 2.5 52 1.5 54.5 3.4 C50.5 4.4 45.5 8.4 41.2 12.4Z" fill="#fff" stroke="#e6ded2" stroke-width=".5"/>`;
      props = `<path d="M9 45 L9 18" stroke="#cfd7e2" stroke-width="2.6" ${round}/><path d="M9 45 L9 18" stroke="#fff" stroke-width=".8" opacity=".7" ${round}/>
        <path d="M5 46.5 H13" stroke="${GOLD}" stroke-width="2.2" ${round}/><path d="M9 47 V54" stroke="#8a5a30" stroke-width="2.4" ${round}/>`;
    }
    return `<g transform="translate(20 16)">${body}${front}${props}</g>`;
  }

  function face(c) {
    const r = c >> 2, s = c & 3, col = colorOf(s);
    const label = { 8: '10', 9: 'V', 10: 'D', 11: 'R' }[r] || RANKS[r]; // index à la française
    const idx = `<text x="9" y="19" text-anchor="middle" font-family="${FONT}" font-weight="600" font-size="${label === '10' ? 15 : 18}" letter-spacing="-.5">${label}</text>${pip(s, 9, 29, 0.17)}`;
    let body = '';
    if (r <= 8) {
      (LAYOUT[r + 2] || []).forEach(([x, y, f]) => { body += pip(s, x, y, 0.21, !!f); });
    } else if (r === 12) {
      body = `<circle cx="50" cy="70" r="31" opacity=".08"/>` + pip(s, 50, 70, 0.52);
    } else {
      const half = figureHalf(r, s);
      body = 
        `<clipPath id="fc${c}"><rect x="20" y="16" width="60" height="54" rx="10"/></clipPath>` +
        `<g clip-path="url(#fc${c})">${half}</g><g clip-path="url(#fc${c})" transform="rotate(180 50 70)">${half}</g>` +
        `<path d="M24 70 H76" stroke="${col}" stroke-width=".8" stroke-dasharray="2 2"/>` +
        `<g fill="${col}">${pip(s, 26, 23, 0.11)}${pip(s, 74, 117, 0.11, true)}</g>`;
    }
    return `<symbol id="card${c}" viewBox="0 0 100 140">
      <rect x="0" y="0" width="100" height="140" rx="11" fill="url(#cardBg)"/>
      <g fill="${col}">${idx}<g transform="rotate(180 50 70)">${idx}</g>${body}</g></symbol>`;
  }

  function init() {
    // <g> (pas <symbol>) pour garder les enseignes centrées sur l'origine.
    const defs = SUIT_PATHS.map((p, i) => `<g id="suit${i}">${p}</g>`).join('') +
      '<linearGradient id="cardBg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fffdf7"/><stop offset="1" stop-color="#fff1df"/></linearGradient>';
    let faces = '';
    for (let c = 0; c < 52; c++) faces += face(c);
    const sprite = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    sprite.setAttribute('width', '0'); sprite.setAttribute('height', '0');
    sprite.style.position = 'absolute';
    sprite.innerHTML = `<defs>${defs}</defs>${faces}`;
    document.body.prepend(sprite);
  }

  const html = (c, extra = '') => `<div class="card ${extra}"><svg viewBox="0 0 100 140"><use href="#card${c}"/></svg></div>`;
  return { init, html, colorOf };
})();
