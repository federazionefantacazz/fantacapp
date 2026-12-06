/**
 * Skeleton.js — riquadri grigi animati ("scheletro") mostrati al posto di una pagina mentre arrivano i dati.
 * Hanno la stessa forma della pagina vera (card, righe, campo...), così il passaggio è morbido.
 * Uso: skeletonHTML('home' | 'calendario' | 'classifica' | 'formazione' | 'mercato' | 'teams' | 'list').
 * Colori dal tema (--card, --border, --bg3); con "riduci animazioni" del telefono il luccichio si ferma.
 */

const STYLE_ID = 'skeleton-style';

function injectStyle() {
  if (document.getElementById(STYLE_ID)) return;
  const s = document.createElement('style');
  s.id = STYLE_ID;
  s.textContent = `
    .sk-wrap { display: flex; flex-direction: column; gap: .7rem; animation: skIn .2s ease-out; }
    .sk-card { background: var(--card); border: 1px solid var(--border); border-radius: 16px; padding: .9rem; display: flex; flex-direction: column; gap: .55rem; }
    .sk-row { display: flex; align-items: center; gap: .6rem; }
    .sk { position: relative; overflow: hidden; background: var(--bg3, rgba(255,255,255,.08)); border-radius: 8px; flex-shrink: 0; }
    .sk::after { content: ''; position: absolute; inset: 0; transform: translateX(-100%);
      background: linear-gradient(90deg, transparent, rgba(255,255,255,.09), transparent); animation: skShine 1.3s infinite; }
    .sk-line { height: .7rem; border-radius: 6px; }
    .sk-title { height: 1.1rem; width: 45%; border-radius: 6px; }
    .sk-round { border-radius: 50%; }
    .sk-grow { flex: 1; min-width: 0; }
    @keyframes skShine { to { transform: translateX(100%); } }
    @keyframes skIn { from { opacity: 0; } to { opacity: 1; } }
    @media (prefers-reduced-motion: reduce) { .sk::after { animation: none; } }
  `;
  document.head.appendChild(s);
}

const box = (w, h, extra = '') => `<div class="sk ${extra}" style="width:${w}; height:${h};"></div>`;
const line = (w) => `<div class="sk sk-line" style="width:${w};"></div>`;
const repeat = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join('');
// larghezze diverse riga per riga: sembra testo vero
const W = ['72%', '55%', '64%', '48%', '80%', '60%'];

const matchCard = () => `
  <div class="sk-card">
    ${line('30%')}
    <div class="sk-row">${box('34px', '34px')}<div class="sk-grow">${line('70%')}</div>${box('54px', '1.6rem')}<div class="sk-grow" style="display:flex;justify-content:flex-end">${line('70%')}</div>${box('34px', '34px')}</div>
  </div>`;

const listRow = (i, logo = '38px') => `
  <div class="sk-card" style="padding:.7rem .9rem">
    <div class="sk-row">${box(logo, logo)}<div class="sk-grow" style="display:flex;flex-direction:column;gap:.4rem">${line(W[i % W.length])}${line('35%')}</div></div>
  </div>`;

const BUILDERS = {
  home: () => `
    <div class="sk-card">
      <div class="sk-row">${box('72px', '72px')}<div class="sk-grow" style="display:flex;flex-direction:column;gap:.45rem">${line('35%')}${line('70%')}${line('45%')}</div></div>
      <div class="sk-row" style="align-items:stretch">${box('auto', '110px', 'sk-grow')}${box('auto', '110px', 'sk-grow')}</div>
      ${box('100%', '46px')}
    </div>
    <div class="sk sk-title"></div>
    ${matchCard()}
    <div class="sk sk-title"></div>
    ${matchCard()}`,

  calendario: () => `
    <div class="sk-card">${line('35%')}${box('100%', '42px')}</div>
    <div class="sk sk-title" style="width:60%"></div>
    ${repeat(4, matchCard)}`,

  classifica: () => `
    ${box('100%', '40px', '')}
    <div class="sk-card" style="gap:.75rem">
      ${repeat(8, i => `<div class="sk-row">${box('18px', '18px')}${box('28px', '28px')}<div class="sk-grow">${line(W[i % W.length])}</div>${box('22px', '1rem')}</div>`)}
    </div>`,

  formazione: () => `
    <div class="sk-card">${line('35%')}${box('100%', '42px')}</div>
    ${box('100%', '360px')}
    <div class="sk-card">${line('30%')}${box('100%', '42px')}</div>`,

  mercato: () => `
    <div class="sk-row">${box('auto', '38px', 'sk-grow')}${box('auto', '38px', 'sk-grow')}${box('auto', '38px', 'sk-grow')}</div>
    <div class="sk-card">${line('45%')}${line('30%')}<div class="sk-row">${box('auto', '38px', 'sk-grow')}${box('auto', '38px', 'sk-grow')}</div>${line('40%')}${box('100%', '42px')}</div>`,

  teams: () => repeat(7, i => listRow(i, '44px')),

  list: () => repeat(6, i => listRow(i)),
};

export function skeletonHTML(kind = 'list') {
  injectStyle();
  const build = BUILDERS[kind] || BUILDERS.list;
  return `<div class="sk-wrap" aria-busy="true" aria-label="Caricamento">${build()}</div>`;
}
