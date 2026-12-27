'use strict';
// Petits écrans : la table est réduite pour tenir à l'écran, donc ses commandes seraient minuscules.
// On les sort de la table (vers <body>) pour qu'elles gardent leur vraie taille ; css/responsive.css les place.
(() => {
  const stage = document.getElementById('stage');
  const bars = ['actionbar', 'betbar', 'insbar', 'btnNext', 'countBox'].map(id => document.getElementById(id)).filter(Boolean);
  function layout() {
    const w = innerWidth, h = innerHeight, compact = w <= 900 || h <= 480;
    document.body.classList.toggle('compact', compact);
    document.body.classList.toggle('portrait', compact && h > w);
    const home = compact ? document.body : stage;
    for (const b of bars) if (b.parentNode !== home) home.appendChild(b);
    fitStage();
  }
  window.addEventListener('resize', layout);
  layout();
})();
