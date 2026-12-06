/**
 * CreditiSquadra.js — riquadro "Crediti" di una squadra: crediti restanti su quelli iniziali, barra della spesa e
 * giocatori per ruolo rispetto al massimo della rosa (Regole della lega, js/services/regoleLega.js).
 * Usato nella scheda della squadra (teams.js) e in Mercato → Rosa (mercato.js).
 */
import { creditiSquadra, ROLES } from '../services/regoleLega.js';

const STYLE_ID = 'crediti-squadra-style';

function injectStyle() {
  if (document.getElementById(STYLE_ID)) return;
  const s = document.createElement('style');
  s.id = STYLE_ID;
  s.textContent = `
    .cr-box { padding: .8rem .9rem; margin-bottom: .8rem; }
    .cr-top { display: flex; align-items: flex-end; justify-content: space-between; gap: .6rem; }
    .cr-big { font-family: 'DM Mono', monospace; font-size: 1.5rem; font-weight: 700; color: var(--accent); line-height: 1.1; }
    .cr-big.neg { color: var(--accent3, #ff5c5c); }
    .cr-big small { font-size: .8rem; color: var(--text2); font-weight: 600; }
    .cr-spent { font-size: .72rem; color: var(--text2); font-family: var(--font-sub, inherit); text-align: right; }
    .cr-bar { height: 6px; border-radius: 4px; background: var(--bg3); overflow: hidden; margin: .55rem 0 .6rem; }
    .cr-bar span { display: block; height: 100%; background: var(--accent); border-radius: 4px; }
    .cr-roles { display: grid; grid-template-columns: repeat(4, 1fr); gap: .35rem; }
    .cr-role { background: var(--bg3); border-radius: 8px; padding: .3rem .2rem; text-align: center; font-size: .72rem; color: var(--text2); }
    .cr-role b { display: block; font-size: .9rem; color: var(--text); font-family: 'DM Mono', monospace; }
    .cr-role.full b { color: var(--gold, #f5c518); }
    .cr-role.over b { color: var(--accent3, #ff5c5c); }
    .cr-note { font-size: .68rem; color: var(--text3); font-family: var(--font-text3, inherit); margin-top: .5rem; }
  `;
  document.head.appendChild(s);
}

const fmt = (n) => Number(n || 0).toLocaleString('it-IT');

/** HTML del riquadro crediti per la squadra teamId (STATE: players, regoleLega). */
export function creditiSquadraHTML(teamId, STATE) {
  injectStyle();
  const c = creditiSquadra(teamId, STATE.players, STATE.regoleLega);
  const pct = c.iniziali > 0 ? Math.min(100, Math.max(0, c.spesi / c.iniziali * 100)) : 0;
  const roles = ROLES.map(r => {
    const n = c.perRuolo[r], max = c.limiti[r];
    const cls = n > max ? 'over' : n === max ? 'full' : '';
    return `<div class="cr-role ${cls}"><b>${n}/${max}</b>${r}</div>`;
  }).join('');
  const note = c.senzaPrezzo
    ? `<div class="cr-note"><i class="ri-information-line"></i> ${c.senzaPrezzo} ${c.senzaPrezzo === 1 ? 'giocatore senza prezzo' : 'giocatori senza prezzo'}: il Patron lo imposta in Assegnazione calciatori.</div>`
    : '';
  return `
    <div class="card cr-box" data-th="team-credits">
      <div class="cr-top">
        <div>
          <div class="label" style="margin:0">Crediti restanti</div>
          <div class="cr-big ${c.restanti < 0 ? 'neg' : ''}">${fmt(c.restanti)} <small>/ ${fmt(c.iniziali)}</small></div>
        </div>
        <div class="cr-spent">Spesi ${fmt(c.spesi)}<br>${c.perRuolo.P + c.perRuolo.D + c.perRuolo.C + c.perRuolo.A} giocatori</div>
      </div>
      <div class="cr-bar"><span style="width:${pct.toFixed(1)}%"></span></div>
      <div class="cr-roles">${roles}</div>
      ${note}
    </div>`;
}
