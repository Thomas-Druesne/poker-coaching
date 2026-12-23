'use strict';
// Joueurs humains : 150 portraits SVG (75 femmes, 75 hommes) et 500 prénoms (250 + 250), tirés au sort à chaque partie.
// Un portrait = une fiche (peau, coiffure, couleur, visage, barbe, lunettes, tenue) dessinée dans une boîte 100x100.
// Les fiches sont générées avec une graine fixe : le portrait n° 12 est toujours la même personne.
const People = (() => {
  const NAMES = {
    f: `Adèle Agathe Agnès Aïcha Aïssatou Alba Alexandra Alice Alicia Aline Alix Amandine Amélie Amina Anaïs Anastasia Andréa Angela Angèle Anissa
      Anita Anna Annabelle Anne Annie Anouk Apolline Ariane Arlette Asma Assia Astrid Aude Audrey Aurélie Aurore Ava Awa Axelle Aya
      Barbara Béatrice Bérénice Bianca Blanche Brigitte Camélia Camille Candice Capucine Carine Carla Carmen Caroline Cassandra Catherine Cécile Célia Céline Chantal
      Charlène Charlotte Chiara Chloé Christelle Christine Cindy Claire Clara Clarisse Claudia Clémence Cléo Colette Constance Coralie Corinne Cynthia Daniela Daphné
      Déborah Delphine Diana Diane Dina Dora Doris Édith Elena Éléonore Elia Élisa Élise Ella Élodie Eloïse Elsa Emma Emmanuelle Erika
      Estelle Esther Eugénie Éva Ève Fanny Fanta Farah Fatima Fatou Faustine Flavie Fleur Flora Florence Françoise Frida Gabrielle Gaëlle Géraldine
      Gina Giulia Gloria Grace Hanna Hawa Hélène Héloïse Hina Hortense Ida Imane Inès Ingrid Irène Iris Isabelle Isaure Jade Jasmine
      Jeanne Jennifer Jessica Joana Joséphine Judith Julia Julie Juliette Justine Karima Karine Katia Kenza Khadija Laetitia Laura Laure Laurence Léa
      Leïla Léna Léonie Leslie Lila Lina Linda Lisa Lise Livia Lola Lou Louise Lucie Lucile Ludivine Luna Lydia Madeleine Maëlle
      Magali Maïa Malika Manon Margaux Margot Maria Mariam Marianne Marie Marina Marion Marlène Marta Martine Mathilde Maud Maya Mei Mélanie
      Mélissa Mila Mina Mireille Monica Morgane Muriel Myriam Nadia Naïma Naomi Natacha Nathalie Nina Noémie Nora Norma Océane Odile Olga
      Olivia Ondine Paloma Pauline Pénélope Perrine Priya Rachel Rania Rebecca Rita Romane Rosa Rose Roxane Sabrina Safia Salomé Samira Sandra
      Sarah Selma Simone Sofia Solène Sonia Sophie Tatiana Valérie Yasmine`,
    m: `Aaron Abdel Abel Adam Adel Adrien Ahmed Alain Alan Alban Albert Alessio Alexandre Alexis Alfred Ali Alphonse Amadou Amir Anatole
      Andréas Ange Anthony Antoine Antonio Aristide Armand Arnaud Arthur Aubin Auguste Aurélien Axel Aymeric Baptiste Basile Bastien Benjamin Benoît Bernard
      Bertrand Bilal Boris Boubacar Brahim Brice Bruno Carlos Cédric Célestin César Charles Christian Christophe Clément Clovis Colin Corentin Cyprien Cyril
      Damien Daniel Dario David Denis Diego Dimitri Djibril Dominique Donovan Dylan Édouard Eliott Élias Émile Émilien Enzo Éric Erwan Esteban
      Ethan Étienne Eugène Evan Fabien Fabio Fabrice Farid Félix Ferdinand Fernando Florent Florian Francis Franck François Frédéric Gabin Gabriel Gaël
      Gaétan Gaspard Gauthier Georges Gérald Gérard Germain Ghislain Gilles Giovanni Grégoire Grégory Guillaume Gustave Guy Habib Hadrien Hakim Hamza Hassan
      Hector Henri Hervé Hicham Hiro Honoré Hubert Hugo Ibrahim Idriss Ilan Ilyès Isaac Ismaël Issa Ivan Jacques Jamal James Jean
      Jérémie Jérémy Jérôme Joachim Joël Johan Jonas Jonathan Jordan Joris José Joseph Joshua Jules Julien Justin Kamel Karim Kenji Kevin
      Khalil Kylian Lamine Laurent Léandre Léo Léon Léonard Liam Lionel Loïc Lorenzo Louis Loup Luc Luca Lucas Lucien Ludovic Maël
      Malik Malo Mamadou Manuel Marc Marcel Marco Marcus Marius Martin Marvin Matéo Mathias Mathieu Mathis Matthias Maurice Max Maxence Maxime
      Mehdi Michel Miguel Milan Mohamed Moïse Moussa Nabil Nathan Nicolas Nils Noah Noé Noël Octave Olivier Omar Oscar Ousmane Pablo
      Pascal Patrick Paul Pedro Philippe Pierre Quentin Rachid Rafael Raphaël Raymond Régis Rémi René Ricardo Richard Robin Rodolphe Romain Sacha
      Samuel Sébastien Simon Stéphane Théo Tristan Valentin Victor Vincent Yanis`,
  };
  for (const g in NAMES) NAMES[g] = NAMES[g].split(/\s+/);

  /* ---------- Palettes ---------- */
  const SKINS = ['#fbe0d0', '#f6d2b8', '#efc3a0', '#e3b08a', '#d29b72', '#bd8259', '#a06a45', '#8a583d', '#744935', '#613f30'];
  const HAIRS = { black: '#211d20', ebony: '#35272a', brown: '#4c3226', chestnut: '#74482c', auburn: '#8f4526', ginger: '#c8692f',
    dkblond: '#a98046', blond: '#dcb466', platinum: '#ecdcb4', grey: '#8f9095', white: '#dcdcda', burgundy: '#7a2740', pink: '#d98aa0', blue: '#46688f' };
  const EYES = ['#4a2f1f', '#6b4526', '#7a6a34', '#4f7a55', '#4a7ba6', '#6d7f8c'];
  const CLOTHES = ['#2f4858', '#33658a', '#7a9e9f', '#b8574a', '#d99a4e', '#5b6c4f', '#6d597a', '#3d3a4b', '#a8b5a2', '#c9ada7', '#e8e1d5', '#8d6a4f', '#22577a', '#b56576'];
  const ROOMS = ['#8fb8d0', '#e0a890', '#a3c4a0', '#d3b56f', '#b7a2cf', '#7fbdb3', '#dc9fae', '#a9b4c4'];

  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const mix = (a, b, k) => '#' + hex(a).map((v, i) => Math.round(v + (hex(b)[i] - v) * k).toString(16).padStart(2, '0')).join('');
  const dark = (c, k) => mix(c, '#1a1020', k), light = (c, k) => mix(c, '#ffffff', k);
  const both = s => s + `<g transform="translate(100 0) scale(-1 1)">${s}</g>`;
  const P = (d, fill, more = '') => `<path d="${d}" fill="${fill}" ${more}/>`;
  const S = (d, col, w, more = '') => `<path d="${d}" stroke="${col}" stroke-width="${w}" fill="none" stroke-linecap="round" stroke-linejoin="round" ${more}/>`;
  const C = (x, y, r, fill) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}" fill="${fill}"/>`;
  // n boucles réparties sur un arc d'ellipse (angles en degrés, 270 = sommet du crâne)
  const curls = (cx, cy, rx, ry, a0, a1, n, r, fill) => Array.from({ length: n }, (_, i) => { const a = (a0 + (a1 - a0) * i / (n - 1)) * Math.PI / 180; return C(cx + rx * Math.cos(a), cy + ry * Math.sin(a), r, fill); }).join('');

  /* ---------- Coiffures : back = derrière la tête, side = mèches devant les épaules, front = sur le crâne ---------- */
  const OUT = 'M27 50 C23 25 34 11.5 50 11.5 C66 11.5 77 25 73 50', SHORT = 'M28 46 C25.5 25 35 15 50 15 C65 15 74.5 25 72 46';
  const CENTER = ' C71 42 68 37 62 34 C56 31 52 27 50 21 C48 27 44 31 38 34 C32 37 29 42 27 50Z';
  const SIDE = ' C71 41 69 36 65 33.5 C55 33.5 45 30 39 23 C37 31 31 36 27 50Z';
  const FRINGE = ' C71.5 46 70 43 69 41.5 Q50 45.5 31 41.5 C30 43 28.5 46 27 50Z';
  const SLICK = ' C71 40 65 30.5 50 30 C35 30.5 29 40 27 50Z';
  const CURTAIN = ' C70 46 66 43 62 38 C57 34 53 29 50 24 C47 29 43 34 38 38 C34 43 30 46 27 50Z';
  const CROP = ' C70.5 40 68 35.5 65 33.5 C58 31 42 31 35 33.5 C32 35.5 29.5 40 28 46Z';
  const LONG = 'M25 46 C20 8 80 8 75 46 C76 62 80 76 80 97 L20 97 C20 76 24 62 25 46Z';
  const LOCK = 'M28 40 C22 56 22 76 24 95 C30 97 36 92 35.5 82 C33 72 30.5 58 31.5 45Z';
  const WAVE = 'M28 40 C20 50 28 58 22 66 C16 75 26 82 20 91 C24 99 38 97 37 88 C34 82 39 76 34 69 C30 62 34 54 31.5 45Z';
  const shine = (h, d = 'M35 22 C40 17 47 15.5 54 16') => S(d, h.hl, 1.8, 'opacity=".55"');
  const plait = (x, h) => [48, 56, 64, 72, 80, 88].map((y, i) => `<ellipse cx="${x}" cy="${y}" rx="${5 - i * 0.35}" ry="5.2" fill="${i % 2 ? h.dk : h.c}"/>`).join('') + `<rect x="${x - 2.5}" y="90" width="5" height="3" rx="1" fill="${h.band}"/>`;
  const F = {
    long: h => ({ back: P(LONG, h.dk), side: both(P(LOCK, h.c)), front: P(OUT + CENTER, h.c) + shine(h) }),
    longFringe: h => ({ back: P(LONG, h.dk), side: both(P(LOCK, h.c)), front: P(OUT + FRINGE, h.c) + shine(h) }),
    wavy: h => ({ back: P(LONG, h.dk), side: both(P(WAVE, h.c)), front: P(OUT + SIDE, h.c) + shine(h, 'M46 17 C54 16 62 20 66 27') }),
    curtain: h => ({ back: P(LONG, h.dk), side: both(P(WAVE, h.c)), front: P(OUT + CURTAIN, h.c) + shine(h) }),
    curlyLong: h => ({ back: curls(50, 52, 29, 34, 130, 410, 17, 9, h.dk) + P(LONG, h.dk, 'transform="translate(5 5) scale(.9)"'), side: both(curls(27, 66, 4, 22, 100, 260, 6, 6.2, h.c)), front: P(OUT + SIDE, h.c) + curls(50, 30, 22, 16, 180, 360, 9, 6, h.c) + curls(48, 27, 14, 9, 200, 330, 4, 2.2, h.hl) }),
    bob: h => ({ back: P('M24 46 C20 8 80 8 76 46 L78 69 Q78 76 70 76 L30 76 Q22 76 22 69Z', h.dk), side: both(P('M28 40 C24 50 22 62 23 70 Q25 76 32 74 C33 64 31 54 31.5 45Z', h.c)), front: P(OUT + SIDE, h.c) + shine(h, 'M46 17 C54 16 62 20 66 27') }),
    bobFringe: h => ({ back: P('M24 46 C20 8 80 8 76 46 L78 69 Q78 76 70 76 L30 76 Q22 76 22 69Z', h.dk), side: both(P('M28 40 C24 50 22 62 23 70 Q25 76 32 74 C33 64 31 54 31.5 45Z', h.c)), front: P(OUT + FRINGE, h.c) + shine(h) }),
    pixie: h => ({ ears: 1, front: P('M27.5 50 C22 24 36 11 52 12 C68 13 77 27 72.5 48 C71 41 69.5 37 66 34.5 C54 40 40 41 32 40 C30 43 29 46 27.5 50Z', h.c) + shine(h, 'M38 20 C46 15.5 56 16 63 21') }),
    highPony: h => ({ ears: 1, back: P('M56 14 C84 0 95 28 87 62 C84 72 76 71 77.5 61 C80 42 76 27 58 24Z', h.dk), front: P(OUT + SLICK, h.c) + `<rect x="57" y="11" width="9" height="5" rx="2.5" fill="${h.band}" transform="rotate(24 61 13)"/>` + shine(h) }),
    lowPony: h => ({ ears: 1, side: P('M70 58 C80 64 82 80 76 97 C70 99 66 94 68 84 C70 76 69 68 65 63Z', h.c) + `<rect x="66" y="66" width="11" height="4" rx="2" fill="${h.band}"/>`, front: P(OUT + SIDE, h.c) + shine(h, 'M46 17 C54 16 62 20 66 27') }),
    topBun: h => ({ ears: 1, back: C(50, 9.5, 9, h.dk), front: P(OUT + SLICK, h.c) + S('M44 8 C46 4.5 53 4 56 7', h.hl, 1.5, 'opacity=".5"') + S('M43 14.5 Q50 17 57 14.5', h.band, 2.4) }),
    halfUp: h => ({ back: C(50, 9, 7.5, h.dk) + P(LONG, h.dk), side: both(P(LOCK, h.c)), front: P(OUT + SLICK, h.c) + shine(h) }),
    braids: h => ({ ears: 1, side: plait(25, h) + plait(75, h), front: P(OUT + CENTER, h.c) + S('M50 13 V21', h.dk, 1.2) }),
    sideBraid: h => ({ ears: 1, side: plait(74, h), front: P(OUT + SIDE, h.c) + shine(h, 'M46 17 C54 16 62 20 66 27') }),
    boxBraids: h => ({ tex: 1, back: P(LONG, h.dk), side: both([21, 26, 31].map((x, i) => S(`M${29 + i} 42 C${x} 56 ${x} 74 ${x + 1} 95`, i % 2 ? h.dk : h.c, 4.6)).join('')), front: P(OUT + CENTER, h.c) + both(S('M48 14 C38 18 32 26 30 40 M45 24 C38 28 33 34 31 44', h.dk, 1.1)) }),
    afro: h => ({ tex: 1, back: C(50, 36, 31, h.c) + curls(50, 37, 29, 28, 150, 390, 15, 7, h.c), front: P(OUT + SLICK, h.c) + curls(50, 33, 16, 5, 200, 340, 5, 5, h.c) + curls(46, 22, 16, 10, 190, 320, 5, 1.7, h.hl) }),
    puffs: h => ({ tex: 1, ears: 1, back: both(C(23, 21, 13, h.c) + curls(23, 21, 11, 11, 0, 330, 9, 4, h.c)), front: P(OUT + SLICK, h.c) + S('M50 12.5 V30', h.dk, 1.1) + both(S('M33 19 Q30 24 28 30', h.band, 2.4)) }),
    shortCurls: h => ({ ears: 1, back: curls(50, 40, 25, 24, 160, 380, 12, 7.5, h.dk), front: P(OUT + CROP.replace('28 46', '27 50'), h.c) + curls(50, 30, 21, 13, 185, 355, 9, 6.4, h.c) + curls(47, 24, 14, 7, 200, 330, 4, 2, h.hl) }),
    sideShave: h => ({ ears: 1, back: P('M50 12 C74 10 79 30 77 56 C78 72 80 84 78 96 L62 96 L60 40Z', h.dk), side: P(LOCK, h.c, 'transform="translate(100 0) scale(-1 1)"'), front: P(SHORT + CROP, h.c, 'opacity=".55"') + P('M36 20 C44 9 66 10 73 30 C74 38 74 44 73 50 C70 42 66 38 60 35 C50 32 42 28 36 20Z', h.c) + shine(h, 'M46 16.5 C54 15 62 19 66 26') }),
    hijab: h => ({ cover: 1, back: P('M22 50 C18 8 82 8 78 50 C79 66 88 78 90 98 L10 98 C12 78 21 66 22 50Z', h.cloth), front: `<path fill-rule="evenodd" d="M22 50 C18 8 82 8 78 50 C78 68 70 82 50 86 C30 82 22 68 22 50Z M50 25 C36 25 30.5 36 30.5 49 C30.5 62 38 73.5 50 73.5 C62 73.5 69.5 62 69.5 49 C69.5 36 64 25 50 25Z" fill="${h.cloth}"/>` + S('M30 72 C40 86 60 88 74 76 M27 34 C32 22 42 17 52 17', dark(h.cloth, 0.25), 1.5) }),
    headwrap: h => ({ tex: 1, ears: 1, cover: 1, front: P('M27 44 C22 18 34 6 52 6 C70 7 78 22 73 44 C66 34 58 31 50 31 C42 31 34 34 27 44Z', h.cloth) + P('M44 10 C40 0 52 -1 53 7 C58 -1 68 3 60 11Z', dark(h.cloth, 0.2)) + S('M31 34 C38 22 52 18 70 28 M34 24 C44 13 58 13 68 20', light(h.cloth, 0.35), 1.6) }),
  };
  const M = {
    buzz: h => ({ ears: 1, front: P('M29 44 C27 26 36 18 50 18 C64 18 73 26 71 44 C70 38 67 34 63 32 C56 30 44 30 37 32 C33 34 30 38 29 44Z', h.c, 'opacity=".72"') }),
    crew: h => ({ ears: 1, front: P(SHORT + CROP, h.c) + shine(h, 'M38 22 C43 18.5 51 18 58 19.5') }),
    sidePart: h => ({ ears: 1, front: P('M28 46 C24 25 34 13 50 12.5 C67 12 76 25 72 46 C71 40 69 36 65 33.5 C56 34 46 31 39 24 C37 31 31 36 28 46Z', h.c) + shine(h, 'M45 18 C53 15.5 62 19 67 26') }),
    pomp: h => ({ ears: 1, front: P(SHORT + CROP, h.dk) + P('M32 32 C26 14 42 4 60 7 C74 9 76 22 68 33 C58 28 44 27 32 32Z', h.c) + shine(h, 'M37 19 C42 12 52 10 61 12.5') }),
    slick: h => ({ ears: 1, front: P(SHORT + ' C70 38 64 29 50 28 C36 29 30 38 28 46Z', h.c) + S('M40 27.5 C41 22 44 18 48 16.5 M50 27 C51 22 53 19 56 17 M60 29 C62 25 64 23 65 21', h.hl, 1.2, 'opacity=".5"') }),
    quiff: h => ({ ears: 1, front: P(SHORT + CROP, h.dk) + P('M33 33 C30 22 34 14 42 15 C44 7 54 5 58 10 C66 7 74 16 67 34 C62 28 54 31 48 28 C43 32 38 29 33 33Z', h.c) + shine(h, 'M43 19 C47 13 53 12 57 14') }),
    messy: h => ({ ears: 1, front: P('M28 47 C22 40 22 30 26 27 C24 20 33 17 35 18 C38 9 47 11 50 12 C56 7 64 12 65 17 C73 17 76 25 73 29 C78 34 76 43 72 47 C71 41 69 38 67 35 L61 40 L57 34 L50 41 L46 34 L38 40 L35 35 C31 38 29 42 28 47Z', h.c) + shine(h, 'M36 24 C41 18 48 17 55 18') }),
    curlyTop: h => ({ ears: 1, front: P(SHORT + CROP, h.dk) + curls(50, 28, 19, 11, 180, 360, 8, 6.6, h.c) + curls(50, 30, 13, 3, 180, 360, 5, 5.4, h.c) + curls(46, 22, 12, 6, 200, 330, 4, 2, h.hl) }),
    afro: h => ({ tex: 1, ears: 1, back: C(50, 34, 28, h.c) + curls(50, 35, 26, 25, 160, 380, 14, 6, h.c), front: P(SHORT + CROP, h.c) + curls(46, 21, 15, 9, 190, 320, 5, 1.7, h.hl) }),
    flatTop: h => ({ tex: 1, ears: 1, front: P('M28.5 46 L29 16 Q29 9 36 9 L64 9 Q71 9 71 16 L71.5 46 C70.5 40 68 35 65 33.5 C58 31.5 42 31.5 35 33.5 C32 35 29.5 40 28.5 46Z', h.c) + S('M35 13.5 H60', h.hl, 1.8, 'opacity=".45"') }),
    dreads: h => ({ tex: 1, back: P('M25 40 C22 8 78 8 75 40 L79 80 L21 80Z', h.dk), side: both([23, 28].map((x, i) => S(`M${29 + i} 38 C${x - 1} 52 ${x} 64 ${x} 82`, i ? h.dk : h.c, 5.4)).join('')), front: P(OUT + CENTER, h.c) + both(S('M47 13 C37 18 31 27 29 42 M46 22 C38 27 33 34 31 44', h.dk, 1.6)) }),
    locsUp: h => ({ tex: 1, ears: 1, back: [[36, 9, -24], [44, 5, -9], [54, 5, 8], [63, 9, 24]].map(([x, y, a]) => `<rect x="${x - 3.6}" y="${y - 3}" width="7.2" height="20" rx="3.6" fill="${h.dk}" transform="rotate(${a} ${x} ${y})"/>`).join(''), front: P(SHORT + CROP, h.c) + S('M40 18 L38 31 M47 16 L46.5 30 M54 16 L54.5 30 M61 18 L63 31', h.dk, 1.6) }),
    cornrows: h => ({ tex: 1, ears: 1, front: P(SHORT + CROP, h.c) + S('M35 21 C33 25 32 29 32 35 M41 17.5 C39 22 38.5 27 39 32 M50 16 V31 M59 17.5 C61 22 61.5 27 61 32 M65 21 C67 25 68 29 68 35', h.hl, 1.3, 'opacity=".6"') }),
    longHair: h => ({ back: P('M25 46 C20 9 80 9 75 46 C76 60 79 72 77 84 L23 84 C21 72 24 60 25 46Z', h.dk), side: both(P('M28 40 C22 54 22 70 25 83 C31 84 35 80 34 74 C32 66 30.5 56 31.5 45Z', h.c)), front: P(OUT + CENTER, h.c) + shine(h) }),
    manBun: h => ({ ears: 1, back: C(50, 11, 7.5, h.dk), front: P(SHORT + ' C70 38 64 29 50 28 C36 29 30 38 28 46Z', h.c) + S('M44 15.5 Q50 17.5 56 15.5', h.dk, 2) + shine(h, 'M36 24 C39 20 43 18.5 47 18') }),
    mullet: h => ({ ears: 1, back: P('M27 40 L23 76 Q30 82 36 78 L64 78 Q70 82 77 76 L73 40Z', h.dk), front: P('M28 47 C22 25 34 12 50 12 C66 12 78 25 72 47 C71 42 70 40 68 38 L62 41 L56 37 L50 41 L44 37 L38 41 L32 38 C30 40 29 43 28 47Z', h.c) + shine(h) }),
    bald: () => ({ ears: 1, front: `<ellipse cx="42" cy="28" rx="7" ry="3.6" fill="#fff" opacity=".28" transform="rotate(-24 42 28)"/>` }),
    receding: h => ({ ears: 1, front: both(P('M27.5 50 C24.5 38 27 27 34 24 C34.5 31 31 35 30.6 40 C30 44 28.6 47 27.5 50Z', h.c)) + `<ellipse cx="44" cy="27" rx="6" ry="3" fill="#fff" opacity=".22" transform="rotate(-18 44 27)"/>` }),
    undercut: h => ({ ears: 1, front: P(SHORT + CROP, h.c, 'opacity=".55"') + P('M33 27 C36 11 62 7 71 24 C75 33 71 39 69 41 C68 35 63 32 56 31 C46 31 38 31 33 27Z', h.c) + shine(h, 'M44 17 C51 13.5 59 15 64 20') }),
    caesar: h => ({ ears: 1, front: P(SHORT + ' C71 41 70 38 68.5 37 L64 38.5 L59 37 L54.5 39 L50 37 L45.5 39 L41 37 L36 38.5 L31.5 37 C30 38 29 42 28 46Z', h.c) + shine(h, 'M37 23 C42 19 50 18 57 19.5') }),
    curtains: h => ({ ears: 1, front: P('M28 50 C22 25 34 11.5 50 11.5 C66 11.5 78 25 72 50 C71 45 67 41 63 37 C57 34 53 28 50 22 C47 28 43 34 37 37 C33 41 29 45 28 50Z', h.c) + shine(h) }),
    beanie: h => ({ ears: 1, cover: 1, front: P('M27 38 C24 14 36 5 50 5 C64 5 76 14 73 38Z', h.cloth) + `<rect x="25" y="31" width="50" height="9.5" rx="4.5" fill="${dark(h.cloth, 0.22)}"/>` + S('M41 9 C39 16 38 23 38 30 M50 7.5 V30 M59 9 C61 16 62 23 62 30', dark(h.cloth, 0.22), 1.2) }),
    cap: h => ({ ears: 1, cover: 1, front: both(P('M28 46 C27 41 27 37 28.5 33 L33 33 C31 37 29.5 41 28 46Z', h.c)) + P('M27 35 C25 14 37 8 50 8 C63 8 75 14 73 35Z', h.cloth) + P('M27 34 C38 28 62 28 73 34 C80 38 79 42 74 41 C60 36 40 36 26 41 C21 42 20 38 27 34Z', dark(h.cloth, 0.28)) + C(50, 8.5, 1.8, dark(h.cloth, 0.28)) }),
  };

  /* ---------- Visage et tenue ---------- */
  // [demi-largeur aux joues, largeur de mâchoire, bas du menton]
  const SHAPES = { oval: [21.5, 13, 75], round: [22.5, 18, 74], square: [21.5, 20, 75], long: [20.5, 14, 78], heart: [22, 9.5, 76] };
  const headPath = ([w, j, c]) => `M50 20 C${50 + w * 0.8} 20 ${50 + w} 33 ${50 + w} 48 C${50 + w} 61 ${50 + j} ${c} 50 ${c} C${50 - j} ${c} ${50 - w} 61 ${50 - w} 48 C${50 - w} 33 ${50 - w * 0.8} 20 50 20Z`;
  const BODY = 'M4 106 C5 89 19 84 38 79.5 L62 79.5 C81 84 95 89 96 106Z';
  const OUTFITS = {
    tee: (c, sk) => P(BODY, c) + P('M38 79 Q50 91 62 79Z', sk) + S('M37.5 79.5 Q50 92.5 62.5 79.5', dark(c, 0.25), 1.8),
    vneck: (c, sk) => P(BODY, c) + P('M38.5 79 L50 95 L61.5 79Z', sk) + S('M38 79.5 L50 96 L62 79.5', dark(c, 0.25), 1.8),
    turtleneck: c => P(BODY, c) + `<rect x="38" y="72" width="24" height="12" rx="4" fill="${light(c, 0.1)}"/>` + S('M40 79 Q50 82 60 79', dark(c, 0.2), 1.2),
    shirt: (c, sk) => P(BODY, c) + P('M41 78 L50 91 L59 78Z', sk) + both(P('M40 76 L34 82 L43 93 L50 90Z', light(c, 0.22))) + S('M50 91 V104', dark(c, 0.25), 1.2),
    suit: (c, sk, c2) => P(BODY, dark(c, 0.25)) + P('M39 78 L50 104 L61 78Z', '#f4f1ea') + P('M47.4 84 L52.6 84 L54 100 L50 104 L46 100Z', c2) + P('M46.6 81 L53.4 81 L52.2 86 L47.8 86Z', dark(c2, 0.2)) + both(P('M39 77 L28 84 L35 92 L33 95 L48 106 L40 84Z', c)),
    blazer: (c, sk, c2) => P(BODY, dark(c, 0.2)) + P('M38 78 L50 105 L62 78Z', c2) + P('M39 78 Q50 91 61 78Z', sk) + both(P('M38.5 77.5 L29 84 L35 91 L33 94 L48 106 L41 86Z', c)),
    hoodie: (c, sk) => P(BODY, c) + P('M30 84 C32 74 68 74 70 84 C64 94 36 94 30 84Z', dark(c, 0.22)) + P('M40 78 Q50 90 60 78Z', sk) + S('M44 90 V99 M56 90 V99', light(c, 0.55), 1.5),
    stripes: (c, sk) => P(BODY, '#f3efe6') + S('M14 91 Q50 98 86 91 M9 97 Q50 104 91 97', c, 2.6) + P('M36 79 Q50 91 64 79Z', sk) + S('M35.5 79.5 Q50 92.5 64.5 79.5', c, 1.8),
    denim: (c, sk, c2) => P(BODY, '#4f7396') + P('M37 79 L44 106 L56 106 L63 79Z', c2) + P('M39 79 Q50 90 61 79Z', sk) + both(P('M38 77 L28 83 L36 93 L42 86Z', '#6b8fb0') + S('M36 93 L42 106', '#3a5874', 1.2)),
    // Croupier : chemise blanche, gilet noir, nœud papillon
    dealer: c => P(BODY, '#f4f1ea') + S('M22 90 L20 106 M78 90 L80 106', '#cfc8bb', 1.2) + both(P('M39 79.5 L27 82.5 C25 92 25 99 26 106 L50 106 L50 101Z', c) + S('M39 79.5 L50 101', light(c, 0.22), 1.2)) + both(P('M41 77 L36 82 L43 89 L50 84Z', '#ffffff') + P('M50 85.5 L41.5 81 Q40 81 40 83 L40 89 Q40 91 41.5 90.5Z', '#a8232f')) + '<rect x="47.6" y="83" width="4.8" height="5.4" rx="1.4" fill="#7d1822"/>',
    blouse: (c, sk) => P(BODY, c) + P('M35 80 C40 96 60 96 65 80Z', sk) + S('M35 80 C40 96 60 96 65 80', light(c, 0.3), 2.2),
  };

  // ko : joueur éliminé (yeux en croix, étoiles qui tournent)
  const STAR = 'M0 -4 L1.2 -1.2 L4 -1.2 L1.8 .6 L2.6 3.6 L0 1.8 L-2.6 3.6 L-1.8 .6 L-4 -1.2 L-1.2 -1.2Z';
  const koStars = `<g class="ko-stars">${[0, 120, 240].map(a => `<path d="${STAR}" fill="#ffd84a" stroke="#a87a10" stroke-width=".6" transform="translate(${(50 + 17 * Math.cos(a * Math.PI / 180)).toFixed(1)} ${(9 + 5 * Math.sin(a * Math.PI / 180)).toFixed(1)}) scale(1.3)"/>`).join('')}</g>`;

  // Buste seul, sans fond
  function bust(l, ko = false) {
    const fem = l.g === 'f', sk = SKINS[l.skin], sh = dark(sk, 0.2), line = dark(sk, l.skin >= 7 ? 0.68 : 0.48), hc = HAIRS[l.hair], sp = SHAPES[l.shape], [w, j, c] = sp;
    const st = (fem ? F : M)[l.style]({ c: hc, dk: dark(hc, 0.3), hl: light(hc, 0.32), band: l.c2, cloth: l.cloth });
    const browC = l.hair === 'white' || l.hair === 'grey' ? dark(hc, 0.25) : ['pink', 'blue', 'platinum', 'blond'].includes(l.hair) ? '#8a6a45' : dark(hc, 0.15);
    const beardC = ['pink', 'blue', 'burgundy'].includes(l.hair) ? HAIRS.brown : hc;
    const ears = !st.ears ? '' : both(`<ellipse cx="${50 - w - 0.5}" cy="52" rx="4" ry="5.8" fill="${sk}"/>` + S(`M${48.5 - w} 49.5 q-1.6 2.4 .4 5`, sh, 1.2) + (l.ring ? C(48.6 - w, 59, 1.7, '#e3bd55') : ''));
    const beard = {
      stubble: P(`M${50 - w} 52 C${50 - w} 62 ${50 - j} ${c} 50 ${c} C${50 + j} ${c} ${50 + w} 62 ${50 + w} 52 C68 60 62 61 57 61 Q50 59.5 43 61 C38 61 32 60 ${50 - w} 52Z`, beardC, 'opacity=".26"'),
      beard: P(`M${49.6 - w} 48 C${49.4 - w} 63 ${49 - j} ${c + 2.5} 50 ${c + 2.5} C${51 + j} ${c + 2.5} ${50.6 + w} 63 ${50.4 + w} 48 C69 58 64 61.5 57 61.5 Q50 59 43 61.5 C36 61.5 31 58 ${49.6 - w} 48Z`, beardC),
      long: P(`M${49.6 - w} 48 C${49 - w} 66 ${46 - j} 90 50 92 C${54 + j} 90 ${51 + w} 66 ${50.4 + w} 48 C69 58 64 61.5 57 61.5 Q50 59 43 61.5 C36 61.5 31 58 ${49.6 - w} 48Z`, beardC),
      goatee: P(`M42 63 Q50 59 58 63 C59 70 57 ${c + 1.5} 50 ${c + 1.5} C43 ${c + 1.5} 41 70 42 63Z`, beardC),
      mustache: P('M40 65 C41 61 47 60 50 62 C53 60 59 61 60 65 C56 64.6 53 64.4 50 64.4 C47 64.4 44 64.6 40 65Z', beardC),
    }[l.beard] || '';
    const brows = both(S(fem ? 'M35.5 44.6 Q40.5 41.4 46 44' : ['M35 45 Q40 42.2 46 44.6', 'M35 44 L45.8 44.8', 'M35 44 Q41 42.6 46 45.4'][l.brow], browC, fem ? 1.7 : 2.6));
    const ry = [3.7, 3.1, 2.7][l.eye];
    const eyes = ko ? both(S('M37.5 48.5 l7 7 M44.5 48.5 l-7 7', l.skin >= 7 ? '#f6e9dd' : '#33211c', 2.4))
      : both(`<ellipse cx="41" cy="52" rx="4.3" ry="${ry}" fill="#fff"/>` + C(41.2, 52, Math.min(2.7, ry - 0.1), l.iris) + C(41.2, 52, 1.35, '#17100e') + C(42.1, 50.9, 0.75, '#fff')
        + S(`M36.6 51.6 Q41 ${52 - ry * 2 + 0.4} 45.4 51.6`, fem ? '#2a1a1a' : line, fem ? 1.7 : 1.3) + (fem ? S('M37 50.6 l-2.2 -1.5', '#2a1a1a', 1.3) : ''));
    const nose = S(['M50.6 53 Q48 58.6 48.2 59.8 Q50 61.2 52 59.8', 'M46.8 59 Q50 62 53.2 59', 'M48.4 59.4 Q50 60.8 51.6 59.4'][l.nose], line, 1.4, 'opacity=".75"');
    const lip = l.lip || (l.skin >= 7 ? '#9c4f4a' : dark(sk, 0.42));
    const mouth = ko ? S('M43 68.5 Q46.5 65.5 50 68 T57 67.5', l.skin >= 7 ? '#f6e9dd' : '#5a2a2a', 1.9)
      : l.mouth === 0 ? P('M42.5 65.5 Q50 67.5 57.5 65.5 Q55.5 71.8 50 71.8 Q44.5 71.8 42.5 65.5Z', '#7c2f35') + P('M44 66.3 Q50 67.8 56 66.3 L55.2 68.4 Q50 69.4 44.8 68.4Z', '#fff')
      : fem ? P('M43.8 67 Q47.4 64.6 50 65.8 Q52.6 64.6 56.2 67 Q50 71.6 43.8 67Z', lip) + S('M44 67 Q50 68.6 56 67', dark(lip, 0.4), 0.9)
      : S(['', 'M43.5 66.5 Q50 70.6 56.5 66.5', 'M44.5 67.4 Q50 68.4 55.5 67.2', 'M44 67.6 Q51 69.4 56.5 65.8'][l.mouth], beard && l.beard !== 'stubble' ? '#6b2f30' : line, 1.9);
    const age = l.old ? both(S('M34 57.5 q2.2 1.4 4.6 1 M41.5 60.5 q-2.6 2 -3 5', line, 1, 'opacity=".32"')) + S('M42 36.5 Q50 35 58 36.5', line, 1, 'opacity=".35"') : '';
    const freckles = l.freckles ? both([[36, 58], [39, 60], [42.5, 58.4]].map(([x, y]) => C(x, y, 0.75, dark(sk, 0.32))).join('')) : '';
    const rim = l.rim || '#2b2426';
    const glasses = !l.glasses || ko ? '' : both(l.glasses === 'round' ? `<circle cx="41" cy="52" r="7" fill="#ffffff22" stroke="${rim}" stroke-width="1.6"/>` : `<rect x="33" y="46.5" width="15.4" height="11" rx="3.4" fill="#ffffff22" stroke="${rim}" stroke-width="2"/>`) + S('M48.2 51 Q50 49.6 51.8 51', rim, 1.7);
    const neck = P('M41 62 H59 V80 Q50 90 41 80Z', sk) + P(`M41 68 Q50 ${c + 9} 59 68 V74 Q50 ${c + 11} 41 74Z`, sh, 'opacity=".7"');
    return `${st.back || ''}${neck}${OUTFITS[l.outfit](l.c1, sk, l.c2)}${st.side || ''}${ears}${P(headPath(sp), sk)}${freckles}${age}${beard}${nose}${mouth}${brows}${eyes}${st.front}${glasses}`;
  }
  const draw = (l, ko) => `<svg viewBox="0 0 100 100" aria-hidden="true"><rect width="100" height="100" fill="${l.room}"/><circle cx="50" cy="46" r="42" fill="#fff" opacity=".16"/>
      <g class="${ko ? '' : 'av-bob'}">${bust(l, ko)}</g>${ko ? koStars : ''}</svg>`;

  /* ---------- Les 150 fiches ---------- */
  const LOOKS = (() => {
    let seed = 20261;
    const rand = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const pick = a => a[(rand() * a.length) | 0], chance = p => rand() < p;
    const make = (g, i) => {
      const styles = Object.keys(g === 'f' ? F : M), style = styles[i % styles.length];
      const tex = (g === 'f' ? F : M)[style]({ c: '#000000', dk: '#000000', hl: '#000000', band: '#000000', cloth: '#000000' }).tex;
      const skin = tex ? 4 + (rand() * 6 | 0) : (i * 3 + (i / 10 | 0)) % 10; // coiffures afro sur peaux mates à foncées
      const old = ['receding'].includes(style) || chance(0.16);
      const hair = old && chance(0.75) ? pick(['grey', 'white', 'grey']) : skin >= 6 ? pick(['black', 'black', 'ebony', 'ebony', 'brown', 'burgundy'])
        : skin >= 4 ? pick(['black', 'ebony', 'brown', 'brown', 'chestnut', 'dkblond'])
        : chance(0.05) ? pick(['pink', 'blue', 'burgundy']) : pick(['black', 'ebony', 'brown', 'chestnut', 'chestnut', 'auburn', 'ginger', 'dkblond', 'blond', 'platinum']);
      const c1 = pick(CLOTHES), c2 = pick(CLOTHES.filter(x => x !== c1)), room = pick(ROOMS);
      return { g, style, skin, hair, old, c1, c2, room, cloth: pick(CLOTHES.filter(x => x !== c1 && x !== '#e8e1d5')), shape: pick(Object.keys(SHAPES)),
        iris: skin >= 5 ? pick(EYES.slice(0, 2)) : pick(EYES), eye: rand() * 3 | 0, nose: rand() * 3 | 0, brow: rand() * 3 | 0, mouth: rand() * 4 | 0,
        outfit: pick(g === 'f' ? ['tee', 'vneck', 'turtleneck', 'shirt', 'blazer', 'hoodie', 'stripes', 'denim', 'blouse', 'blouse'] : ['tee', 'vneck', 'turtleneck', 'shirt', 'suit', 'blazer', 'hoodie', 'stripes', 'denim']),
        beard: g === 'm' ? pick(['', '', '', 'stubble', 'stubble', 'beard', 'beard', 'goatee', 'mustache', 'long']) : '',
        lip: g === 'f' && chance(0.7) ? pick(['#b5474f', '#c4676b', '#9c3b45', '#a85a52']) : '',
        glasses: chance(0.24) ? pick(['round', 'square']) : '', rim: pick(['#2b2426', '#6b4a2e', '#9a7b3a', '#3a4658']),
        ring: g === 'f' ? chance(0.6) : chance(0.1), freckles: skin <= 3 && chance(0.2) };
    };
    return ['f', 'm'].flatMap(g => Array.from({ length: 75 }, (_, i) => make(g, i)));
  })();
  // Toi : portrait fixe, hors des 150, donc jamais en double à la table
  const HERO = { g: 'm', style: 'sidePart', skin: 1, hair: 'brown', shape: 'oval', iris: EYES[1], eye: 0, nose: 0, brow: 0, mouth: 1, outfit: 'shirt', c1: '#33658a', c2: '#e8e1d5', cloth: '#33658a', room: '#d3b56f', beard: '', glasses: '' };

  // Croupier : visière verte, mains posées sur la table, une carte à la main
  function croupier() {
    const l = { g: 'm', style: 'slick', skin: 3, hair: 'black', shape: 'square', iris: EYES[0], eye: 1, nose: 0, brow: 0, mouth: 1, outfit: 'dealer', c1: '#23252e', c2: '#a8232f', cloth: '#1f6b48', beard: 'mustache', glasses: '' };
    const sk = SKINS[l.skin], hand = both(`<rect x="19" y="93.5" width="14" height="7" rx="2.5" fill="#f4f1ea" stroke="#cfc8bb" stroke-width=".7"/>` + P('M19.5 99 C19 95.5 33 95.5 32.5 99 L32.5 104 C31.5 107.5 20.5 107.5 19.5 104Z', sk) + S('M23 102 V106 M26 101.5 V106.5 M29 102 V106', dark(sk, 0.25), 0.8));
    const visor = P('M27.5 34 Q50 24 72.5 34 L77 41.5 Q50 31 23 41.5Z', '#2a8a5e', 'opacity=".9"') + S('M27.5 34 Q50 24 72.5 34', '#14462f', 2.4);
    return `<svg viewBox="0 0 200 190" width="190" height="180" aria-hidden="true"><g transform="translate(12.5 -5) scale(1.75)">${bust(l)}${visor}<rect x="66" y="92" width="11" height="8" rx="1.2" fill="#5a1d22" stroke="#efe8da" stroke-width="1" transform="rotate(-10 71 96)"/>${hand}</g></svg>`;
  }

  const avatar = (p, ko = false) => draw(p.hero ? HERO : LOOKS[p.look], ko);
  // n adversaires : portraits, prénoms et couleurs tous différents, prénom accordé au portrait
  function draft(n) {
    const take = (a, k) => { const b = a.slice(); return Array.from({ length: k }, () => b.splice(Math.random() * b.length | 0, 1)[0]); };
    const names = { f: take(NAMES.f, n), m: take(NAMES.m, n) };
    const colors = take(['#e58aa0', '#6fb1dc', '#7cc48a', '#b99be0', '#e39a5f', '#5fc2b8'], n);
    return take(LOOKS.map((_, i) => i), n).map((look, i) => ({ name: names[LOOKS[look].g][i], look, color: colors[i] }));
  }

  return { avatar, croupier, draft, LOOKS, NAMES };
})();
if (typeof module !== 'undefined') module.exports = { People };
