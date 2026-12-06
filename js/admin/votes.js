import { ref, onValue, set } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-database.js";
import { esc } from '../utils.js';

// Stato interno isolato del modulo
let localVotes = {};
let selectedCompId = ""; // Competizione scelta internamente nella scheda voti
let selectedGW = 1;      // Giornata scelta internamente nella scheda voti
let databaseRef = null;
let unsubscribeVotes = null;

export const VotesSection = {
  cachedPlayers: [],
  cachedCompetitions: [],

  init(db) {
    databaseRef = db;
  },

  renderHTML() {
    // Generiamo le opzioni per le 38 giornate
    let gwOptions = '';
    for (let i = 1; i <= 38; i++) {
      gwOptions += `<option value="${i}">GW ${i}</option>`;
    }

    return `
    <div id="sec-votes" class="admin-sec" style="display:none">
      <div class="sec-title">Archivio & Modifica Voti Universale</div>
      
      <div class="card" style="display: flex; gap: 1rem; align-items: center; flex-wrap: wrap;">
        <div style="flex: 1; min-width: 200px;">
          <div class="label">1. Seleziona Competizione</div>
          <select id="voteCompSelector" class="input-login" style="margin-bottom:0;">
            <option value="">-- Seleziona Competizione --</option>
          </select>
        </div>
        <div>
          <div class="label">2. Seleziona Giornata</div>
          <select id="voteGwSelector" class="input-login" style="margin-bottom:0; width: auto; min-width: 120px;">
            ${gwOptions}
          </select>
        </div>
        <div style="margin-top: auto; display: flex; gap: .5rem;">
          <button class="btn" id="btnFillDefaultVotes" style="background-color: var(--accent2, #ff9800); color: #fff;"><i class="ri-flashlight-line"></i> Imposta tutti a 6</button>
          <button class="btn btn-green" id="btnSaveVotes"><i class="ri-save-line"></i> Salva Voti Sezione</button>
        </div>
      </div>

      <div class="card">
        <div class="label">Lista Calciatori e Voti Assegnati</div>
        <div class="vote-grid" id="votesGridContainer"></div>
      </div>
    </div>`;
  },

  render({ PLAYERS, competitions }) {
    this.cachedPlayers = PLAYERS || [];
    this.cachedCompetitions = competitions || [];

    const compSelector = document.getElementById('voteCompSelector');
    if (compSelector && compSelector.options.length <= 1 && this.cachedCompetitions.length > 0) {
      this.cachedCompetitions.forEach(c => {
        const opt = document.createElement('option');
        opt.value = c.id;
        opt.textContent = c.name ? `${c.name} (${c.id.toUpperCase()})` : c.id.toUpperCase();
        compSelector.appendChild(opt);
      });
      
      if (!selectedCompId && this.cachedCompetitions.length > 0) {
        selectedCompId = this.cachedCompetitions[0].id;
        compSelector.value = selectedCompId;
      }
    }

    const gwSelector = document.getElementById('voteGwSelector');
    if (gwSelector && parseInt(gwSelector.value) !== selectedGW) {
      gwSelector.value = selectedGW;
    }

    this.listenToVotes();
    this.setupListeners();
    this.renderLocal();
  },

  listenToVotes() {
    if (!databaseRef) return;
    if (unsubscribeVotes) return;

    const votesRef = ref(databaseRef, `votes`);
    unsubscribeVotes = onValue(votesRef, snap => {
      localVotes = snap.val() || {};
      this.renderLocal();
    });
  },

  setupListeners() {
    const compSelector = document.getElementById('voteCompSelector');
    if (compSelector && !compSelector.dataset.hasListener) {
      compSelector.dataset.hasListener = "true";
      compSelector.addEventListener('change', (e) => {
        selectedCompId = e.target.value;
        this.renderLocal();
      });
    }

    const gwSelector = document.getElementById('voteGwSelector');
    if (gwSelector && !gwSelector.dataset.hasListener) {
      gwSelector.dataset.hasListener = "true";
      gwSelector.addEventListener('change', (e) => {
        selectedGW = parseInt(e.target.value) || 1;
        this.renderLocal();
      });
    }

    // Tasto per impostare tutti i campi a 6 fisici
    const fillBtn = document.getElementById('btnFillDefaultVotes');
    if (fillBtn && !fillBtn.dataset.hasListener) {
      fillBtn.dataset.hasListener = "true";
      fillBtn.addEventListener('click', () => this.fillAllWithSix());
    }

    const saveBtn = document.getElementById('btnSaveVotes');
    if (saveBtn && !saveBtn.dataset.hasListener) {
      saveBtn.dataset.hasListener = "true";
      saveBtn.addEventListener('click', () => this.saveVotesToFirebase());
    }
  },

  fillAllWithSix() {
    const inputs = document.querySelectorAll('.player-vote-input');
    inputs.forEach(input => {
      input.value = "6";
    });
    window.toast("Tutti i calciatori impostati su 6! Ricorda di salvare.", "info");
  },

  renderLocal() {
    const container = document.getElementById('votesGridContainer');
    if (!container) return;

    if (!selectedCompId) {
      container.innerHTML = '<div style="color:var(--accent3);font-size:.85rem">Scegli una competizione dal menu a tendina sopra per visualizzare o inserire i voti.</div>';
      return;
    }

    const gVotes = localVotes[`gw${selectedGW}`] || {};
    const playersList = this.cachedPlayers || window.PLAYERS || [];

    if (playersList.length === 0) {
      container.innerHTML = '<div style="color:var(--text3);font-family:var(--font-text3,inherit);font-size:.85rem">Nessun calciatore presente nell\'applicazione.</div>';
      return;
    }

    container.innerHTML = playersList.map(p => {
      const playerData = gVotes[p.id];
      // Se esiste già un voto salvato nel DB per questa giornata usiamo quello
      const currentVote = (playerData && playerData.voto !== undefined && playerData.voto !== null) 
        ? playerData.voto 
        : "";
      
      return `
        <div class="vote-item" style="flex-direction: column; align-items: flex-start; gap: 0.5rem;">
          <span style="font-weight:600;font-size:.85rem; color:var(--text);">${esc(p.name)}</span>
          <input type="number" 
                 step="0.5" 
                 class="input-login player-vote-input" 
                 data-pid="${esc(p.id)}" 
                 value="${currentVote}" 
                 style="margin-bottom:0; padding: .4rem .5rem; font-size:.8rem;">
        </div>
      `;
    }).join('');
  },

  async saveVotesToFirebase() {
    if (!databaseRef) return window.toast("Database non inizializzato!", "err");
    
    const gwSelector = document.getElementById('voteGwSelector');
    const targetGW = gwSelector ? parseInt(gwSelector.value) : selectedGW;
    
    const compSelector = document.getElementById('voteCompSelector');
    const targetCompId = compSelector ? compSelector.value : selectedCompId;

    if (!targetCompId) return window.toast("Seleziona prima una competizione!", "err");

    const inputs = document.querySelectorAll('.player-vote-input');
    const updatedVotes = {};
    
    inputs.forEach(input => {
      const pId = input.dataset.pid;
      const val = input.value.trim();
      
      if (val !== "") {
        updatedVotes[pId] = {
          voto: parseFloat(val)
        };
      }
    });

    try {
      // Salva nel path corretto (es: votes/gw2)
      await set(ref(databaseRef, `votes/gw${targetGW}`), updatedVotes);
      
      selectedGW = targetGW;
      window.toast(`Voti salvati con successo per GW ${targetGW}!`, "ok");
    } catch (err) {
      console.error(err);
      window.toast("Errore durante il salvataggio dei voti", "err");
    }
  }
};
