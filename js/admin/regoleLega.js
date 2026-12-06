import { ref, set, onValue } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-database.js";
import { esc } from '../utils.js';
import { DEFAULT, ROLES, ROLE_NAMES, MAX_TITOLARI, normalizeRegole, avvisiRegole, creditiSquadra, total } from '../services/regoleLega.js';

/**
 * Area Patron → Regole della lega: crediti iniziali, giocatori per ruolo in rosa e posti in panchina.
 *  - DB: status/regoleLega (vedi js/services/regoleLega.js).
 *  - Sotto: riepilogo di tutte le squadre (crediti spesi/restanti, giocatori per ruolo rispetto ai limiti).
 * Le regole valgono per tutta la lega (le rose sono uniche per tutte le competizioni): vanno impostate prima dell'asta.
 */
let database = null;
const toast = (m, t) => (window.toast ? window.toast(m, t) : alert(m));
const fmt = (n) => Number(n || 0).toLocaleString('it-IT');

export const RegoleLegaSection = {
  _regole: normalizeRegole(null),
  _loaded: false,
  _state: null,

  init(db) {
    database = db;
    window.regoleLegaAction = (act) => this.action(act);
    document.addEventListener('input', (e) => {
      if (e.target.closest?.('#sec-regole-lega [data-rl]')) this.renderAvvisi();
    });
    onValue(ref(database, 'status/regoleLega'), snap => {
      this._regole = normalizeRegole(snap.val());
      this._loaded = true;
      this.fill();
      this.renderSquadre();
    });
  },

  renderHTML() {
    const roleInputs = (group) => ROLES.map(r => `
      <div style="flex:1 1 calc(50% - .75rem); min-width:120px; max-width:170px;">
        <label class="label" for="rl-${group}-${r}">${ROLE_NAMES[r]}</label>
        <input type="number" min="0" step="1" id="rl-${group}-${r}" data-rl="${group}" data-role="${r}" class="input-login" style="margin:0; padding:.6rem;" placeholder="${DEFAULT[group][r]}">
      </div>`).join('');

    return `
    <div id="sec-regole-lega" class="admin-sec" style="display:none">
      <div class="sec-title">Regole della lega</div>

      <div class="card" style="max-width: 760px;">
        <div class="label" style="color: var(--accent); margin-bottom: .6rem; font-size: .85rem;"><i class="ri-coins-line"></i> Crediti</div>
        <p style="font-size: .8rem; color: var(--text2); font-family: var(--font-sub, inherit); margin-bottom: 1rem;">
          Crediti di ogni squadra all'inizio (asta). I crediti restanti = iniziali − prezzi pagati per i giocatori in rosa
          (il prezzo si scrive in <b>Mercato</b> quando assegni un giocatore). Impostali prima di creare la competizione e
          di fare l'asta.
        </p>
        <div style="max-width:220px;">
          <label class="label" for="rl-crediti">Crediti iniziali per squadra</label>
          <input type="number" min="0" step="1" id="rl-crediti" data-rl="crediti" class="input-login" style="margin:0; padding:.6rem;" placeholder="${DEFAULT.crediti}">
        </div>
      </div>

      <div class="card" style="max-width: 760px;">
        <div class="label" style="color: var(--accent); margin-bottom: .6rem; font-size: .85rem;"><i class="ri-team-line"></i> Giocatori per ruolo in rosa (massimo)</div>
        <p style="font-size: .8rem; color: var(--text2); font-family: var(--font-sub, inherit); margin-bottom: 1rem;">
          Quanti giocatori di ogni ruolo può avere una squadra. In Mercato non si può assegnare un giocatore oltre il limite.
        </p>
        <div style="display:flex; flex-wrap:wrap; gap:.75rem;">${roleInputs('rosa')}</div>
        <div id="rl-tot-rosa" style="font-size:.8rem; color:var(--text2); margin-top:.6rem;"></div>
      </div>

      <div class="card" style="max-width: 760px;">
        <div class="label" style="color: var(--accent); margin-bottom: .6rem; font-size: .85rem;"><i class="ri-user-shared-line"></i> Giocatori per ruolo in panchina</div>
        <p style="font-size: .8rem; color: var(--text2); font-family: var(--font-sub, inherit); margin-bottom: 1rem;">
          Posti della panchina nella pagina Formazione. Le formazioni già salvate non cambiano; quelle nuove usano questi
          posti (vanno riempiti tutti per salvare).
        </p>
        <div style="display:flex; flex-wrap:wrap; gap:.75rem;">${roleInputs('panchina')}</div>
        <div id="rl-tot-panchina" style="font-size:.8rem; color:var(--text2); margin-top:.6rem;"></div>
        <div id="rl-avvisi" style="margin-top:.8rem;"></div>
      </div>

      <div style="display:flex; gap:.6rem; flex-wrap:wrap; max-width:760px; margin-bottom:1.2rem;">
        <button class="btn btn-green" style="width:auto;" onclick="window.regoleLegaAction('save')"><i class="ri-save-line"></i> Salva regole</button>
        <button class="btn btn-outline" style="width:auto;" onclick="window.regoleLegaAction('defaults')"><i class="ri-arrow-go-back-line"></i> Valori predefiniti</button>
      </div>

      <div class="card">
        <div class="label" style="color: var(--accent); margin-bottom: .6rem; font-size: .85rem;"><i class="ri-wallet-3-line"></i> Crediti e rose delle squadre</div>
        <div class="table-wrapper">
          <table>
            <thead><tr><th>Squadra</th><th>Spesi</th><th>Restano</th>${ROLES.map(r => `<th>${r}</th>`).join('')}<th>Senza prezzo</th></tr></thead>
            <tbody id="rl-squadre"></tbody>
          </table>
        </div>
      </div>
    </div>`;
  },

  render(state) {
    this._state = state;
    this.renderSquadre();
  },

  /** Valori salvati nei campi (solo se il Patron non li sta modificando). */
  fill() {
    const sec = document.getElementById('sec-regole-lega');
    if (!sec || sec.contains(document.activeElement)) return;
    const r = this._regole;
    const c = document.getElementById('rl-crediti');
    if (c) c.value = r.crediti;
    ['rosa', 'panchina'].forEach(g => ROLES.forEach(k => {
      const el = document.getElementById(`rl-${g}-${k}`);
      if (el) el.value = r[g][k];
    }));
    this.renderAvvisi();
  },

  read() {
    const val = (id) => document.getElementById(id)?.value;
    const raw = { crediti: val('rl-crediti'), rosa: {}, panchina: {} };
    ROLES.forEach(k => { raw.rosa[k] = val(`rl-rosa-${k}`); raw.panchina[k] = val(`rl-panchina-${k}`); });
    return normalizeRegole(raw);
  },

  renderAvvisi() {
    const r = this.read();
    const tr = document.getElementById('rl-tot-rosa');
    if (tr) tr.textContent = `Rosa massima: ${total(r.rosa)} giocatori.`;
    const tp = document.getElementById('rl-tot-panchina');
    if (tp) tp.textContent = `Panchina: ${total(r.panchina)} giocatori (titolari: 11, al massimo ${ROLES.map(k => `${MAX_TITOLARI[k]} ${k}`).join(', ')} a seconda del modulo).`;
    const box = document.getElementById('rl-avvisi');
    if (box) box.innerHTML = avvisiRegole(r).map(a => `<div style="font-size:.78rem; color:var(--gold, #f5c518); margin-top:.3rem;"><i class="ri-error-warning-line"></i> ${esc(a)}</div>`).join('');
  },

  renderSquadre() {
    const body = document.getElementById('rl-squadre');
    if (!body || !this._state) return;
    const teams = this._state.TEAMS || [];
    const players = this._state.PLAYERS || [];
    if (!teams.length) { body.innerHTML = '<tr><td colspan="8" style="color:var(--text2)">Nessuna squadra.</td></tr>'; return; }
    body.innerHTML = teams.map(t => {
      const c = creditiSquadra(t.id, players, this._regole);
      const cell = (k) => {
        const n = c.perRuolo[k], max = c.limiti[k];
        const color = n > max ? 'var(--accent3, #ff5c5c)' : n === max ? 'var(--gold, #f5c518)' : 'var(--text)';
        return `<td style="color:${color}; white-space:nowrap;">${n}/${max}</td>`;
      };
      return `<tr>
        <td><strong>${esc(t.name || t.id)}</strong></td>
        <td>${fmt(c.spesi)}</td>
        <td style="font-weight:700; color:${c.restanti < 0 ? 'var(--accent3, #ff5c5c)' : 'var(--accent)'}">${fmt(c.restanti)}</td>
        ${ROLES.map(cell).join('')}
        <td style="color:${c.senzaPrezzo ? 'var(--gold, #f5c518)' : 'var(--text2)'}">${c.senzaPrezzo || '—'}</td>
      </tr>`;
    }).join('');
  },

  async action(act) {
    if (act === 'defaults') {
      if (!confirm('Rimettere i valori predefiniti (1000 crediti, rosa 3-8-8-6, panchina 2-3-3-3)? Poi premi Salva.')) return;
      this._regole = normalizeRegole(null);
      document.activeElement?.blur?.();
      this.fill();
      return;
    }
    if (act === 'save') {
      const r = this.read();
      try {
        await set(ref(database, 'status/regoleLega'), r);
        toast('Regole della lega salvate', 'ok');
      } catch (e) {
        console.error(e);
        toast('Errore nel salvataggio delle regole', 'err');
      }
    }
  }
};
