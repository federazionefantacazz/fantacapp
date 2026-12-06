import { ref, update, onValue } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-database.js";
import { esc, sameId } from '../utils.js';
import { normalizeRegole, creditiSquadra, verificaAcquisto, prezzoOf, ROLES } from '../services/regoleLega.js';

export const MercatoSection = {
  db: null,
  rawPlayers: [],
  selectedTeamId: null, // Mantiene in memoria l'ultima squadra selezionata
  rawTeams: [],
  regole: normalizeRegole(null), // Regole della lega (crediti, limiti della rosa): status/regoleLega

  init(databaseInstance) {
    this.db = databaseInstance;
    onValue(ref(this.db, 'status/regoleLega'), snap => {
      this.regole = normalizeRegole(snap.val());
      this._renderTeamInfo();
    });
    // prezzo pagato modificato dalla tabella (giocatori già in rosa)
    document.addEventListener('change', (e) => {
      const inp = e.target.closest?.('#mercatoTableBody [data-prezzo]');
      if (inp) this.setPrice(inp.dataset.prezzo, inp.value);
      if (e.target.id === 'mTeamSelect') { this.selectedTeamId = e.target.value; this._renderTeamInfo(); }
    });

    // Espone i metodi globali richiesti dal DOM (attributi onclick)
    window.assignPlayerToTeam = () => this.assignPlayerToTeam();
    window.releasePlayer = (playerId) => this.releasePlayer(playerId);
  },

  renderHTML() {
    return `
    <div id="sec-mercato" class="admin-sec" style="display:none">
      <div class="sec-title">Assegnazione Calciatori & Mercato</div>
      <div class="card" style="max-width:600px;">
        <div class="label" style="margin-bottom:.5rem">Assegna un Calciatore Svincolato a una Squadra</div>
        <div style="display:flex; gap:1rem; margin-bottom:1rem;">
          
          <div style="flex:1;">
            <label class="label">Cerca Giocatore</label>
            <input type="text" id="mPlayerSearch" list="dl-players" placeholder="Scrivi il nome..." autocomplete="off" style="width:100%; background:var(--bg3); border:1px solid var(--border); border-radius:6px; color:#fff; padding:.65rem; font-size:.9rem;">
            <datalist id="dl-players"></datalist>
          </div>
          
          <div style="flex:1;">
            <label class="label">Seleziona Squadra</label>
            <select id="mTeamSelect" style="width:100%; background:var(--bg3); border:1px solid var(--border); border-radius:6px; color:#fff; padding:.65rem; font-size:.9rem;"></select>
          </div>
          
        </div>
        <div style="display:flex; gap:1rem; align-items:flex-end; margin-bottom:1rem; flex-wrap:wrap;">
          <div style="width:160px;">
            <label class="label" for="mPrice">Prezzo pagato (crediti)</label>
            <input type="number" id="mPrice" min="0" step="1" placeholder="es. 25" style="width:100%; background:var(--bg3); border:1px solid var(--border); border-radius:6px; color:var(--text); padding:.65rem; font-size:.9rem;">
          </div>
          <div id="mTeamInfo" style="flex:1; min-width:180px; font-size:.8rem; color:var(--text2); font-family:var(--font-sub,inherit); padding-bottom:.4rem;"></div>
        </div>
        <button class="btn btn-green" onclick="window.assignPlayerToTeam()">Conferma Assegnazione</button>
      </div>

      <div class="card">
        <div class="label">Storico Assegnazioni & Calciatori per Squadra</div>
        <div class="table-wrapper">
          <table>
            <thead>
              <tr><th>Giocatore</th><th>Ruolo</th><th>Club</th><th>Squadra Fanta</th><th>Prezzo</th><th>Azioni</th></tr>
            </thead>
            <tbody id="mercatoTableBody"></tbody>
          </table>
        </div>
      </div>
    </div>`;
  },

  render({ PLAYERS, TEAMS }) {
    this.rawPlayers = PLAYERS || [];
    this.rawTeams = TEAMS || [];

    this._populateInputs(PLAYERS, TEAMS);
    this._renderTable(PLAYERS, TEAMS);
  },

  _populateInputs(PLAYERS, TEAMS) {
    const dlPlayers = document.getElementById('dl-players');
    const tSelect = document.getElementById('mTeamSelect');
    if (!dlPlayers || !tSelect) return;

    // Se l'utente ha già selezionato manualmente una squadra nel select, la memorizziamo prima di ridisegnare
    if (tSelect.value) {
      this.selectedTeamId = tSelect.value;
    }

    // 1. Popola la lista di ricerca dei soli calciatori svincolati
    const svincolati = PLAYERS.filter(p => !p.teamId && p.name).sort((a, b) => a.name.localeCompare(b.name));
    dlPlayers.innerHTML = svincolati.map(p =>
      `<option value="${esc(p.name)} (${esc(p.role)} - ${esc(p.club || 'Svincolato')})"></option>`
    ).join('');

    // 2. Popola il select delle fanta-squadre
    tSelect.innerHTML = TEAMS.map(t =>
      `<option value="${t.id}" data-img="${t.logo || 'icons/icon-192.png'}" ${t.owners && window.PATRON_UID && t.owners[window.PATRON_UID] ? 'data-mine' : ''}>${esc(t.name)}</option>`
    ).join('');

    // 3. Ripristina l'ultima squadra selezionata se ancora presente tra i team
    if (this.selectedTeamId && TEAMS.some(t => t.id === this.selectedTeamId)) {
      tSelect.value = this.selectedTeamId;
    }
    this._renderTeamInfo();
  },

  /** Crediti restanti e giocatori per ruolo della squadra scelta (sotto il modulo di assegnazione). */
  _renderTeamInfo() {
    const box = document.getElementById('mTeamInfo');
    const tId = document.getElementById('mTeamSelect')?.value;
    if (!box) return;
    if (!tId) { box.innerHTML = ''; return; }
    const c = creditiSquadra(tId, this.rawPlayers, this.regole);
    const roles = ROLES.map(r => {
      const full = c.perRuolo[r] >= c.limiti[r];
      return `<span style="color:${full ? 'var(--gold, #f5c518)' : 'var(--text)'}">${r} ${c.perRuolo[r]}/${c.limiti[r]}</span>`;
    }).join(' · ');
    box.innerHTML = `<i class="ri-coins-line"></i> Restano <b style="color:${c.restanti < 0 ? 'var(--accent3, #ff5c5c)' : 'var(--accent)'}">${c.restanti}</b> crediti su ${c.iniziali} · ${roles}`;
  },

  _renderTable(PLAYERS, TEAMS) {
    const tbody = document.getElementById('mercatoTableBody');
    if (!tbody) return;

    const sorted = [...PLAYERS].filter(p => p.name).sort((a, b) => a.name.localeCompare(b.name));
    tbody.innerHTML = sorted.map(p => {
      const fantaTeam = TEAMS.find(t => t.id === p.teamId);
      const teamBadge = fantaTeam
        ? `<span class="badge badge-blue"><i class="ri-shield-line"></i> ${esc(fantaTeam.name)}</span>`
        : `<span class="badge badge-gray"><i class="ri-close-circle-line"></i> Svincolato</span>`;
      return `
        <tr>
          <td><strong>${esc(p.name)}</strong></td>
          <td><span class="badge ${p.role === 'P' ? 'badge-gray' : p.role === 'D' ? 'badge-blue' : p.role === 'C' ? 'badge-green' : 'badge-red'}">${p.role}</span></td>
          <td>${esc(p.club || 'Svincolato')}</td>
          <td>${teamBadge}</td>
          <td>${p.teamId ? `<input type="number" min="0" step="1" data-prezzo="${esc(p.id)}" value="${prezzoOf(p) || ''}" placeholder="—" aria-label="Prezzo pagato" style="width:72px; background:var(--bg3); border:1px solid var(--border); border-radius:6px; color:var(--text); padding:.3rem .4rem; font-size:.8rem;">` : '—'}</td>
          <td>
            ${p.teamId ? `<button class="btn btn-red" style="font-size:.7rem;padding:.25rem .5rem;width:auto;" onclick="window.releasePlayer('${p.id}')">Svincola</button>` : '—'}
          </td>
        </tr>
      `;
    }).join('');
  },

  async assignPlayerToTeam() {
    const playerInputValue = document.getElementById('mPlayerSearch').value.trim();
    const tSelect = document.getElementById('mTeamSelect');
    const tId = tSelect ? tSelect.value : null;

    if (!playerInputValue || !tId) {
      return window.toast("Compila il campo del giocatore e seleziona una squadra!", "err");
    }

    // Salva la squadra scelta nello stato locale
    this.selectedTeamId = tId;

    // il nome più lungo che corrisponde (es. "Rossi" e "Rossi Jr": senza questo si prenderebbe il primo)
    const targetPlayer = this.rawPlayers
      .filter(p => !p.teamId && p.name && playerInputValue.startsWith(p.name))
      .sort((a, b) => b.name.length - a.name.length)[0];

    if (!targetPlayer) {
      return window.toast("Giocatore non trovato o non più svincolato. Selezionalo dalla lista.", "err");
    }

    // prezzo pagato e controlli delle Regole della lega (posto nel ruolo, crediti)
    const priceEl = document.getElementById('mPrice');
    const prezzo = Math.max(0, parseInt(priceEl?.value, 10) || 0);
    const check = verificaAcquisto(targetPlayer, tId, prezzo, this.rawPlayers, this.regole);
    if (!check.ok) return window.toast(check.error, "err");
    if (!prezzo && !confirm(`Assegnare ${targetPlayer.name} senza prezzo (0 crediti)?`)) return;
    
    try {
      await update(ref(this.db, 'players/' + targetPlayer.id), { teamId: tId, prezzo: prezzo || null });
      
      // Resetta il giocatore e il prezzo
      document.getElementById('mPlayerSearch').value = "";
      if (priceEl) priceEl.value = "";
      
      window.toast("Giocatore assegnato con successo!", "ok");
    } catch (err) { 
      window.toast("Errore durante l'assegnazione", "err"); 
    }
  },

  /** Modifica del prezzo pagato di un giocatore già in rosa (tabella). */
  async setPrice(playerId, value) {
    const p = this.rawPlayers.find(x => sameId(x.id, playerId));
    if (!p) return;
    const prezzo = Math.max(0, parseInt(value, 10) || 0);
    const old = prezzoOf(p);
    if (prezzo === old) return;
    const restanti = creditiSquadra(p.loan?.fromTeamId || p.teamId, this.rawPlayers, this.regole).restanti;
    if (prezzo - old > restanti && !confirm(`Con questo prezzo la squadra andrebbe sotto zero (${restanti - (prezzo - old)} crediti). Salvare lo stesso?`)) {
      this._renderTable(this.rawPlayers, this.rawTeams);
      return;
    }
    try {
      await update(ref(this.db, 'players/' + p.id), { prezzo: prezzo || null });
      window.toast(`Prezzo di ${p.name}: ${prezzo} crediti`, "ok");
    } catch (err) {
      window.toast("Errore nel salvataggio del prezzo", "err");
    }
  },

  async releasePlayer(playerId) {
    if (!playerId) return;
    if (!confirm("Sei sicuro di voler svincolare questo giocatore?")) return;

    try {
      // svincolo: il prezzo si azzera e i crediti tornano alla squadra
      await update(ref(this.db, 'players/' + playerId), { teamId: "", prezzo: null });
      window.toast("Giocatore svincolato con successo!", "ok");
    } catch (err) { 
      window.toast("Errore durante lo svincolo", "err"); 
    }
  }
};
