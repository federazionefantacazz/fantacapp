/**
 * Live Match
 * ------------------------------------------------------------------
 * Due visualizzazioni:
 *  - "colonne": le due formazioni affiancate riga per riga (titolari e panchina),
 *    con voto / fantavoto, eventi (gol, assist, cartellini...) e stato di chi deve ancora giocare
 *  - "stadio":  lo stadio 3D della squadra di casa con le due squadre schierate nelle due metà campo (foto, nome,
 *    fantavoto); si parte dall'alto e si può girare e ingrandire come nello zoom dell'editor dello stadio
 *
 * Stato di ogni giocatore (kind):
 *  voto     ha un voto (live = la sua partita è ancora in corso)
 *  sv       senza voto: ha giocato troppo poco, oppure la sua partita è finita e non è entrato
 *  todo     la sua partita di Serie A non è ancora iniziata (si mostra la probabilità di giocare)
 *  playing  la sua partita è in corso ma non ha (ancora) un voto: non è entrato
 *  wait     la sua partita è finita ma i voti della squadra non sono ancora arrivati
 *
 * Simula partita (solo live): dà 6 a chi deve ancora giocare e/o permette di modificare
 * a mano voto e bonus; il risultato simulato applica le sostituzioni dalla panchina.
 *
 * Usato anche da calendario/home (openViewer) per il replay delle giornate passate
 * e per vedere le formazioni schierate della prossima.
 */
import { ref, onValue, get } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-database.js";
import { CalcoloMatchService, RULE_MATCH } from "./services/calcoloMatch.js";
import { GwService } from "./services/gwService.js";
import { ProbabiliService } from "./services/probabiliService.js";
import { esc, fitName } from './utils.js';
import { openChoiceSheet } from './components/SelectSheet.js';
import { kitImageHTML, openKitOverlay } from './components/Kit3D.js';
import { getCompPatchesOf } from './services/kitAssets.js';
import { BackNav } from './services/backNav.js';
import { captainBandSVG } from './components/CaptainBand.js';
import { createStadiumViewer, defaultStadium, normalizeFans, PITCH_SIZE } from './components/Stadium3D.js';

const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]/g, '');
const fmt = (n) => {
  if (n === null || n === undefined || !Number.isFinite(Number(n))) return '-';
  const r = Math.round(Number(n) * 100) / 100;
  return String(r);
};

const VIEW_KEY = 'fantacapp-live-view';
const MATCH_MINUTES = 115; // durata indicativa di una partita (con intervallo e recupero)

// Eventi riconosciuti: chiave regolamento -> chiavi alternative usate dagli import (fantacalcio.it)
const EVENTI = {
  gol: ['gol', 'gf'],
  rigore_segnato: ['rigore_segnato', 'rf'],
  assist: ['assist', 'ass'],
  ammonizione: ['ammonizione', 'amm'],
  espulsione: ['espulsione', 'esp'],
  autogol: ['autogol', 'au'],
  rigore_parato: ['rigore_parato', 'rp'],
  rigore_sbagliato: ['rigore_sbagliato', 'rs'],
  gol_subito: ['gol_subito', 'gs'],
  porta_inviolata: ['porta_inviolata']
};

const EV_LABEL = {
  gol: 'Gol', rigore_segnato: 'Rigore segnato', assist: 'Assist', ammonizione: 'Ammonizione',
  espulsione: 'Espulsione', autogol: 'Autogol', rigore_parato: 'Rigore parato',
  rigore_sbagliato: 'Rigore sbagliato', gol_subito: 'Gol subito', porta_inviolata: 'Porta inviolata'
};

// Icone degli eventi (SVG: le icone remixicon non hanno porta, scarpino e simili).
// Colore = currentColor; "cut" è il ritaglio sul colore della riga del giocatore.
const evIcon = (inner, title) => `<svg class="lv-ico" viewBox="0 0 24 24" role="img" aria-label="${title}"><title>${title}</title>${inner}</svg>`;
const GOAL_SVG = '<path d="M3 20.5V5h18v15.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><path d="M1 20.5h22" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M3 9.5h18M3 14h18M8 5v15.5M12 5v15.5M16 5v15.5" stroke="currentColor" stroke-width=".9" opacity=".4"/>';
const EV_ICONS = {
  // scarpino con i tacchetti
  assist: evIcon('<path d="M2.5 9.2c0-1.1.9-1.9 2-1.9h3.6l2.3 2.6c2.4 1.4 5.3 2.1 8.4 2.6 2 .3 3.2 1.6 3.2 3.4v1.6H2.5z" fill="currentColor"/><path d="M4.5 19.6v1.6M9 19.6v1.6M14.5 19.6v1.6M19 19.6v1.6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path class="cut" d="M11.6 11.6l1.2-1.6M14 12.4l1.2-1.6" stroke-width="1.2" stroke-linecap="round"/>', 'Assist'),
  // porta con lo scudo
  porta_inviolata: evIcon(GOAL_SVG + '<path class="cut" d="M12 8.6l5 1.9v3.3c0 3-2.1 5-5 6-2.9-1-5-3-5-6v-3.3z" fill="currentColor" stroke-width="1.2"/>', 'Porta inviolata'),
  // porta con la palla dentro
  gol_subito: evIcon(GOAL_SVG + '<circle class="cut" cx="12" cy="15" r="4.4" fill="currentColor" stroke-width="1.2"/>', 'Gol subito'),
  // palla con la freccia che torna indietro
  autogol: evIcon('<circle cx="14" cy="14" r="6.6" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="14" cy="14" r="2.3" fill="currentColor"/><path d="M10.5 3.3A10 10 0 0 0 3.6 10" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M1.2 7.2l2.4 3.4 3.4-2.2" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>', 'Autogol')
};

