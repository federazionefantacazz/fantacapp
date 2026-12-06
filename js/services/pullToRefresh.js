/**
 * pullToRefresh.js — "tira giù per aggiornare" sulle pagine dell'app (come nelle app native).
 *
 * PullToRefresh.init(scroller, onRefresh): con la pagina in cima, trascinando il dito verso il basso compare un
 * cerchietto con la freccia che gira; lasciando oltre la soglia parte onRefresh() (async) e la freccia diventa una
 * rotella finché non finisce. Non parte:
 *  - se la pagina non è in cima o il gesto è in orizzontale (barre che scorrono di lato, caroselli);
 *  - sopra lo stadio 3D (canvas), campi di testo, finestre fisse (modali) o elementi con data-no-ptr;
 *  - mentre un aggiornamento è già in corso.
 */

const STYLE_ID = 'ptr-style';
const THRESHOLD = 64;   // px (dopo la resistenza) per far partire l'aggiornamento
const MAX = 96;         // px massimi di discesa del cerchietto
const RESIST = 0.5;     // il cerchietto scende la metà del dito: sensazione "elastica"

function injectStyle() {
  if (document.getElementById(STYLE_ID)) return;
  const s = document.createElement('style');
  s.id = STYLE_ID;
  s.textContent = `
    #ptr-indicator { position: fixed; left: 50%; top: calc(env(safe-area-inset-top, 0px) + 54px); z-index: 900;
      width: 40px; height: 40px; margin-left: -20px; border-radius: 50%; display: flex; align-items: center; justify-content: center;
      background: var(--card); border: 1px solid var(--border); color: var(--accent); font-size: 1.25rem;
      box-shadow: 0 4px 14px rgba(0,0,0,.35); pointer-events: none; opacity: 0;
      transform: translateY(-60px); }
    #ptr-indicator.ptr-anim { transition: transform .25s ease, opacity .25s ease; }
    #ptr-indicator i { display: block; transition: color .15s; }
    #ptr-indicator.ptr-ready i { color: var(--title, var(--accent)); }
    #ptr-indicator.ptr-loading i { animation: ptrSpin .8s linear infinite; }
    @keyframes ptrSpin { to { transform: rotate(360deg); } }
  `;
  document.head.appendChild(s);
}

/** true se il tocco parte da un punto dove il gesto non deve partire. */
function blocked(target, scroller) {
  for (let el = target; el && el !== scroller; el = el.parentElement) {
    if (el.matches?.('canvas, input, textarea, select, [contenteditable="true"], [data-no-ptr]')) return true;
    if (getComputedStyle(el).position === 'fixed') return true;
  }
  return false;
}

export const PullToRefresh = {
  init(scroller, onRefresh) {
    if (!scroller || scroller.dataset.ptr) return;
    scroller.dataset.ptr = '1';
    injectStyle();

    const ind = document.createElement('div');
    ind.id = 'ptr-indicator';
    ind.setAttribute('aria-hidden', 'true');
    ind.innerHTML = '<i class="ri-refresh-line"></i>';
    document.body.appendChild(ind);
    const icon = ind.firstChild;

    let startX = 0, startY = 0, pull = 0;
    let state = 'idle';   // idle | maybe (dito giù, direzione non decisa) | pulling | loading

    const show = (y, anim) => {
      ind.classList.toggle('ptr-anim', !!anim);
      ind.style.transform = `translateY(${y - 60}px)`;
      ind.style.opacity = y > 4 ? Math.min(1, y / 40) : 0;
    };
    const reset = () => {
      state = 'idle'; pull = 0;
      ind.classList.remove('ptr-ready', 'ptr-loading');
      icon.style.transform = '';
      show(0, true);
    };

    scroller.addEventListener('touchstart', e => {
      if (state === 'loading' || e.touches.length !== 1) return;
      if (scroller.scrollTop > 0 || blocked(e.target, scroller)) { state = 'idle'; return; }
      startX = e.touches[0].clientX; startY = e.touches[0].clientY;
      state = 'maybe';
    }, { passive: true });

    scroller.addEventListener('touchmove', e => {
      if (state !== 'maybe' && state !== 'pulling') return;
      const dx = e.touches[0].clientX - startX, dy = e.touches[0].clientY - startY;
      if (state === 'maybe') {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        // gesto orizzontale, verso l'alto o pagina non più in cima: non è un "tira giù"
        if (Math.abs(dx) > Math.abs(dy) || dy < 0 || scroller.scrollTop > 0) { state = 'idle'; return; }
        state = 'pulling';
      }
      pull = Math.max(0, Math.min(MAX, (dy - 8) * RESIST));
      if (e.cancelable) e.preventDefault();   // niente rimbalzo nativo mentre si tira
      ind.classList.toggle('ptr-ready', pull >= THRESHOLD);
      icon.style.transform = `rotate(${pull * 4}deg)`;
      show(pull, false);
    }, { passive: false });

    const end = async () => {
      if (state !== 'pulling') { if (state === 'maybe') state = 'idle'; return; }
      if (pull < THRESHOLD) { reset(); return; }
      state = 'loading';
      icon.style.transform = '';
      ind.classList.add('ptr-loading');
      show(THRESHOLD * 0.8, true);
      if (navigator.vibrate) try { navigator.vibrate(10); } catch (e) {}
      const minWait = new Promise(r => setTimeout(r, 600));   // la rotella si vede almeno un attimo
      try { await Promise.all([Promise.resolve().then(onRefresh), minWait]); }
      catch (e) { console.warn('Aggiornamento non riuscito', e); }
      reset();
    };
    scroller.addEventListener('touchend', end, { passive: true });
    scroller.addEventListener('touchcancel', () => { if (state !== 'loading') reset(); }, { passive: true });
  }
};