const LIVE_STYLES = `
.lv-wrap{--lv-ok:#5ec82b;--lv-warn:#f5a623;--lv-bad:#ff4757}
.lv-toolbar{display:flex;gap:.5rem;align-items:center;margin-bottom:.8rem;flex-wrap:wrap}
.lv-toolbar .select-rose{flex:1;min-width:180px}
.lv-fab{position:fixed;right:16px;z-index:900;width:58px;height:58px;border-radius:50%;padding:7px;border:2px solid color-mix(in srgb,var(--accent) 70%,transparent);background:var(--bg2);box-shadow:0 6px 18px rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;cursor:pointer;-webkit-tap-highlight-color:transparent}
.lv-fab img{width:100%;height:100%;object-fit:contain;border-radius:50%}
.lv-fab i{font-size:1.6rem;color:var(--gold,var(--accent))}
.lv-fab:active{transform:scale(.94)}
.lv-fab.on3d{z-index:5600}
.lv-head .lv-stadio-btn{grid-column:1/-1;justify-self:center;margin-top:.55rem;display:inline-flex;align-items:center;gap:.4rem;border:0;border-radius:999px;padding:.5rem 1rem;background:var(--accent);color:#0a0f1e;font:700 .8rem var(--font-btn,inherit);cursor:pointer}
.lv-head .lv-stadio-btn i{font-size:1rem}
.lv3d-head{display:none}
.lv3d.full .lv3d-head{display:block;position:absolute;left:10px;right:10px;top:calc(8px + env(safe-area-inset-top,0px));z-index:3}
.lv3d.full .lv3d-head .lv-stadio-btn{display:none}
.lv3d.full .lv3d-head .lv-head{padding:.6rem .5rem .55rem;background:color-mix(in srgb,var(--bg) 52%,transparent);-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px)}
.lv3d.full.no-head .lv3d-head{display:none}
.lv3d:not(.full) [data-v3="head"]{display:none}
.lv-seg{display:inline-flex;background:var(--bg3);border-radius:10px;padding:3px;gap:2px;flex-shrink:0}
.lv-seg button{border:none;background:transparent;color:var(--text2);font:600 .75rem var(--font-text);padding:.45rem .7rem;border-radius:8px;cursor:pointer;display:flex;align-items:center;gap:.3rem}
.lv-seg button.on{background:var(--accent);color:#0a0f1e}

/* pannello trasparente come la card squadra della home (--subbox-bg) */
.lv-head{position:relative;overflow:hidden;border-radius:16px;padding:1rem .6rem .9rem;background:var(--subbox-bg);border:1px solid var(--border);color:var(--text);display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);align-items:center;gap:.4rem;box-shadow:0 6px 20px rgba(0,0,0,.3)}
.lv-team{display:flex;flex-direction:column;align-items:center;text-align:center;min-width:0;gap:2px}
.lv-logo{width:54px;height:54px;object-fit:contain;filter:drop-shadow(0 3px 6px rgba(0,0,0,.4))}
.lv-badge{display:flex;align-items:center;justify-content:center;gap:.3rem}
.lv-kit{width:46px;flex-shrink:0;filter:drop-shadow(0 3px 6px rgba(0,0,0,.4));cursor:pointer}
.lv-logo-ph{width:54px;height:54px;border-radius:50%;background:rgba(255,255,255,.12);display:flex;align-items:center;justify-content:center;font:1.4rem 'Bebas Neue',sans-serif}
.lv-tname{font-weight:700;margin-top:.25rem;align-self:stretch;flex:0 0 auto}
.lv-towner{font-size:.68rem;opacity:.75;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.lv-tmod{font-size:.68rem;opacity:.6;font-family:'DM Mono',monospace}
.lv-score{text-align:center;padding:0 .2rem}
.lv-pts{font:2rem/1 'Bebas Neue',sans-serif;letter-spacing:1px;white-space:nowrap}
.lv-pts-sub{font-size:.58rem;text-transform:uppercase;letter-spacing:.6px;opacity:.75;margin-top:3px}
.lv-pts-goals{font-size:.7rem;opacity:.85;margin-top:4px;font-family:'DM Mono',monospace}
.lv-livechip{display:inline-flex;align-items:center;gap:4px;font-size:.6rem;font-weight:700;background:var(--accent3);color:#fff;padding:1px 7px;border-radius:10px;margin-bottom:4px}
.lv-livechip i{width:6px;height:6px;border-radius:50%;background:#fff;animation:lvPulse 1.2s infinite}
@keyframes lvPulse{0%,100%{opacity:1}50%{opacity:.3}}

.lv-sim{margin:.7rem 0 .9rem;background:var(--bg2);border:1px solid var(--border);border-radius:14px;padding:.6rem .7rem}
.lv-sim.on{border-color:var(--accent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--accent) 40%,transparent)}
.lv-sim-top{display:flex;align-items:center;justify-content:space-between;gap:.5rem}
.lv-sim-title{font-weight:700;font-size:.85rem;display:flex;align-items:center;gap:.4rem;color:var(--text)}
.lv-sim-title i{color:var(--accent);font-size:1.1rem}
.lv-btn{border:1px solid var(--border);background:var(--bg3);color:var(--text);font:600 .75rem var(--font-text);padding:.4rem .7rem;border-radius:9px;cursor:pointer;display:inline-flex;align-items:center;gap:.3rem}
.lv-btn.prim{background:var(--accent);border-color:var(--accent);color:var(--btn-primary-text);font-family:var(--font-btn,var(--font-text))}
.lv-sim-body{margin-top:.6rem;display:flex;flex-direction:column;gap:.5rem}
.lv-sim-row{display:flex;align-items:center;gap:.5rem;flex-wrap:wrap;font-size:.78rem;color:var(--text2);font-family:var(--font-sub,inherit)}
.lv-sim-row label{display:flex;align-items:center;gap:.4rem;cursor:pointer;color:var(--text)}
.lv-sim-row input{width:17px;height:17px;accent-color:var(--accent)}
.lv-sim-res{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;background:var(--bg3);border-radius:10px;padding:.5rem .6rem;text-align:center}
.lv-sim-res .g{font:1.9rem/1 'Bebas Neue',sans-serif;color:var(--accent)}
.lv-sim-res .p{font-size:.72rem;color:var(--text2);font-family:'DM Mono',monospace}
.lv-sim-res .mid{font-size:.6rem;text-transform:uppercase;letter-spacing:.5px;color:var(--text3);font-family:var(--font-text3,inherit);padding:0 .4rem}

.lv-sec{text-align:center;font-size:.78rem;font-weight:600;color:var(--accent2);margin:.8rem 0 .4rem}
.lv-rows{display:flex;flex-direction:column;gap:4px}
.lv-row{display:grid;grid-template-columns:1fr 1fr;gap:4px}
.lv-half{display:flex;align-items:center;gap:.4rem;background:var(--pcard-bg, var(--card2));border:1px solid var(--pcard-border, transparent);border-radius:10px;padding:.3rem .35rem;min-width:0;min-height:50px}
.lv-half.away{flex-direction:row-reverse;text-align:right}
.lv-half.empty{background:transparent;border-color:transparent}
.lv-half.out{opacity:.55}
.lv-half.in{box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--lv-ok) 60%,transparent)}
.lv-ph{position:relative;width:36px;height:40px;flex-shrink:0;display:flex;align-items:flex-end;justify-content:center;border-radius:50%;background:color-mix(in srgb,var(--text) 8%,transparent)}
.lv-ph img{width:36px;height:40px;object-fit:contain;object-position:bottom}
.lv-ph .lv-ph-r{font-weight:700;font-size:.8rem;color:var(--text3);font-family:var(--font-text3,inherit);align-self:center}
.lv-role{position:absolute;top:-3px;left:-3px;width:15px;height:15px;border-radius:50%;font-size:.55rem;font-weight:700;display:flex;align-items:center;justify-content:center;box-shadow:0 0 0 2px var(--pcard-bg, var(--card2))}
.lv-half.away .lv-role{left:auto;right:-3px}
.lv-cap{position:absolute;bottom:-3px;right:-7px;line-height:0;filter:drop-shadow(0 1px 2px rgba(0,0,0,.5))}
.lv-half.away .lv-cap{right:auto;left:-7px}
.lv-info{flex:1;min-width:0}
.lv-name{font-weight:600;font-size:.82rem;color:var(--text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.lv-evs{display:flex;gap:3px;align-items:center;margin-top:3px;min-height:12px;flex-wrap:wrap}
.lv-half.away .lv-evs{justify-content:flex-end}
.lv-ev{font-size:.8rem;color:var(--text);line-height:1;display:inline-flex;align-items:center}
.lv-ico{width:15px;height:15px;flex-shrink:0;display:inline-block}
.lv-ico .cut{stroke:var(--pcard-bg, var(--card2))}
.lv-ico.ok{color:var(--lv-ok)}.lv-ico.bad{color:var(--lv-bad)}.lv-ico.as{color:var(--accent2)}
.lv-card{width:8px;height:11px;border-radius:2px;display:inline-block}
.lv-card.y{background:#f5d90a}.lv-card.r{background:#e53935}
.lv-chip{font-size:.52rem;font-weight:700;padding:1px 3px;border-radius:3px;background:var(--bg3);color:var(--text2);font-family:var(--font-sub,inherit)}
.lv-chip.bad{color:var(--lv-bad)}.lv-chip.ok{color:var(--lv-ok)}
.lv-arr-in{color:var(--lv-ok);font-size:.85rem}.lv-arr-out{color:var(--lv-bad);font-size:.85rem}

.lv-box{width:36px;height:40px;flex-shrink:0;border-radius:7px;display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:'DM Mono',monospace;font-size:.72rem;font-weight:600;border:1px solid var(--border);background:var(--bg3);color:var(--text2);position:relative;overflow:hidden}
.lv-box.vote{padding:0}
.lv-box.vote span{flex:1;width:100%;display:flex;align-items:center;justify-content:center}
.lv-box.vote .v{color:var(--text2);font-family:var(--font-sub,inherit)}
.lv-box.vote .f{color:var(--accent2);background:color-mix(in srgb,var(--accent2) 14%,transparent);font-weight:700}
.lv-box.live{border-color:var(--lv-ok);background:color-mix(in srgb,var(--lv-ok) 16%,var(--bg3))}
.lv-box.live .f{color:var(--lv-ok);background:color-mix(in srgb,var(--lv-ok) 22%,transparent)}
.lv-box.live::after{content:'';position:absolute;top:2px;right:2px;width:5px;height:5px;border-radius:50%;background:var(--lv-ok);animation:lvPulse 1.2s infinite}
.lv-box.sv{border-style:solid;color:var(--text3);font-family:var(--font-text3,inherit);font-size:.62rem;letter-spacing:.3px}
.lv-box.todo-tit{border-color:var(--lv-ok);color:var(--lv-ok);background:transparent;font-size:.62rem}
.lv-box.todo-pan{background:transparent;font-size:.56rem;color:var(--text2);font-family:var(--font-sub,inherit)}
.lv-box.todo-pan i{font-size:.7rem;line-height:.6}
.lv-box.todo-low{border-color:var(--lv-bad);color:var(--lv-bad);background:transparent;font-size:.62rem}
.lv-box.todo-inf{border-color:var(--lv-bad);color:var(--lv-bad);background:transparent;font-size:1rem}
.lv-box.todo-out{background:transparent;color:var(--text3);font-family:var(--font-text3,inherit);font-size:1rem}
.lv-box.todo-time{background:transparent;color:var(--text2);font-family:var(--font-sub,inherit);font-size:.5rem;text-align:center;line-height:1.15}
.lv-box.todo-time i{font-size:.8rem}
.lv-box.playing{border-color:var(--lv-warn);color:var(--lv-warn);background:transparent;font-size:.9rem}
.lv-box.wait{background:transparent;color:var(--text3);font-family:var(--font-text3,inherit);font-size:.9rem}
.lv-box.sim{border:1px dashed var(--accent);background:color-mix(in srgb,var(--accent) 12%,transparent)}
.lv-box.sim .v,.lv-box.sim .f{color:var(--accent);background:transparent;font-style:italic}
.lv-box.sim.sv{color:var(--accent)}
.lv-box.editable{cursor:pointer}
.lv-box.editable:active{transform:scale(.95)}

.lv-foot{margin-top:1rem;background:var(--bg2);border-radius:16px;padding:.9rem .8rem;border:1px solid var(--border)}
.lv-foot-title{display:block;width:fit-content;margin:-1.6rem auto .8rem;background:var(--accent2);color:#fff;font-weight:700;font-size:.8rem;padding:.35rem 1rem;border-radius:20px}
.lv-tot{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;text-align:center;gap:.4rem;margin:.3rem 0}
.lv-tot .n{font:700 1.3rem 'DM Mono',monospace;color:var(--text2)}
.lv-tot .n.b{color:var(--accent2)}
.lv-tot .l{font-size:.7rem;color:var(--text2);font-family:var(--font-sub,inherit)}
.lv-sent{display:grid;grid-template-columns:1fr 1fr;gap:.6rem;margin-top:.8rem;font-size:.66rem;color:var(--text3);font-family:var(--font-text3,inherit)}
.lv-sent div:last-child{text-align:right}
.lv-legend{display:flex;flex-wrap:wrap;gap:.35rem .8rem;margin-top:.9rem;font-size:.66rem;color:var(--text2);font-family:var(--font-sub,inherit);justify-content:center}
.lv-legend span{display:inline-flex;align-items:center;gap:.3rem}
.lv-legend .lv-box{width:22px;height:22px;font-size:.5rem;border-radius:5px}
.lv-legend .lv-ico .cut{stroke:var(--bg)}
.lv-legend .lv-box i{font-size:.7rem}

.lv-nolineup{grid-column:1/-1;text-align:center;font-size:.75rem;color:var(--text3);font-family:var(--font-text3,inherit);padding:.4rem}

.lv3d-wrap{margin-top:.8rem}
.lv3d-teams{display:flex;justify-content:space-between;gap:.5rem;font-size:.75rem;font-weight:700;color:var(--text);margin-bottom:.4rem}
.lv3d-teams span{display:flex;align-items:center;gap:.35rem;min-width:0}
.lv3d-teams i{width:10px;height:10px;border-radius:50%;flex-shrink:0;border:1px solid rgba(255,255,255,.6)}
.lv3d-teams small{font-weight:400;color:var(--text2)}
.lv3d-note{font-size:.72rem;color:var(--text3);font-family:var(--font-text3,inherit);text-align:center;margin-bottom:.4rem}
.lv3d{position:relative;height:clamp(340px,68vh,720px);border-radius:16px;overflow:hidden;background:#0b111c;border:1px solid var(--border)}
.lv3d.full{position:fixed;inset:0;z-index:5500;height:auto;border-radius:0;border:none}
.lv3d-stage{position:absolute;inset:0}
.lv3d-ov{position:absolute;inset:0;pointer-events:none;overflow:hidden}
.lv3d-p{position:absolute;left:0;top:0;display:flex;flex-direction:column;align-items:center;width:78px;will-change:transform}
.lv3d-p .lf-shirt.is-circle{width:34px;height:34px}
.lv3d-p .lf-shirt.has-png{width:40px;height:44px;border-radius:50%;box-shadow:0 0 0 2px var(--lv3d-c);background-color:rgba(255,255,255,.12)}
.lv3d-p .lf-name{border-bottom:2px solid var(--lv3d-c)}
/* stadio a tutto schermo: giocatori, voti e bonus più grandi (i nomi restano uguali) */
.lv3d.full .lv3d-p{width:96px}
.lv3d.full .lv3d-p .lf-name{font-size:.74rem;max-width:96px}
.lv3d-bar button.lv3d-back{order:-1;background:var(--accent);color:#0a0f1e;border-color:var(--accent);font-size:.8rem;padding:.38rem .8rem;display:inline-flex;align-items:center;gap:.25rem}
.lv3d-bar button.lv3d-back i{font-size:1rem}
.lv3d.full .lv3d-p .lf-shirt.is-circle{width:48px;height:48px;font-size:1.15rem}
.lv3d.full .lv3d-p .lf-shirt.has-png{width:56px;height:60px}
.lv3d.full .lv3d-p .lf-score{top:-9px;right:-24px;min-width:32px;padding:2px 7px;font-size:.88rem;border-radius:12px}
.lv3d.full .lv3d-p .lf-cap{top:-9px;left:-18px}
.lv3d.full .lv3d-evs{max-width:110px;gap:3px;padding:3px 5px}
.lv3d.full .lv3d-evs .lv-ev{font-size:.95rem}.lv3d.full .lv3d-evs .lv-ico{width:18px;height:18px}
.lv3d.full .lv3d-evs .lv-card{width:11px;height:15px}.lv3d.full .lv3d-evs .lv-chip{font-size:.7rem;padding:2px 4px}
.lv3d-evs{display:flex;gap:2px;align-items:center;justify-content:center;flex-wrap:wrap;max-width:84px;margin-top:2px;padding:2px 4px;border-radius:6px;background:rgba(10,15,30,.85);color:#fff}
.lv3d-evs .lv-ev{color:#fff;font-size:.72rem}.lv3d-evs .lv-ico{width:13px;height:13px}.lv3d-evs .lv-ico .cut{stroke:#0a0f1e}
.lv3d-evs .lv-chip{background:rgba(255,255,255,.14)}
.lv3d-bar{position:absolute;left:0;right:0;bottom:0;display:flex;flex-wrap:wrap;gap:.3rem;justify-content:center;padding:.45rem .5rem calc(.45rem + env(safe-area-inset-bottom,0px));background:linear-gradient(transparent,rgba(5,8,15,.7))}
.lv3d-bar button{background:rgba(15,20,32,.85);color:#fff;border:1px solid rgba(255,255,255,.18);border-radius:9px;padding:.28rem .5rem;font-size:.68rem;font-weight:700;cursor:pointer;font-family:var(--font-btn,inherit)}
.lv3d-bar button.on{border-color:var(--accent);color:var(--accent)}
.lv3d-load{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#cbd5e1;font-size:.8rem}
.lf-shirt{position:relative;display:flex;align-items:center;justify-content:center;font-family:'Bebas Neue',sans-serif;font-size:.9rem;color:#fff}
.lf-shirt.has-png{width:48px;height:54px;background-size:contain;background-repeat:no-repeat;background-position:center bottom}
.lf-shirt.is-circle{width:40px;height:40px;border-radius:50%;border:2px solid #fff}
.lf-score{position:absolute;top:-6px;right:-16px;min-width:24px;padding:1px 5px;border-radius:10px;background:#fff;color:#0a0f1e;font-family:'DM Mono',monospace;font-size:.66rem;font-weight:700;text-align:center;box-shadow:0 2px 6px rgba(0,0,0,.5)}
.lf-score.live{background:#5ec82b}
.lf-cap{position:absolute;top:-6px;left:-14px;line-height:0;filter:drop-shadow(0 2px 3px rgba(0,0,0,.5))}
.lf-score.sv{background:#94a3b8}
.lf-name{margin-top:2px;background:rgba(10,15,30,.85);color:#fff;font-size:.64rem;font-weight:600;padding:2px 6px;border-radius:6px;max-width:84px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-align:center}

#lv-editor{position:fixed;inset:0;z-index:6000;background:var(--overlay-bg, rgba(5,8,15,.65));backdrop-filter:blur(3px);display:flex;align-items:flex-end;justify-content:center}
@media (min-width:700px){#lv-editor{align-items:center}}
.lv-ed{width:100%;max-width:440px;background:var(--bg);border:1px solid var(--border);border-radius:18px 18px 0 0;padding:1rem;padding-bottom:calc(1rem + var(--safe-b, env(safe-area-inset-bottom, 0px)));box-shadow:0 -10px 40px rgba(0,0,0,.5)}
@media (min-width:700px){.lv-ed{border-radius:18px}}
.lv-ed-h{display:flex;justify-content:space-between;align-items:center;margin-bottom:.8rem}
.lv-ed-h b{font-size:.95rem;color:var(--text)}
.lv-ed-h small{display:block;font-size:.7rem;color:var(--text2);font-family:var(--font-sub,inherit);font-weight:400}
.lv-ed-x{background:var(--bg2);border:none;color:var(--text);width:32px;height:32px;border-radius:50%;font-size:1.1rem;cursor:pointer}
.lv-ed-v{display:flex;align-items:center;justify-content:center;gap:.8rem;margin-bottom:.8rem}
.lv-ed-v button{width:42px;height:42px;border-radius:50%;border:1px solid var(--border);background:var(--bg2);color:var(--text);font-size:1.2rem;cursor:pointer}
.lv-ed-v .val{font:2.2rem/1 'Bebas Neue',sans-serif;min-width:70px;text-align:center;color:var(--text)}
.lv-ed-g{display:grid;grid-template-columns:1fr 1fr;gap:.35rem;margin-bottom:.8rem}
.lv-ed-e{display:flex;align-items:center;justify-content:space-between;background:var(--bg2);border-radius:9px;padding:.25rem .3rem .25rem .55rem;font-size:.72rem;color:var(--text)}
.lv-ed-e small{color:var(--text3);font-family:var(--font-text3,inherit)}
.lv-ed-e div{display:flex;align-items:center;gap:.25rem}
.lv-ed-e button{width:24px;height:24px;border-radius:6px;border:none;background:var(--bg3);color:var(--text);cursor:pointer;font-weight:700}
.lv-ed-e b{min-width:12px;text-align:center;font-family:'DM Mono',monospace}
.lv-ed-fv{text-align:center;font-size:.8rem;color:var(--text2);font-family:var(--font-sub,inherit);margin-bottom:.8rem}
.lv-ed-fv b{color:var(--accent);font-family:'DM Mono',monospace;font-size:1rem}
.lv-ed-a{display:flex;gap:.4rem}
.lv-ed-a .lv-btn{flex:1;justify-content:center;padding:.6rem}
`;

export const LiveMatchModule = {
  db: null,
  myTeamId: null,
  currentCompId: null,
  unsubscribers: [],

  selectedMatchKey: null,
  _pendingKey: null,   // partita da aprire quando si arriva dal calendario
  _ctxKey: null,
  _data: null,
  _viewer: null,       // argomenti dell'overlay replay/formazioni
  _sim: { key: null, on: false, six: true, overrides: {} },

  init(database, teamId, compId) {
    this.db = database;
    this.myTeamId = teamId;
    this.currentCompId = compId;
  },

  // ------------------------------------------------------------------
  // Preferenze e stili
  // ------------------------------------------------------------------
  get view() {
    try { return localStorage.getItem(VIEW_KEY) === 'stadio' ? 'stadio' : 'colonne'; } catch (e) { return this._view || 'colonne'; }
  },
  set view(v) {
    this._view = v;
    try { localStorage.setItem(VIEW_KEY, v); } catch (e) {}
  },

  _injectStyles() {
    if (document.getElementById('live-field-styles')) return;
    const st = document.createElement('style');
    st.id = 'live-field-styles';
    st.textContent = LIVE_STYLES;
    document.head.appendChild(st);
  },

  _getCompData() {
    const comps = window.STATE?.competitions || [];
    return comps.find(c => String(c.id) === String(this.currentCompId)) || null;
  },

  /**
   * Si risolve quando il live è pronto da mostrare: la partita è disegnata e, nella visuale Stadio, lo stadio 3D è
   * costruito con le etichette dei giocatori al loro posto (all'avvio l'app resta sul logo fino a quel momento).
   */
  whenReady(maxMs = 15000) {
    const t0 = Date.now();
    return new Promise(res => {
      const check = () => {
        const c = document.getElementById('live-match-container');
        const drawn = !!c && c.children.length > 0 && !/Sincronizzazione/.test(c.textContent);
        const needs3D = drawn && !!c.querySelector('[data-lv3d]');
        if ((drawn && (!needs3D || (this._lv3d && this._lv3d.firstFrame))) || Date.now() - t0 > maxMs) return res();
        setTimeout(check, 100);
      };
      check();
    });
  },

  // ------------------------------------------------------------------
  // Tracking live
  // ------------------------------------------------------------------
  startLiveTracking(gwReale, associazioniGwRealiMap) {
    const container = document.getElementById('live-match-container');
    if (!container) return;
    this._injectStyles();
    this._bindEvents(container, () => this.render());

    const compData = this._getCompData();
    const compForStatus = compData
      ? { ...compData, associazioniGwReali: associazioniGwRealiMap || compData.associazioniGwReali }
      : { associazioniGwReali: associazioniGwRealiMap };
    const status = GwService.getTeamStatus(compForStatus, gwReale, this.myTeamId);
    const gwKey = status.gwKey;

    if (!gwKey) {
      this.stopLiveTracking();
      container.innerHTML = `
        <div style="text-align:center; padding: 2rem; color:var(--text2);font-family:var(--font-sub,inherit);">
          <p style="font-size: 1.1rem; margin-bottom: 0.5rem;"><i class="ri-record-circle-fill" style="color:var(--accent3);"></i> Live Match non attivo</p>
          <p style="font-size: 0.85rem; opacity: 0.7;">Nessuna giornata di questa competizione è associata alla giornata di Serie A ${esc(gwReale)}.</p>
        </div>`;
      return;
    }

    if (!this.myTeamId) {
      container.innerHTML = `<p style="text-align:center; padding: 2rem; color:var(--text2);font-family:var(--font-sub,inherit);">Errore: ID Squadra mancante.</p>`;
      return;
    }

    const numeroGwReale = String(gwReale).replace(/\D/g, '');
    const ctxKey = `${this.currentCompId}|${gwKey}|${numeroGwReale}|${this.myTeamId}`;

    // Stesso contesto e listener già attivi: non risottoscrivo (evita sfarfallii), riaggiorno solo la grafica
    if (ctxKey === this._ctxKey && this.unsubscribers.length) {
      if (this._pendingKey) { this.selectedMatchKey = this._pendingKey; this._pendingKey = null; }
      if (this._data) {
        this._data.status = status;
        this._data.compData = compForStatus;
        if (window.STATE?.players?.length) this._data.players = window.STATE.players;
        this.render();
      }
      return;
    }

    this.stopLiveTracking();
    this._ctxKey = ctxKey;
    this.selectedMatchKey = this._pendingKey || null;
    this._pendingKey = null;
    this._data = {
      status, compData: compForStatus, gwKey, gwReale: Number(numeroGwReale) || null,
      lineups: {}, matchesNode: {}, votes: {}, players: {}, liveMatches: {},
      ready: { match: false, votes: false, players: false }
    };
    container.innerHTML = `<p style="text-align:center; padding: 2rem; color:var(--text2);font-family:var(--font-sub,inherit);">Caricamento dati live...</p>`;

    const markReady = (k) => { this._data.ready[k] = true; if (Object.values(this._data.ready).every(Boolean)) this.render(); };

    const unsubMatch = onValue(ref(this.db, `competitions/${this.currentCompId}/matches/${gwKey}`), snap => {
      const node = snap.val() || {};
      this._data.matchesNode = node;
      this._data.lineups = node.lineups || {};
      markReady('match');
    });

    const unsubVotes = onValue(ref(this.db, `votes/gw${numeroGwReale}`), snap => {
      this._data.votes = snap.val() || {};
      markReady('votes');
    });

    // Orari e stato delle partite di Serie A (facoltativo: se manca si usano le probabili)
    const unsubLiveMatches = onValue(ref(this.db, `liveMatches/gw${numeroGwReale}`), snap => {
      this._data.liveMatches = snap.val() || {};
      if (Object.values(this._data.ready).every(Boolean)) this.render();
    }, () => {});

    this.unsubscribers = [unsubMatch, unsubVotes, unsubLiveMatches];

    // I giocatori sono già seguiti da index.html (anche offline, dalla copia locale):
    // si usano quelli invece di riscaricare tutto il nodo
    const known = window.STATE?.players;
    if (known && known.length) {
      this._data.players = known;
      markReady('players');
    } else {
      get(ref(this.db, 'players'))
        .then(snap => { this._data.players = snap.val() || {}; markReady('players'); })
        .catch(err => {
          console.error("Errore nel recupero giocatori:", err);
          container.innerHTML = `<p style="text-align:center; padding: 2rem; color:var(--text2);font-family:var(--font-sub,inherit);">Errore di sincronizzazione dati.</p>`;
        });
    }
  },

  stopLiveTracking() {
    this._dispose3D();
    if (this._fab) { this._fab.remove(); this._fab = null; }
    this.unsubscribers.forEach(u => { try { u(); } catch (e) {} });
    this.unsubscribers = [];
    this._ctxKey = null;
    this._closeEditor();
  },

  /**
   * Pulsante tondo fisso in basso a destra (resta lì anche scorrendo) col logo della competizione: apre la scelta
   * della partita (la lista del <select> nascosto, che resta quello di prima con i suoi eventi).
   */
  _mountPickFab() {
    let f = this._fab;
    if (!f) {
      f = this._fab = document.createElement('button');
      f.type = 'button';
      f.className = 'lv-fab';
      f.setAttribute('aria-label', 'Scegli la partita');
      f.title = 'Scegli la partita';
      const pickMatch = () => { const b = document.querySelector('[data-cs-for="live-match-select"]'); if (b) b.click(); };
      const pickComp = () => { const b = document.querySelector('[data-cs-for="userCompSelect"]'); if (b) b.click(); };
      f.addEventListener('click', () => {
        // nello stadio a tutto schermo si può cambiare anche la competizione
        if (!(this._lv3d && this._lv3d.full)) { pickMatch(); return; }
        // la partita e la competizione di adesso, coi loghi: toccandole si cambiano
        const sel = document.getElementById('live-match-select'), o = sel && sel.options[sel.selectedIndex];
        const comp = this._getCompData() || {};
        openChoiceSheet({
          title: 'Cosa vuoi cambiare?',
          items: [
            o ? { value: 'match', label: o.text, img: o.dataset.img || '', img2: o.dataset.img2 || '', sub: 'Partita · tocca per cambiarla' } : { value: 'match', label: 'Partita', icon: 'ri-football-line', sub: 'Tocca per cambiarla' },
            { value: 'comp', label: comp.name || 'Competizione', ...(comp.logo ? { img: comp.logo } : { icon: 'ri-trophy-line' }), sub: 'Competizione · tocca per cambiarla' }
          ],
          onChoose: (v) => setTimeout(v === 'comp' ? pickComp : pickMatch, 60)
        });
      });
      document.body.appendChild(f);
    }
    const comp = this._getCompData(), logo = String((comp && comp.logo) || '').trim();
    const html = logo ? `<img src="${esc(logo)}" alt="" onerror="this.replaceWith(Object.assign(document.createElement('i'),{className:'ri-trophy-line'}))">` : '<i class="ri-trophy-line"></i>';
    if (f.dataset.logo !== logo) { f.dataset.logo = logo; f.innerHTML = html; }
    this._placeFab();
  },

  /** Posizione del pulsante: sopra la barra in basso, o sopra i pulsanti dello stadio a tutto schermo. */
  _placeFab() {
    const f = this._fab;
    if (!f) return;
    const V = this._lv3d, full = !!(V && V.full);
    f.classList.toggle('on3d', full);
    if (full) {
      const bar = V.el.querySelector('.lv3d-bar');
      const top = bar ? bar.getBoundingClientRect().top : window.innerHeight - 90;
      f.style.bottom = `${Math.max(16, window.innerHeight - top + 12)}px`;
      return;
    }
    const nav = document.getElementById('nav');
    const top = nav && nav.getClientRects().length ? nav.getBoundingClientRect().top : window.innerHeight;
    f.style.bottom = `${Math.max(16, window.innerHeight - top + 14)}px`;
  },

  _teamInfo(id) {
    const sid = String(id ?? '');
    if (/BYE|RIPOSO/i.test(sid)) return { name: 'Riposo', logo: '', owner: '' };
    const team = (window.STATE?.teams || []).find(t => String(t.id) === sid);
    if (team) return { name: team.name || sid, logo: team.logo || '', owner: team.owner || '', kit: team.kit || null, kit2: team.kit2 || null, captainBand: team.captainBand || null };
    if (sid.startsWith('VINCENTE_')) return { name: `Vincente ${sid.replace('VINCENTE_', '')}`, logo: '', owner: '' };
    return { name: sid || '—', logo: '', owner: '' };
  },

  _playersList(players) {
    const list = Array.isArray(players) ? players : Object.values(players || {});
    return list.filter(Boolean);
  },

  render() {
    const container = document.getElementById('live-match-container');
    const d = this._data;
    if (!container || !d) return;

    // Incontri della giornata (segnaposto del tabellone già risolti), usando i dati live
    const tmpComp = { ...d.compData, matches: { ...(d.compData.matches || {}), [d.gwKey]: d.matchesNode } };
    const couples = GwService.getCouples(tmpComp, d.gwKey);

    if (couples.length === 0) {
      container.innerHTML = `
        <div class="card" style="margin-top:.5rem; text-align:center; padding:2rem; color:var(--text2);font-family:var(--font-sub,inherit);">
          <p style="font-size:1.05rem; margin-bottom:.4rem;"><i class="ri-record-circle-fill" style="color:var(--accent3);"></i> Nessun incontro</p>
          <p style="font-size:.85rem; opacity:.7;">Non ci sono partite in calendario per ${esc(GwService.label(d.gwKey))}.</p>
        </div>`;
      return;
    }

    const mine = d.status.canPlay ? d.status.couple : null;
    let selKey = this.selectedMatchKey;
    if (!selKey || !couples.some(c => c.key === selKey)) {
      selKey = mine && couples.some(c => c.key === mine.key) ? mine.key : couples[0].key;
    }
    this.selectedMatchKey = selKey;
    const sel = couples.find(c => c.key === selKey);
    const isMyKey = (c) => mine && c.key === mine.key;

    // La simulazione vale per la singola partita
    const simKey = `${this._ctxKey}|${selKey}`;
    if (this._sim.key !== simKey) this._sim = { key: simKey, on: false, six: true, overrides: {} };

    // la partita della propria squadra in cima alla lista
    const options = [...couples].sort((x, y) => isMyKey(y) - isMyKey(x)).map(c => {
      const h = this._teamInfo(c.homeId).name;
      const a = this._teamInfo(c.awayId).name;
      const label = c.label ? `${c.label}: ` : '';
      const lh = this._teamInfo(c.homeId).logo, la = this._teamInfo(c.awayId).logo;
      return `<option value="${esc(c.key)}" data-img="${esc(lh || 'icons/icon-192.png')}" data-img2="${esc(la || 'icons/icon-192.png')}" ${c.key === selKey ? 'selected' : ''} ${isMyKey(c) ? 'data-mine' : ''}>${esc(label)}${esc(h)} vs ${esc(a)}</option>`;
    }).join('');

    const notice = d.status.canPlay ? '' : `
      <div style="display:flex; gap:.6rem; align-items:flex-start; background:var(--bg2); border:1px solid var(--border); border-radius:10px; padding:.7rem .9rem; margin-bottom:.8rem;">
        <i class="ri-information-line" style="font-size:1.2rem; color:var(--accent2);"></i>
        <div style="font-size:.8rem; color:var(--text2);font-family:var(--font-sub,inherit);">
          <strong style="color:var(--text);">Non giochi in questa giornata.</strong> ${esc(d.status.reason)}<br>
          Puoi seguire gli altri incontri scegliendoli col pulsante in basso a destra.
        </div>
      </div>`;

    const body = this._matchMarkup({
      mode: 'live',
      homeId: sel.homeId,
      awayId: sel.awayId,
      lineups: d.lineups,
      players: this._playersList(d.players),
      votes: d.votes,
      gwReale: d.gwReale,
      liveMatches: d.liveMatches,
      couple: sel
    });

    // Mantengo la posizione di scorrimento ai refresh dei voti (scorre il contenitore delle pagine, non la finestra)
    const scroller = document.getElementById('dynamic-pages-container');
    const scrollTop = scroller ? scroller.scrollTop : 0;
    container.innerHTML = `
      <div class="lv-wrap">
        ${notice}
        <div class="lv-pick" hidden><select id="live-match-select" class="select-rose" data-title="Scegli la partita">${options}</select></div>
        ${body}
      </div>
    `;
    this._mount3D(container);
    this._mountPickFab();
    if (scroller && Math.abs(scroller.scrollTop - scrollTop) > 2) scroller.scrollTop = scrollTop;

    const selectEl = document.getElementById('live-match-select');
    if (selectEl) {
      selectEl.addEventListener('change', (e) => {
        this.selectedMatchKey = e.target.value;
        this.render();
      });
    }
  },

  /**
   * Risultato live di un incontro per la card della Home: simulato con il 6 a chi deve
   * ancora giocare e con le sostituzioni dalla panchina (come "Simula partita", senza modifiche a mano).
   * Ritorna { goalHome, goalAway, ptsHome, ptsAway, fvHome, fvAway } (pts già formattati, fv numeri; null dove manca la formazione).
   */
  liveSummary({ comp, gwKey, couple, gwReale }) {
    const STATE = window.STATE || {};
    const n = String(gwReale ?? '').replace(/\D/g, '');
    const playersById = new Map(this._playersList(STATE.players).filter(p => p.id !== undefined).map(p => [String(p.id), p]));
    // orari delle partite di Serie A: solo se la pagina Live li ha già scaricati per questa giornata
    const liveMatches = this._data && String(this._data.gwReale) === n ? this._data.liveMatches : null;
    const ctx = this._ctx({ mode: 'live', votes: STATE.votes?.[`gw${n}`] || {}, playersById, gwReale: Number(n) || null, liveMatches });
    const lineups = STATE.matches?.[gwKey]?.lineups || comp?.matches?.[gwKey]?.lineups || {};
    const simState = { six: true, overrides: {} };
    const tot = (id) => this._totals(this._team(id, lineups, playersById, ctx), { sim: true, withSubs: true, simState });
    const tH = tot(couple.homeId), tA = tot(couple.awayId);
    return {
      goalHome: tH ? CalcoloMatchService.calcolaGol(tH.fv) : null,
      goalAway: tA ? CalcoloMatchService.calcolaGol(tA.fv) : null,
      ptsHome: tH ? fmt(tH.fv) : null,
      ptsAway: tA ? fmt(tA.fv) : null,
      fvHome: tH ? tH.fv : null, // numeri grezzi (classifica live)
      fvAway: tA ? tA.fv : null
    };
  },

  // ------------------------------------------------------------------
  // Overlay replay / formazioni (calendario, home)
  // ------------------------------------------------------------------
  closeViewer() {
    this._dispose3D();
    document.getElementById('match-viewer')?.remove();
    this._viewer = null;
    this._closeEditor();
  },

  /**
   * Apre a tutto schermo una partita non "live":
   *  mode 'past' = replay con voti, sostituzioni e risultato
   *  mode 'next' = formazioni schierate (o "Formazione non inserita") con le probabilità
   */
  openViewer({ comp, gwKey, couple, mode }) {
    this._injectStyles();
    document.getElementById('match-viewer')?.remove();
    this._viewer = { comp, gwKey, couple, mode };

    const home = this._teamInfo(couple.homeId);
    const away = this._teamInfo(couple.awayId);
    const isPast = mode === 'past';

    const overlay = document.createElement('div');
    overlay.id = 'match-viewer';
    overlay.style.cssText = 'position:fixed;inset:0;z-index:5000;background:var(--bg);overflow-y:auto;-webkit-overflow-scrolling:touch;padding-bottom:2rem;';
    overlay.innerHTML = `
      <div data-th="mv-bar" style="position:sticky;top:0;z-index:2;display:flex;align-items:center;gap:.8rem;padding:.8rem 1rem;background:var(--bg2);border-bottom:1px solid var(--border);">
        <button id="mv-close" class="btn btn-outline" style="width:auto;padding:.45rem .8rem;"><i class="ri-arrow-left-line"></i> Indietro</button>
        <div style="min-width:0;">
          <div data-th="mv-sub" style="font-size:.7rem;color:var(--text2);font-family:var(--font-sub,inherit);text-transform:uppercase;letter-spacing:.5px;">${isPast ? 'Replay match' : 'Formazioni schierate'} · ${esc(GwService.label(gwKey))}</div>
          <div data-th="mv-title" style="font-weight:700;font-size:.95rem;overflow-wrap:anywhere;">${esc(home.name)} vs ${esc(away.name)}</div>
        </div>
      </div>
      <div id="mv-body" class="lv-wrap" style="padding:1rem;max-width:900px;margin:0 auto;"></div>`;
    document.body.appendChild(overlay);
    overlay.querySelector('#mv-close').addEventListener('click', () => this.closeViewer());
    this._bindEvents(overlay, () => this._renderViewer());
    this._renderViewer();
  },

  _renderViewer() {
    const body = document.getElementById('mv-body');
    const v = this._viewer;
    if (!body || !v) return;
    const STATE = window.STATE || {};
    const isPast = v.mode === 'past';
    const gwReale = GwService.getRealOf(v.comp, v.gwKey);
    const lineups = v.comp.matches?.[v.gwKey]?.lineups || {};
    let votes = {};
    if (isPast && gwReale !== null) {
      const raw = STATE.votes?.[`gw${gwReale}`] || {};
      Object.keys(raw).forEach(id => { votes[id] = raw[id] && typeof raw[id] === 'object' ? { ...raw[id], live: false } : raw[id]; });
    }

    body.innerHTML = `
      ${v.couple.label ? `<div style="font-size:.7rem;color:var(--gold);font-weight:bold;text-transform:uppercase;margin-bottom:.6rem;">${esc(v.couple.label)}</div>` : ''}
      <div class="lv-toolbar" style="justify-content:flex-end;">${this._viewSwitchMarkup()}</div>
      ${this._matchMarkup({
        mode: isPast ? 'past' : 'next',
        homeId: v.couple.homeId,
        awayId: v.couple.awayId,
        lineups,
        players: this._playersList(STATE.players),
        votes,
        gwReale,
        couple: v.couple
      })}`;
    this._mount3D(body);
  },

  // ------------------------------------------------------------------
  // Eventi (delegati: il contenuto viene ridisegnato a ogni aggiornamento)
  // ------------------------------------------------------------------
  _bindEvents(root, rerender) {
    if (root._lvBound) { root._lvRerender = rerender; return; }
    root._lvBound = true;
    root._lvRerender = rerender;
    root.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-lv]');
      if (!btn || !root.contains(btn)) return;
      const act = btn.dataset.lv;
      if (act === 'stadio3d') {
        // stadio 3D a tutto schermo (si torna alle colonne chiudendolo)
        this._liveView = 'stadio';
        root._lvRerender();
      } else if (act === 'view') {
        this.view = btn.dataset.v;
        root._lvRerender();
      } else if (act === 'sim-toggle') {
        this._sim.on = !this._sim.on;
        root._lvRerender();
      } else if (act === 'sim-reset') {
        this._sim.overrides = {};
        root._lvRerender();
      } else if (act === 'kit3d') {
        // maglie delle due squadre in 3D, a partire da quella toccata
        const items = (this._kitSets || {})[btn.dataset.set];
        if (!items) return;
        if (this._kitOverlay) this._kitOverlay.close();
        this._kitOverlay = openKitOverlay(items, Number(btn.dataset.i) || 0, {
          zIndex: 6000,
          onClose: () => { this._kitOverlay = null; BackNav.pop('live-kit3d'); }
        });
        BackNav.push('live-kit3d', () => { if (this._kitOverlay) this._kitOverlay.close(); });
      } else if (act === 'edit' && this._sim.on) {
        e.stopPropagation(); // non apro la scheda giocatore
        this._openEditor(btn.dataset.pid, root._lvRerender);
      }
    });
    root.addEventListener('change', (e) => {
      if (e.target.matches('[data-lv="sim-six"]')) {
        this._sim.six = e.target.checked;
        root._lvRerender();
      }
    });
  },

  _viewSwitchMarkup() {
    const v = this.view;
    return `
      <div class="lv-seg" role="tablist" aria-label="Visualizzazione">
        <button data-lv="view" data-v="colonne" class="${v === 'colonne' ? 'on' : ''}" role="tab" aria-selected="${v === 'colonne'}"><i class="ri-layout-column-line"></i> Colonne</button>
        <button data-lv="view" data-v="stadio" class="${v === 'stadio' ? 'on' : ''}" role="tab" aria-selected="${v === 'stadio'}"><i class="ri-football-line"></i> Stadio</button>
      </div>`;
  },

  // ------------------------------------------------------------------
  // Modello dati
  // ------------------------------------------------------------------
  /** Eventi di un voto normalizzati sulle chiavi del regolamento. */
  _events(entry) {
    const out = {};
    if (!entry || typeof entry !== 'object') return out;
    const src = [entry, entry.bonus && typeof entry.bonus === 'object' ? entry.bonus : null].filter(Boolean);
    Object.entries(EVENTI).forEach(([k, alias]) => {
      let n = 0;
      src.forEach(s => alias.forEach(a => { if (s[a] !== undefined && s[a] !== null && s[a] !== true) n = Math.max(n, parseInt(s[a]) || 0); }));
      if (n > 0) out[k] = n;
    });
    return out;
  },

  _fantavoto(voto, ev) {
    return CalcoloMatchService.calcolaFantavoto({ voto, ...ev });
  },

  /**
   * Kickoff (ms) o null. Formati gestiti:
   *  - timestamp numerico (ms o secondi), ISO
   *  - probabili formazioni: "sabato 10 ottobre, 15:00"
   *  - "10/10 15:00", "10/10/2026 15:00"
   */
  _parseDate(v) {
    if (v === null || v === undefined || v === '') return null;
    if (typeof v === 'number' || /^\d{9,13}$/.test(String(v))) {
      const n = Number(v);
      return n > 0 ? (n < 1e12 ? n * 1000 : n) : null;
    }
    const s = String(v).trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) { const t = Date.parse(s); return Number.isNaN(t) ? null : t; }
    const mesi = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
    const it = s.toLowerCase().match(/(\d{1,2})\s+([a-z]+)\D*?(\d{1,2})[:.](\d{2})/);
    if (it) {
      const mese = mesi.findIndex(m => m.startsWith(it[2].slice(0, 3)));
      if (mese >= 0) {
        // l'anno non c'è: prendo quello che rende la data più vicina a oggi (cambio d'anno)
        const now = new Date();
        const cands = [-1, 0, 1].map(dy => new Date(now.getFullYear() + dy, mese, Number(it[1]), Number(it[3]), Number(it[4])).getTime());
        return cands.reduce((a, b) => Math.abs(b - now) < Math.abs(a - now) ? b : a);
      }
    }
    const m = s.match(/(\d{1,2})[\/.-](\d{1,2})(?:[\/.-](\d{2,4}))?\D+(\d{1,2})[:.](\d{2})/);
    if (m) {
      let y = m[3] ? Number(m[3]) : new Date().getFullYear();
      if (y < 100) y += 2000;
      return new Date(y, Number(m[2]) - 1, Number(m[1]), Number(m[4]), Number(m[5])).getTime();
    }
    const t = Date.parse(s);
    return Number.isNaN(t) ? null : t;
  },

  /** Contesto comune a tutti i giocatori della partita. */
  _ctx({ mode, votes, playersById, gwReale, liveMatches = null }) {
    const STATE = window.STATE || {};
    const meta = ProbabiliService.meta(STATE);
    // Le probabili valgono solo per la loro giornata
    const probOk = ProbabiliService.hasData(STATE) &&
      (!meta?.giornata || !gwReale || String(meta.giornata) === String(gwReale) || mode === 'next');

    // Club che hanno già dei voti (la loro partita è iniziata o finita).
    // Nota: l'import live scrive live:true su tutti i voti della giornata, anche delle
    // partite finite, quindi "in corso" si ricava solo dall'orario della partita.
    const clubs = new Map();
    let updatedAt = 0;
    let ufficiali = false; // voti ufficiali importati dalla Cloud Function (uff: 1)
    Object.entries(votes || {}).forEach(([pid, e]) => {
      if (e && typeof e === 'object' && Number(e.updatedAt) > updatedAt) updatedAt = Number(e.updatedAt);
      if (e && typeof e === 'object' && e.uff) ufficiali = true;
      const p = playersById.get(String(pid));
      if (!p) return;
      clubs.set(norm(p.club), { any: true });
    });
    // Partite di Serie A dal feed live (liveMatches/gw{n}, scritto dalla Cloud Function)
    const matches = new Map();
    Object.entries(liveMatches || {}).forEach(([k, m]) => { if (m && typeof m === 'object') matches.set(norm(m.name || k), m); });
    return { mode, votes: votes || {}, probOk, clubs, matches, updatedAt, ufficiali, now: Date.now(), STATE };
  },

  _player(id, playersById, ctx) {
    const p = playersById.get(String(id));
    const base = p
      ? { id: String(id), name: p.name, role: p.role, club: p.club || '', photo: p.photoPersonal || p.photoStandard || '' }
      : { id: String(id), name: 'Sconosciuto', role: '?', club: '', photo: '' };

    const raw = ctx.votes[id] ?? ctx.votes[String(id)];
    const entry = raw !== undefined && raw !== null && typeof raw !== 'object' ? { voto: raw } : raw;
    const ev = this._events(entry);
    // portiere a voto senza gol subiti: porta inviolata (se non già indicata nel voto)
    if (ev.porta_inviolata === undefined && CalcoloMatchService.haPortaInviolata(entry, base.role)) ev.porta_inviolata = 1;
    base.ev = ev;
    base.subIn = !!(entry && (entry.in || entry.entrato || entry.subentrato || entry.s === 's'));
    base.subOut = !!(entry && (entry.out || entry.uscito || entry.sostituito));

    if (ctx.mode === 'next') {
      return { ...base, ...this._todo(p, ctx) };
    }

    const todo = this._todo(p, ctx);
    const stato = this._matchState(base.club, todo.kickoff, ctx);
    const kick = stato.kickoff;
    const inCorso = stato.state === 'live';

    if (entry) {
      const voto = CalcoloMatchService.normalizzaVoto(entry.voto);
      if (voto > 0) {
        const saved = entry.fantavoto ?? entry.fVoto;
        const fv = saved !== undefined && saved !== null && Number.isFinite(Number(saved)) ? Number(saved) : this._fantavoto(voto, ev);
        return { ...base, kind: 'voto', voto, fv, live: ctx.mode === 'live' && inCorso };
      }
      return { ...base, kind: 'sv', live: ctx.mode === 'live' && inCorso };
    }

    if (ctx.mode === 'past') return { ...base, kind: 'sv' };

    // Live, nessun voto: dipende da come sta andando la partita del suo club
    const club = ctx.clubs.get(norm(base.club));
    if (stato.state) {
      if (stato.state === 'todo') return { ...base, ...todo, kickoff: kick };
      if (inCorso) return { ...base, kind: 'playing', kickoff: kick };
      return { ...base, kind: club?.any || stato.fromFeed ? 'sv' : 'wait', kickoff: kick };
    }
    // Orario sconosciuto: se il suo club ha già i voti e lui no, non è entrato
    if (club?.any) return { ...base, kind: 'sv' };
    return { ...base, ...todo };
  },

  /**
   * Stato della partita di Serie A di un club: { state: 'todo'|'live'|'done'|null, kickoff, fromFeed }.
   * Prima il feed live (status, orario esatto e inizio secondo tempo), poi l'orario delle probabili.
   */
  _matchState(club, probKickoff, ctx) {
    const m = ctx.matches?.get(norm(club));
    const kick = (m && this._parseDate(m.date)) || probKickoff || null;
    if (!kick) return { state: null, kickoff: null, fromFeed: !!m };
    // status del feed: 4 = finita, 3 = secondo tempo (gli altri valori non sono ancora verificati)
    const status = m ? Number(m.status) || 0 : 0;
    if (m && (m.finished === true || status === 4)) return { state: 'done', kickoff: kick, fromFeed: true };
    if (status === 3) return { state: 'live', kickoff: kick, fromFeed: true };
    if (ctx.now < kick) return { state: 'todo', kickoff: kick, fromFeed: !!m };
    const sh = m ? this._parseDate(m.sh) : null; // inizio secondo tempo
    const fine = sh ? sh + 55 * 60000 : kick + MATCH_MINUTES * 60000;
    return { state: ctx.now < fine ? 'live' : 'done', kickoff: kick, fromFeed: !!m };
  },

  /** Giocatore che deve ancora giocare: probabilità e stato dalle probabili formazioni. */
  _todo(p, ctx) {
    const out = { kind: 'todo', pct: null, xi: null, st: null, kickoff: null, opp: null };
    if (!p || !ctx.probOk) return out;
    const info = ProbabiliService.getInfo(p, ctx.STATE);
    out.pct = info.pct; out.xi = info.xi; out.st = info.st; out.opp = info.opp;
    out.kickoff = info.opp ? this._parseDate(info.opp.date) : null;
    out.probKnown = info.known;
    return out;
  },

  _team(teamId, lineups, playersById, ctx) {
    const info = this._teamInfo(teamId);
    let lineup = lineups?.[teamId];
    if (!lineup) {
      const k = Object.keys(lineups || {}).find(x => lineups[x] && String(lineups[x].teamId) === String(teamId));
      if (k) lineup = lineups[k];
    }
    if (!lineup || !Array.isArray(lineup.titolari)) return { id: teamId, info, lineup: null, tit: [], pan: [] };
    return {
      id: teamId,
      info,
      lineup,
      tit: lineup.titolari.map(id => this._player(id, playersById, ctx)),
      pan: (lineup.panchina || []).map(id => this._player(id, playersById, ctx))
    };
  },

  /** Punteggio "effettivo" di un giocatore: reale oppure simulato (simState: di default la simulazione della pagina Live). null = senza voto. */
  _score(pl, sim, simState = this._sim) {
    if (sim) {
      const o = simState.overrides[pl.id];
      if (o !== undefined) return o; // null = s.v. simulato
      if (pl.kind === 'voto') return { voto: pl.voto, fv: pl.fv };
      if (simState.six && (pl.kind === 'todo' || pl.kind === 'playing' || pl.kind === 'wait') && pl.st !== 'squal' && pl.st !== 'inf') {
        return { voto: 6, fv: 6, six: true };
      }
      return null;
    }
    return pl.kind === 'voto' ? { voto: pl.voto, fv: pl.fv } : null;
  },

  /**
   * Totali di una squadra.
   * withSubs: applica le sostituzioni dalla panchina (risultato finale / simulato),
   * altrimenti somma solo i titolari (parziale).
   */
  _totals(team, { sim = false, withSubs = false, simState = this._sim } = {}) {
    if (!team.lineup) return null;
    const all = new Map([...team.tit, ...team.pan].map(p => [p.id, p]));
    const score = (id) => { const p = all.get(String(id)); return p ? this._score(p, sim, simState) : null; };

    if (!withSubs) {
      let voti = 0, fv = 0, n = 0;
      team.tit.forEach(p => { const s = this._score(p, sim, simState); if (s) { voti += s.voto; fv += s.fv; n++; } });
      return { voti, fv, n, subs: [] };
    }

    const res = CalcoloMatchService.applicaSostituzioni(
      team.tit.map(p => p.id), team.pan.map(p => p.id),
      (id) => all.get(String(id))?.role,
      (id) => { const s = score(id); return s ? s.fv : null; }
    );
    let voti = 0, n = 0;
    res.slots.forEach(sl => { if (sl.score !== null) { voti += score(sl.id)?.voto || 0; n++; } });
    const mod = CalcoloMatchService.calcolaModificatoreDifesa(
      res.slots, team.tit.map(p => p.id),
      (id) => all.get(String(id))?.role,
      (id) => score(id)?.voto
    );
    return { voti, fv: res.totale + mod.valore, n, subs: res.sostituzioni, mod };
  },

  // ------------------------------------------------------------------
  // Markup
  // ------------------------------------------------------------------
  _matchMarkup({ mode, homeId, awayId, lineups, players, votes, gwReale, couple, liveMatches }) {
    const playersById = new Map((players || []).filter(p => p && p.id !== undefined).map(p => [String(p.id), p]));
    const ctx = this._ctx({ mode, votes, playersById, gwReale, liveMatches });
    const home = this._team(homeId, lineups, playersById, ctx);
    const away = this._team(awayId, lineups, playersById, ctx);
    const isLive = mode === 'live';
    // visuale: nel live parte sempre da Colonne (lo stadio si apre a tutto schermo col pulsante nel riquadro del punteggio)
    const view = isLive ? (this._liveView || 'colonne') : this.view;
    const sim = isLive && this._sim.on && view !== 'stadio'; // nella visuale Stadio niente simulazione

    // Parziale (solo titolari) o finale (con sostituzioni)
    const withSubs = mode === 'past';
    const tH = this._totals(home, { withSubs });
    const tA = this._totals(away, { withSubs });

    // Sostituzioni da evidenziare: finale nel replay, simulate nel live
    let subsH = tH?.subs || [], subsA = tA?.subs || [];
    let simH = null, simA = null;
    if (sim) {
      simH = this._totals(home, { sim: true, withSubs: true });
      simA = this._totals(away, { sim: true, withSubs: true });
      subsH = simH?.subs || []; subsA = simA?.subs || [];
    }
    const subsMark = (subs) => ({ out: new Set(subs.map(s => String(s.out))), in: new Set(subs.map(s => String(s.in))) });
    const mH = subsMark(subsH), mA = subsMark(subsA);

    const header = this._headerMarkup({ mode, home, away, tH, tA, couple, updatedAt: ctx.updatedAt, ufficiali: ctx.ufficiali });
    const simBox = isLive && view !== 'stadio' ? this._simMarkup(home, away, simH, simA) : '';

    const content = view === 'stadio'
      ? this._stadiumMarkup(home, away, sim)
      : this._columnsMarkup(home, away, { sim, mH, mA });

    return `
      ${header}
      ${simBox}
      ${content}
      ${isLive && view === 'stadio' ? '' : this._footerMarkup({ mode, home, away, tH, tA })}
    `;
  },

  _headerMarkup({ mode, home, away, tH, tA, couple, updatedAt, ufficiali }) {
    // maglia scelta con la formazione (prima o seconda); senza scelta la prima
    const kitOf = (t) => {
      const order = t.lineup?.kit === 2 ? [['kit2', 'Seconda maglia'], ['kit', 'Prima maglia']] : [['kit', 'Prima maglia'], ['kit2', 'Seconda maglia']];
      const hit = order.find(([f]) => t.info[f]);
      return hit ? { kit: t.info[hit[0]], label: hit[1] } : { kit: null, label: '' };
    };
    // maglie per la vista 3D (tocco sulla maglia): prima la squadra di casa, poi l'ospite
    // patch della competizione della partita (Patron → Divise): tutte, da sole sulla manica sinistra
    const comp = mode === 'live' ? this._getCompData() : this._viewer && this._viewer.comp;
    const compPatches = getCompPatchesOf(comp && comp.id).map(p => ({ id: p.id, url: p.url }));
    const setKey = `${home.id}|${away.id}`;
    const items = [home, away].map(t => ({ t, ...kitOf(t) })).filter(x => x.kit)
      .map(x => ({ kit: x.kit, crestUrl: x.t.info.logo || '', label: x.t.info.name, title: `${x.t.info.name} · ${x.label}`, id: String(x.t.id), compPatches }));
    (this._kitSets ||= {})[setKey] = items;
    const team = (t) => {
      const { kit, label: kitLabel } = kitOf(t);
      const kitIdx = items.findIndex(it => it.id === String(t.id));
      return `
      <div class="lv-team">
        <div class="lv-badge">
        ${t.info.logo
          ? `<img class="lv-logo" src="${esc(t.info.logo)}" alt="" loading="lazy">`
          : `<div class="lv-logo-ph">${esc((t.info.name || '?').charAt(0))}</div>`}
        ${kit ? kitImageHTML(kit, { crestUrl: t.info.logo || '', width: 160 }, `class="lv-kit" title="${kitLabel} · tocca per vederla in 3D" data-lv="kit3d" data-set="${esc(setKey)}" data-i="${kitIdx}"`) : ''}
        </div>
        <div class="lv-tname">${fitName(t.info.name, { maxSize: '.88rem' })}</div>
        ${t.info.owner ? `<div class="lv-towner">${esc(t.info.owner)}</div>` : ''}
        <div class="lv-tmod">${t.lineup?.modulo ? esc(t.lineup.modulo) : (t.lineup ? '' : 'senza formazione')}</div>
      </div>`;
    };

    let center = '';
    if (mode === 'live') {
      center = `
        ${ufficiali
          ? `<span class="lv-livechip" style="background:var(--accent);color:#0a0f1e;">VOTI UFFICIALI</span>`
          : `<span class="lv-livechip"><i></i>LIVE</span>`}
        <div class="lv-pts">${tH ? fmt(tH.fv) : '-'} - ${tA ? fmt(tA.fv) : '-'}</div>
        <div class="lv-pts-sub">Parziale titolari</div>
        ${updatedAt && !ufficiali ? `<div class="lv-pts-goals">voti delle ${new Date(updatedAt).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}</div>` : ''}`;
    } else if (mode === 'past') {
      const gH = couple?.goalHome ?? couple?.homeScore ?? (tH ? CalcoloMatchService.calcolaGol(tH.fv) : null);
      const gA = couple?.goalAway ?? couple?.awayScore ?? (tA ? CalcoloMatchService.calcolaGol(tA.fv) : null);
      const pH = couple?.punteggioFinaleHome ?? tH?.fv;
      const pA = couple?.punteggioFinaleAway ?? tA?.fv;
      center = `
        <div class="lv-pts">${gH ?? '-'} - ${gA ?? '-'}</div>
        <div class="lv-pts-sub">Risultato finale</div>
        <div class="lv-pts-goals">${fmt(pH)} - ${fmt(pA)} pt</div>`;
    } else {
      center = `<div class="lv-pts">VS</div><div class="lv-pts-sub">Da giocare</div>`;
    }
    const stadioBtn = mode === 'live' ? `<button class="lv-stadio-btn" data-lv="stadio3d"><i class="ri-football-line"></i> Visualizzazione stadio</button>` : '';
    return `<div class="lv-head">${team(home)}<div class="lv-score">${center}</div>${team(away)}${stadioBtn}</div>`;
  },

  _simMarkup(home, away, simH, simA) {
    const s = this._sim;
    const edits = Object.keys(s.overrides).length;
    if (!s.on) {
      return `
        <div class="lv-sim">
          <div class="lv-sim-top">
            <div class="lv-sim-title"><i class="ri-magic-line"></i> Simula partita</div>
            <button class="lv-btn prim" data-lv="sim-toggle"><i class="ri-play-line"></i> Simula</button>
          </div>
        </div>`;
    }
    const g = (t) => t ? CalcoloMatchService.calcolaGol(t.fv) : '-';
    return `
      <div class="lv-sim on">
        <div class="lv-sim-top">
          <div class="lv-sim-title"><i class="ri-magic-line"></i> Simulazione</div>
          <button class="lv-btn" data-lv="sim-toggle"><i class="ri-close-line"></i> Chiudi</button>
        </div>
        <div class="lv-sim-body">
          <div class="lv-sim-res">
            <div><div class="g">${g(simH)}</div><div class="p">${simH ? fmt(simH.fv) : '-'} pt</div></div>
            <div class="mid">Risultato<br>simulato</div>
            <div><div class="g">${g(simA)}</div><div class="p">${simA ? fmt(simA.fv) : '-'} pt</div></div>
          </div>
          <div class="lv-sim-row">
            <label><input type="checkbox" data-lv="sim-six" ${s.six ? 'checked' : ''}> 6 a chi deve ancora giocare</label>
          </div>
          <div class="lv-sim-row">
            <i class="ri-hand-coin-line" style="color:var(--accent);"></i> Tocca il voto di un giocatore per modificarlo (anche chi ha già giocato).
            ${edits ? `<button class="lv-btn" data-lv="sim-reset" style="margin-left:auto;"><i class="ri-arrow-go-back-line"></i> Annulla modifiche (${edits})</button>` : ''}
          </div>
          <div class="lv-sim-row" style="font-size:.7rem; color:var(--text3);font-family:var(--font-text3,inherit);">Il risultato simulato applica le sostituzioni dalla panchina (stesso ruolo) per chi resta senza voto.</div>
        </div>
      </div>`;
  },

  _columnsMarkup(home, away, { sim, mH, mA }) {
    const rows = (a, b, ma, mb) => {
      const n = Math.max(a.length, b.length);
      let html = '';
      for (let i = 0; i < n; i++) {
        html += `<div class="lv-row">${this._halfMarkup(a[i], 'home', sim, ma, home)}${this._halfMarkup(b[i], 'away', sim, mb, away)}</div>`;
      }
      return html;
    };
    const noLineup = (!home.lineup || !away.lineup)
      ? `<div class="lv-row">${!home.lineup ? '<div class="lv-half empty" style="justify-content:center;color:var(--text3);font-family:var(--font-text3,inherit);font-size:.75rem;">Formazione non inserita</div>' : '<div></div>'}${!away.lineup ? '<div class="lv-half empty" style="justify-content:center;color:var(--text3);font-family:var(--font-text3,inherit);font-size:.75rem;">Formazione non inserita</div>' : '<div></div>'}</div>`
      : '';
    return `
      <div class="lv-rows" style="margin-top:.8rem;">
        ${noLineup}
        ${rows(home.tit, away.tit, mH, mA)}
      </div>
      ${(home.pan.length || away.pan.length) ? `
        <div class="lv-sec">Panchina</div>
        <div class="lv-rows">${rows(home.pan, away.pan, mH, mA)}</div>` : ''}
    `;
  },

  /** Fascia da capitano (della squadra) se il giocatore è il capitano della formazione */
  _captainMark(team, pl, cls, height) {
    const cap = team && team.lineup && team.lineup.capitano;
    if (!cap || !pl || String(cap) !== String(pl.id)) return '';
    return `<span class="${cls}">${captainBandSVG(team.info && team.info.captainBand, { height })}</span>`;
  },

  _halfMarkup(pl, side, sim, marks, team) {
    if (!pl) return `<div class="lv-half ${side} empty"></div>`;
    const out = marks?.out.has(pl.id);
    const inn = marks?.in.has(pl.id);
    const simOv = sim ? this._sim.overrides[pl.id] : undefined; // eventi simulati a mano
    const photo = pl.photo
      ? `<img src="${esc(pl.photo)}" alt="" loading="lazy" decoding="async" onerror="this.remove()">`
      : `<span class="lv-ph-r">${esc(pl.role)}</span>`;
    return `
      <div class="lv-half ${side}${out ? ' out' : ''}${inn ? ' in' : ''}" data-player-id="${esc(pl.id)}">
        <div class="lv-ph">${photo}<span class="lv-role rbadge r${esc(pl.role)}">${esc(pl.role)}</span>${this._captainMark(team, pl, 'lv-cap', 13)}</div>
        <div class="lv-info">
          <div class="lv-name">${esc(pl.name)}</div>
          <div class="lv-evs">${this._eventsMarkup(simOv ? { ...pl, ev: simOv.ev || {} } : pl, { out, inn })}</div>
        </div>
        ${this._boxMarkup(pl, sim)}
      </div>`;
  },

  _eventsMarkup(pl, { out, inn }) {
    const ev = pl.ev || {};
    const rep = (n, html) => Array.from({ length: Math.min(n, 5) }, () => html).join('');
    let h = '';
    if (ev.gol) h += rep(ev.gol, `<i class="lv-ev ri-football-fill" title="Gol"></i>`);
    if (ev.rigore_segnato) h += rep(ev.rigore_segnato, `<span class="lv-chip ok" title="Rigore segnato">R</span>`);
    if (ev.assist) h += rep(ev.assist, EV_ICONS.assist.replace('lv-ico', 'lv-ico as'));
    if (ev.rigore_parato) h += rep(ev.rigore_parato, `<i class="lv-ev ri-shield-check-fill" title="Rigore parato"></i>`);
    if (ev.porta_inviolata) h += EV_ICONS.porta_inviolata.replace('lv-ico', 'lv-ico ok');
    if (ev.gol_subito) h += rep(ev.gol_subito, EV_ICONS.gol_subito.replace('lv-ico', 'lv-ico bad'));
    if (ev.autogol) h += rep(ev.autogol, EV_ICONS.autogol.replace('lv-ico', 'lv-ico bad'));
    if (ev.rigore_sbagliato) h += rep(ev.rigore_sbagliato, `<span class="lv-chip bad" title="Rigore sbagliato">RS</span>`);
    if (ev.ammonizione) h += `<span class="lv-card y" title="Ammonizione"></span>`;
    if (ev.espulsione) h += `<span class="lv-card r" title="Espulsione"></span>`;
    // Ingresso / uscita nella partita di Serie A
    if (pl.subIn) h += `<i class="ri-arrow-up-fill lv-arr-in" title="Subentrato"></i>`;
    if (pl.subOut) h += `<i class="ri-arrow-down-fill lv-arr-out" title="Sostituito"></i>`;
    // Sostituzione al fantacalcio (dalla panchina)
    if (inn) h += `<span class="lv-chip ok" title="Entra dalla panchina">IN</span>`;
    if (out) h += `<span class="lv-chip bad" title="Sostituito dalla panchina">OUT</span>`;
    return h;
  },

  _kickLabel(ts) {
    if (!ts) return '';
    const d = new Date(ts);
    const days = ['dom', 'lun', 'mar', 'mer', 'gio', 'ven', 'sab'];
    return `${days[d.getDay()]}<br>${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  },

  _boxMarkup(pl, sim) {
    const editable = sim ? ` editable" data-lv="edit" data-pid="${esc(pl.id)}` : '';
    const vote = (v, f, cls = '') => `<div class="lv-box vote ${cls}${editable}"><span class="v">${fmt(v)}</span><span class="f">${fmt(f)}</span></div>`;

    if (sim) {
      const o = this._sim.overrides[pl.id];
      if (o === null) return `<div class="lv-box sv sim${editable}" title="s.v. (simulato)">S.V.</div>`;
      if (o !== undefined) return vote(o.voto, o.fv, 'sim');
      const s = this._score(pl, true);
      if (s?.six) return vote(6, 6, 'sim');
    }

    switch (pl.kind) {
      case 'voto':
        return vote(pl.voto, pl.fv, pl.live ? 'live' : '');
      case 'sv':
        return `<div class="lv-box sv${editable}" title="Senza voto">S.V.</div>`;
      case 'playing':
        return `<div class="lv-box playing${editable}" title="Partita in corso: non ancora entrato / senza voto"><i class="ri-timer-flash-line"></i></div>`;
      case 'wait':
        return `<div class="lv-box wait${editable}" title="Partita finita: voti in arrivo"><i class="ri-hourglass-line"></i></div>`;
      default: { // todo: deve ancora giocare
        if (pl.st === 'squal') return `<div class="lv-box todo-out${editable}" title="Squalificato"><i class="ri-forbid-line"></i></div>`;
        if (pl.st === 'inf') return `<div class="lv-box todo-inf${editable}" title="Infortunato"><i class="ri-first-aid-kit-fill"></i></div>`;
        if (pl.pct !== null && pl.pct !== undefined) {
          if (pl.xi === 'tit' && pl.pct >= 45) return `<div class="lv-box todo-tit${editable}" title="Titolare nelle probabili">${pl.pct}%</div>`;
          if (pl.xi === 'tit' || pl.pct < 20) return `<div class="lv-box todo-low${editable}" title="Probabilità di giocare">${pl.pct}%</div>`;
          return `<div class="lv-box todo-pan${editable}" title="In panchina nelle probabili"><i class="ri-arrow-up-s-fill"></i>${pl.pct}%</div>`;
        }
        if (pl.probKnown) return `<div class="lv-box todo-out${editable}" title="Non presente nelle probabili formazioni"><i class="ri-forbid-line"></i></div>`;
        return `<div class="lv-box todo-time${editable}" title="Deve ancora giocare">${pl.kickoff ? this._kickLabel(pl.kickoff) : '<i class="ri-time-line"></i>'}</div>`;
      }
    }
  },

  /**
   * Visuale stadio: lo stadio 3D della squadra di casa (o quello di base) con le due squadre schierate; qui solo il posto
   * dove va la vista 3D (_mount3D la sposta lì dopo ogni ridisegno, senza ricrearla) e i nomi delle squadre.
   */
  _stadiumMarkup(home, away, sim) {
    this._lv3dData = { home, away, sim };
    const side = (t, c) => `<span><i style="background:${c}"></i>${esc(t.info.name)}${t.lineup && t.lineup.modulo ? ` <small>(${esc(t.lineup.modulo)})</small>` : ''}</span>`;
    const miss = [home, away].filter(t => !t.lineup).map(t => esc(t.info.name));
    return `
      <div class="lv3d-wrap">
        <div class="lv3d-teams">${side(home, this._teamColor(home, 0))}${side(away, this._teamColor(away, 1))}</div>
        ${miss.length ? `<div class="lv3d-note">Formazione non inserita: ${miss.join(', ')}</div>` : ''}
        <div data-lv3d></div>
      </div>`;
  },

  /** Colore della squadra in campo: quello della maglia scelta con la formazione (o un blu / rosso di ripiego). */
  _teamColor(t, i) {
    const kit = t.lineup?.kit === 2 ? t.info.kit2 || t.info.kit : t.info.kit || t.info.kit2;
    const c = kit && kit.colors && kit.colors.base;
    return /^#[0-9a-f]{6}$/i.test(String(c || '')) ? c : (i ? '#d0122d' : '#1e5bb8');
  },

  /**
   * Posizioni in campo (metri, centro del campo nell'origine) dei titolari: la squadra di casa nella metà x < 0, quella
   * in trasferta nella metà x > 0; per reparto dalla porta verso il centrocampo, distribuiti sulla larghezza.
   */
  _pitchSpots(t, sideSign) {
    const L = PITCH_SIZE.l / 2, W = PITCH_SIZE.w, depth = { P: L - 4, D: L - 17, C: L - 32, A: L - 45 };
    const byRole = { P: [], D: [], C: [], A: [] };
    t.tit.forEach(p => { (byRole[p.role] || byRole.C).push(p); });
    const out = [];
    ['P', 'D', 'C', 'A'].forEach(role => {
      const list = byRole[role], n = list.length;
      list.forEach((p, i) => {
        const z = n === 1 ? 0 : (-0.5 + (i + 0.5) / n) * W * (n > 3 ? 0.84 : 0.62);
        out.push({ p, x: sideSign * depth[role], z: sideSign * z });
      });
    });
    return out;
  },

  /** Stadio 3D della visuale stadio: lo crea la prima volta e poi lo sposta nel posto nuovo a ogni ridisegno. */
  _mount3D(root) {
    const slot = root && root.querySelector('[data-lv3d]');
    if (!slot || !this._lv3dData) { this._dispose3D(); return; }
    let V = this._lv3d;
    if (!V) {
      const el = document.createElement('div');
      el.className = 'lv3d';
      el.innerHTML = `
        <div class="lv3d-stage"></div>
        <div class="lv3d-ov"></div>
        <div class="lv3d-head"></div>
        <div class="lv3d-load">Costruzione dello stadio…</div>
        <div class="lv3d-bar">
          <button data-v3="pitch" class="on">Campo</button>
          <button data-v3="aerial">Aerea</button>
          <button data-v3="stand">Tribuna</button>
          <button data-v3="night">Notte</button>
          <button data-v3="ext">Togli copertura</button>
          <button data-v3="head" class="on">Pannello</button>
          <button data-v3="in" aria-label="Avvicina">＋</button>
          <button data-v3="out" aria-label="Allontana">−</button>
          <button data-v3="full" aria-label="Schermo intero"><i class="ri-fullscreen-line"></i></button>
        </div>`;
      const viewer = createStadiumViewer(el.querySelector('.lv3d-stage'), { zoom: true });
      // città e cielo intorno allo stadio; giorno o notte secondo l'ora (notte dalle 20 alle 8), controllata ogni minuto
      const nightNow = () => { const h = new Date().getHours(); return h >= 20 || h < 8; };
      V = this._lv3d = { el, viewer, ov: el.querySelector('.lv3d-ov'), labels: new Map(), night: nightNow(), ext: true, full: false, stKey: null, spots: [], loaded: false };
      viewer.setCity(true);
      viewer.setNight(V.night);
      el.querySelector('[data-v3="night"]').textContent = V.night ? 'Giorno' : 'Notte';
      V.clockNight = V.night;
      V.clock = setInterval(() => {
        const n = nightNow();
        if (n === V.clockNight) return;
        V.clockNight = n; V.night = n;
        viewer.setNight(n);
        const nb = el.querySelector('[data-v3="night"]');
        if (nb) nb.textContent = n ? 'Giorno' : 'Notte';
      }, 60000);
      V.ov.style.visibility = 'hidden';
      viewer.onFrame((project, visible) => this._place3D(project, visible));
      el.addEventListener('click', (e) => {
        const b = e.target.closest('[data-v3]');
        if (!b) return;
        const a = b.dataset.v3;
        if (a === 'in') viewer.zoomBy(0.75);
        else if (a === 'out') viewer.zoomBy(1 / 0.75);
        else if (a === 'night') { V.night = !V.night; b.textContent = V.night ? 'Giorno' : 'Notte'; viewer.setNight(V.night); }
        else if (a === 'ext') { V.ext = !V.ext; b.textContent = V.ext ? 'Togli copertura' : 'Rimetti copertura'; b.classList.toggle('on', !V.ext); viewer.setExterior(V.ext); }
        else if (a === 'full') this._full3D(!V.full);
        else if (a === 'head') {
          V.headOff = !V.headOff; el.classList.toggle('no-head', V.headOff); b.classList.toggle('on', !V.headOff);
          if (el.querySelector('[data-v3="pitch"].on')) viewer.framePitch(this._pitchOpts());
        }
        else {
          el.querySelectorAll('[data-v3="pitch"],[data-v3="aerial"],[data-v3="stand"]').forEach(x => x.classList.toggle('on', x === b));
          if (a === 'pitch') viewer.framePitch(this._pitchOpts()); else viewer.setView(a);
        }
      });
      // tocco breve su un giocatore: la sua scheda (le etichette non prendono il dito, così si può girare ovunque)
      let down = null;
      el.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, t: Date.now() }; });
      el.addEventListener('pointerup', (e) => {
        if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8 || Date.now() - down.t > 450 || e.target.closest('.lv3d-bar')) { down = null; return; }
        down = null;
        const hit = [...V.labels.values()].find(l => { const r = l.getBoundingClientRect(); return e.clientX > r.left - 4 && e.clientX < r.right + 4 && e.clientY > r.top - 4 && e.clientY < r.bottom + 4; });
        if (hit) hit.click();
      });
    }
    slot.appendChild(V.el);
    // live: lo stadio si vede solo a tutto schermo, col riquadro del punteggio in alto (copia di quello della pagina)
    if (root.id === 'live-match-container') {
      const head = root.querySelector('.lv-head'), box = V.el.querySelector('.lv3d-head');
      if (box) box.innerHTML = head ? head.outerHTML : '';
      if (!V.full) this._full3D(true);
    }

    // stadio della squadra di casa (o quello di base): si ricostruisce solo se cambia
    const { home, away, sim } = this._lv3dData;
    const team = (window.STATE?.teams || []).find(x => String(x.id) === String(home.id));
    const stadium = team && team.stadium ? team.stadium : defaultStadium();
    const stKey = `${home.id}|${JSON.stringify(stadium)}`;
    if (V.stKey !== stKey) {
      const first = V.stKey === null;
      V.stKey = stKey;
      V.viewer.update(stadium, { logo: team && team.logo || '' }).then(() => {
        const l = V.el.querySelector('.lv3d-load');
        if (l) l.remove();
        // le etichette dei giocatori compaiono solo con lo stadio pronto (prima finirebbero in posti a caso)
        V.loaded = true;
        V.ov.style.visibility = '';
        if (first || V.el.querySelector('[data-v3="pitch"].on')) V.viewer.framePitch(this._pitchOpts());
        V.firstFrame = true;
      }).catch(err => console.error('Stadio live:', err));
    }

    // tifosi sugli spalti coi colori delle due squadre (gli ospiti in una parte della curva)
    // con le bandiere e le coreografie salvate nello stadio della squadra di casa
    const fans = stadium.fans || null, crowdKey = `${this._teamColor(home, 0)}|${this._teamColor(away, 1)}|${JSON.stringify(fans)}`;
    if (V.crowdKey !== crowdKey) { V.crowdKey = crowdKey; V.viewer.setCrowd({ home: this._teamColor(home, 0), away: this._teamColor(away, 1), fans: normalizeFans(fans) }); }

    // maxischermi: i loghi delle due squadre e, al centro, quello della competizione
    const S = window.STATE || {}, comps = Array.isArray(S.competitions) ? S.competitions : Object.values(S.competitions || {});
    const comp = comps.find(c => c && String(c.id) === String(S.currentCompetition));
    const scrLogos = { home: home.info?.logo || '', away: away.info?.logo || '', center: (comp && String(comp.logo || '').trim()) || '' };
    const scrKey = JSON.stringify(scrLogos);
    if (V.scrKey !== scrKey) { V.scrKey = scrKey; V.viewer.setScreenLogos(scrLogos); }

    // giocatori: segnaposti nel 3D ed etichette (foto, nome, fantavoto) sopra
    const spots = [...this._pitchSpots(home, -1).map(s => ({ ...s, t: home, c: this._teamColor(home, 0) })), ...this._pitchSpots(away, 1).map(s => ({ ...s, t: away, c: this._teamColor(away, 1) }))];
    V.spots = spots;
    V.viewer.setMarkers(spots.map(s => ({ x: s.x, z: s.z, color: s.c })));
    const keep = new Set();
    spots.forEach(({ p, t, c }) => {
      const key = `${t.id}|${p.id}`;
      keep.add(key);
      let lab = V.labels.get(key);
      if (!lab) { lab = document.createElement('div'); lab.className = 'lv3d-p'; V.ov.appendChild(lab); V.labels.set(key, lab); }
      const role = (p.role || 'C').toLowerCase(), s = this._score(p, sim);
      const scoreTag = s ? `<span class="lf-score ${p.live ? 'live' : ''}">${fmt(s.fv)}</span>` : (p.kind === 'sv' ? `<span class="lf-score sv">s.v.</span>` : '');
      const shirt = p.photo
        ? `<div class="lf-shirt has-png" style="background-image:url('${esc(p.photo)}')">`
        : `<div class="lf-shirt is-circle" style="background-color:var(--role-${role});color:var(--role-${role}-text)">${esc(p.role || '')}`;
      lab.dataset.playerId = p.id;
      lab.style.setProperty('--lv3d-c', c);
      // sticker di bonus e malus (gol, assist, cartellini...) sotto il nome, come nella lista
      const simOv = sim ? this._sim.overrides[p.id] : undefined;
      const evs = this._eventsMarkup(simOv ? { ...p, ev: simOv.ev || {} } : p, { out: false, inn: false });
      lab.innerHTML = `${shirt}${scoreTag}${this._captainMark(t, p, 'lf-cap', 15)}</div><div class="lf-name">${esc(p.name)}</div>${evs ? `<div class="lv3d-evs">${evs}</div>` : ''}`;
    });
    V.labels.forEach((lab, key) => { if (!keep.has(key)) { lab.remove(); V.labels.delete(key); } });
  },

  /** Posiziona le etichette dei giocatori sopra i segnaposti (dopo ogni disegno dello stadio). */
  _place3D(project, visible) {
    const V = this._lv3d;
    if (!V || !V.loaded) return;
    const c0 = project(0, 0, 0), c1 = project(0, 0, 10);
    // grandezza delle etichette: con lo zoom crescono un poco (non troppo, per non coprire il campo)
    const ppm = Math.hypot(c1.x - c0.x, c1.y - c0.y) / 10, k = Math.max(0.5, Math.min(1.25, ppm / 6));
    V.spots.forEach(({ p, t, x, z }) => {
      const lab = V.labels.get(`${t.id}|${p.id}`);
      if (!lab) return;
      // nascosta se davanti c'è il tetto (o uno spalto, un muro): i giocatori non si vedono attraverso la copertura
      const q = project(x, 2.4, z), seen = q.ok && (!visible || visible(x, 2.4, z) || visible(x, 0.9, z));
      lab.style.display = seen ? '' : 'none';
      lab.style.transform = `translate(${q.x}px, ${q.y}px) translate(-50%, -78%) scale(${k})`;
    });
  },

  /**
   * Inquadratura "Campo": a tutto schermo inclinata come vista da dietro la porta, nello spazio libero tra il riquadro
   * del punteggio (se c'è) e i pulsanti in basso; nello stadio dentro la pagina dall'alto.
   */
  _pitchOpts() {
    const V = this._lv3d;
    if (!V || !V.full) return {};
    const r = V.el.getBoundingClientRect(), H = Math.max(1, r.height);
    const head = V.el.querySelector('.lv3d-head'), bar = V.el.querySelector('.lv3d-bar');
    const hr = head && !V.headOff && head.getClientRects().length ? head.getBoundingClientRect() : null;
    // spazio in più sopra: l'etichetta del portiere lontano sta sopra la sua porta
    const top = (hr ? hr.bottom - r.top : 0) / H + 72 / H;
    const bottom = bar ? (r.bottom - bar.getBoundingClientRect().top) / H + 0.01 : 0.12;
    return { tilt: 17, top: Math.min(0.45, top), bottom: Math.min(0.3, bottom) };
  },

  _full3D(on, { silent = false } = {}) {
    const V = this._lv3d;
    if (!V) return;
    V.full = on;
    V.el.classList.toggle('full', on);
    const b = V.el.querySelector('[data-v3="full"]');
    if (b) { b.innerHTML = on ? '<i class="ri-arrow-left-line"></i> Indietro' : '<i class="ri-fullscreen-line"></i>'; b.classList.toggle('lv3d-back', on); }
    if (on) BackNav.push('live-3d-full', () => this._full3D(false));
    else BackNav.pop('live-3d-full');
    if (this._fab) this._placeFab();
    // live: chiudendo lo stadio si torna alle colonne
    if (!on && !silent && this._liveView === 'stadio' && V.el.closest('#live-match-container')) {
      this._liveView = 'colonne';
      this.render();
    }
  },

  _dispose3D() {
    const V = this._lv3d;
    if (!V) return;
    if (V.full) this._full3D(false, { silent: true });
    clearInterval(V.clock);
    V.viewer.dispose();
    V.el.remove();
    this._lv3d = null;
  },

  _footerMarkup({ mode, home, away, tH, tA }) {
    const title = mode === 'past' ? 'Totale finale' : (mode === 'live' ? 'Totale parziali' : 'Formazioni');
    const sent = (t) => {
      if (!t.lineup) return 'Formazione non inserita';
      const ts = Number(t.lineup.timestamp);
      return ts ? `Formazione inviata<br>${new Date(ts).toLocaleString('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' })}` : 'Formazione inviata';
    };
    // Modificatore difesa: punti (con segno) e, al tocco/hover, la media o il motivo per cui non vale
    const modTxt = (t) => !t?.mod?.attivo ? '-' : `${t.mod.valore > 0 ? '+' : ''}${fmt(t.mod.valore)}`;
    const modTitle = (t) => !t?.mod?.attivo ? '' : (t.mod.media !== undefined ? `Media portiere + 3 difensori: ${fmt(t.mod.media)}` : `Non applicato: ${t.mod.motivo}`);
    const totals = mode === 'next' ? '' : `
      <div class="lv-tot"><span class="n">${tH ? fmt(tH.voti) : '-'}</span><span class="l">solo voti</span><span class="n">${tA ? fmt(tA.voti) : '-'}</span></div>
      <div class="lv-tot"><span class="n b">${tH ? fmt(tH.fv) : '-'}</span><span class="l">con bonus/malus</span><span class="n b">${tA ? fmt(tA.fv) : '-'}</span></div>
      ${mode === 'live' ? `<div class="lv-tot"><span class="n" style="font-size:.85rem;">${tH ? tH.n : 0}/11</span><span class="l">a referto</span><span class="n" style="font-size:.85rem;">${tA ? tA.n : 0}/11</span></div>` : ''}
      ${mode === 'past' && (tH?.mod?.attivo || tA?.mod?.attivo) ? `<div class="lv-tot"><span class="n" style="font-size:.85rem;" title="${esc(modTitle(tH))}">${modTxt(tH)}</span><span class="l">mod. difesa</span><span class="n" style="font-size:.85rem;" title="${esc(modTitle(tA))}">${modTxt(tA)}</span></div>` : ''}
      ${mode === 'past' ? `<div style="text-align:center;font-size:.66rem;color:var(--text3);font-family:var(--font-text3,inherit);margin-top:.3rem;">Totali con le sostituzioni dalla panchina${tH?.mod?.attivo || tA?.mod?.attivo ? ' e il modificatore difesa' : ''}</div>` : ''}`;
    return `
      <div class="lv-foot" style="margin-top:1.6rem;">
        <span class="lv-foot-title">${title}</span>
        ${totals}
        <div class="lv-sent"><div>${sent(home)}</div><div>${sent(away)}</div></div>
        ${mode === 'past' ? '' : this._legendMarkup(mode)}
      </div>`;
  },

  _legendMarkup(mode) {
    const items = [];
    if (mode === 'live') {
      items.push(`<span><span class="lv-box vote"><span class="v">6</span><span class="f">7</span></span> voto / fantavoto</span>`);
      items.push(`<span><span class="lv-box vote live"><span class="v">6</span><span class="f">6</span></span> in campo ora</span>`);
      items.push(`<span><span class="lv-box sv">S.V.</span> senza voto (ha giocato poco o non è entrato)</span>`);
      items.push(`<span><span class="lv-box playing"><i class="ri-timer-flash-line"></i></span> partita in corso, non ancora entrato</span>`);
      items.push(`<span><span class="lv-box wait"><i class="ri-hourglass-line"></i></span> voti in arrivo</span>`);
    }
    items.push(`<span><span class="lv-box todo-tit">90%</span> deve ancora giocare: titolare</span>`);
    items.push(`<span><span class="lv-box todo-pan"><i class="ri-arrow-up-s-fill"></i>%</span> parte dalla panchina</span>`);
    items.push(`<span><span class="lv-box todo-inf"><i class="ri-first-aid-kit-fill"></i></span> infortunato</span>`);
    items.push(`<span><span class="lv-box todo-out"><i class="ri-forbid-line"></i></span> squalificato / non convocato</span>`);
    if (mode !== 'next') {
      items.push(`<span><i class="lv-ev ri-football-fill"></i> gol</span>`);
      items.push(`<span>${EV_ICONS.assist.replace('lv-ico', 'lv-ico as')} assist</span>`);
      items.push(`<span>${EV_ICONS.porta_inviolata.replace('lv-ico', 'lv-ico ok')} porta inviolata</span>`);
      items.push(`<span>${EV_ICONS.gol_subito.replace('lv-ico', 'lv-ico bad')} gol subito</span>`);
      items.push(`<span>${EV_ICONS.autogol.replace('lv-ico', 'lv-ico bad')} autogol</span>`);
    }
    return `<div class="lv-legend">${items.join('')}</div>`;
  },

  // ------------------------------------------------------------------
  // Editor del voto simulato
  // ------------------------------------------------------------------
  _closeEditor() {
    document.getElementById('lv-editor')?.remove();
  },

  _findPlayerForEdit(pid) {
    const d = this._data;
    const list = d ? this._playersList(d.players) : this._playersList(window.STATE?.players);
    const p = list.find(x => String(x.id) === String(pid));
    if (!p) return null;
    const votes = d?.votes || {};
    const playersById = new Map([[String(p.id), p]]);
    const ctx = this._ctx({ mode: 'live', votes, playersById, gwReale: d?.gwReale, liveMatches: d?.liveMatches });
    return this._player(pid, playersById, ctx);
  },

  _openEditor(pid, rerender) {
    this._closeEditor();
    const pl = this._findPlayerForEdit(pid);
    if (!pl) return;
    const cur = this._sim.overrides[pid];
    const start = cur !== undefined
      ? (cur ? { voto: cur.voto, ev: { ...(cur.ev || {}) } } : { voto: 6, ev: {} })
      : { voto: pl.kind === 'voto' ? pl.voto : 6, ev: { ...(pl.ev || {}) } };
    const state = { voto: start.voto, ev: start.ev };

    const keys = Object.keys(EVENTI);
    const el = document.createElement('div');
    el.id = 'lv-editor';
    const draw = () => {
      const fv = this._fantavoto(state.voto, state.ev);
      el.innerHTML = `
        <div class="lv-ed lv-wrap" role="dialog" aria-modal="true" aria-label="Modifica voto simulato">
          <div class="lv-ed-h">
            <div><b>${esc(pl.name)}</b><small>${esc(pl.club)} · ${esc(pl.role)} · voto simulato</small></div>
            <button class="lv-ed-x" data-ed="close" aria-label="Chiudi"><i class="ri-close-line"></i></button>
          </div>
          <div class="lv-ed-v">
            <button data-ed="v-" aria-label="Diminuisci voto">−</button>
            <div class="val">${fmt(state.voto)}</div>
            <button data-ed="v+" aria-label="Aumenta voto">+</button>
          </div>
          <div class="lv-ed-g">
            ${keys.map(k => `
              <div class="lv-ed-e">
                <span>${EV_LABEL[k]} <small>${RULE_MATCH[k] > 0 ? '+' : ''}${RULE_MATCH[k]}</small></span>
                <div><button data-ed="e-" data-k="${k}" aria-label="Meno">−</button><b>${state.ev[k] || 0}</b><button data-ed="e+" data-k="${k}" aria-label="Più">+</button></div>
              </div>`).join('')}
          </div>
          <div class="lv-ed-fv">Fantavoto: <b>${fmt(fv)}</b></div>
          <div class="lv-ed-a">
            <button class="lv-btn" data-ed="reset"><i class="ri-arrow-go-back-line"></i> Reale</button>
            <button class="lv-btn" data-ed="sv">S.V.</button>
            <button class="lv-btn prim" data-ed="ok"><i class="ri-check-line"></i> Applica</button>
          </div>
        </div>`;
    };
    draw();
    document.body.appendChild(el);

    el.addEventListener('click', (e) => {
      if (e.target === el) { this._closeEditor(); return; }
      const b = e.target.closest('[data-ed]');
      if (!b) return;
      const a = b.dataset.ed;
      if (a === 'close') { this._closeEditor(); return; }
      if (a === 'v-') state.voto = Math.max(1, state.voto - 0.5);
      if (a === 'v+') state.voto = Math.min(10, state.voto + 0.5);
      if (a === 'e-' || a === 'e+') {
        const k = b.dataset.k;
        const n = Math.max(0, Math.min(9, (state.ev[k] || 0) + (a === 'e+' ? 1 : -1)));
        if (n) state.ev[k] = n; else delete state.ev[k];
        // portiere: la porta inviolata segue i gol subiti
        if (k === 'gol_subito' && pl.role === 'P') { if (n) delete state.ev.porta_inviolata; else state.ev.porta_inviolata = 1; }
      }
      if (a === 'reset') { delete this._sim.overrides[pid]; this._closeEditor(); rerender(); return; }
      if (a === 'sv') { this._sim.overrides[pid] = null; this._closeEditor(); rerender(); return; }
      if (a === 'ok') {
        this._sim.overrides[pid] = { voto: state.voto, fv: this._fantavoto(state.voto, state.ev), ev: { ...state.ev } };
        this._closeEditor(); rerender(); return;
      }
      draw();
    });
  }
};
