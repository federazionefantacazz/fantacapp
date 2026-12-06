/**
 * regoleLega.js — regole della lega: crediti, giocatori per ruolo in rosa e in panchina.
 *
 * DB: status/regoleLega = {
 *   crediti: 1000,                          // crediti di ogni squadra all'inizio (asta)
 *   rosa:     { P: 3, D: 8, C: 8, A: 6 },   // massimo di giocatori per ruolo in rosa
 *   panchina: { P: 2, D: 3, C: 3, A: 3 }    // posti in panchina per ruolo nella formazione
 * }
 * Si cambia dall'area Patron → Regole della lega (js/admin/regoleLega.js); l'app la legge in index.html
 * (window.STATE.regoleLega). Mancando un valore si usa quello di DEFAULT.
 *
 * Crediti: players/{id}/prezzo = crediti pagati dalla squadra proprietaria (scritto dal Patron quando assegna il
 * giocatore). Crediti restanti = crediti iniziali − somma dei prezzi dei giocatori di proprietà della squadra.
 *  - Il prezzo segue il giocatore: dopo uno scambio conta per la nuova squadra.
 *  - In prestito il giocatore resta del proprietario (players/{id}/loan.fromTeamId): il prezzo conta per lui.
 *  - Svincolando un giocatore il prezzo si azzera e i crediti tornano alla squadra.
 */
import { sid } from '../utils.js';

export const ROLES = ['P', 'D', 'C', 'A'];
export const ROLE_NAMES = { P: 'Portieri', D: 'Difensori', C: 'Centrocampisti', A: 'Attaccanti' };

// massimo di titolari per ruolo nei moduli della formazione (3-4-3 ... 5-4-1): 1 P, 5 D, 5 C, 3 A.
// La rosa deve avere almeno titolari + panchina per poter schierare qualsiasi modulo.
export const MAX_TITOLARI = { P: 1, D: 5, C: 5, A: 3 };

export const DEFAULT = Object.freeze({
  crediti: 1000,
  rosa: Object.freeze({ P: 3, D: 8, C: 8, A: 6 }),
  panchina: Object.freeze({ P: 2, D: 3, C: 3, A: 3 }),
});

const int = (v, def, min = 0, max = 100000) => {
  const n = parseInt(v, 10);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def;
};

/** Regole complete e valide da qualunque oggetto salvato (anche vuoto o vecchio). */
export function normalizeRegole(r) {
  r = r || {};
  const out = { crediti: int(r.crediti, DEFAULT.crediti, 0, 100000), rosa: {}, panchina: {} };
  ROLES.forEach(k => {
    out.rosa[k] = int(r.rosa?.[k], DEFAULT.rosa[k], 0, 60);
    out.panchina[k] = int(r.panchina?.[k], DEFAULT.panchina[k], 0, 15);
  });
  return out;
}

/** Totale dei giocatori di un gruppo { P, D, C, A }. */
export const total = (byRole) => ROLES.reduce((s, k) => s + (Number(byRole?.[k]) || 0), 0);

/** Avvisi sulle regole (non bloccano il salvataggio): rosa troppo corta per titolari + panchina. */
export function avvisiRegole(r) {
  r = normalizeRegole(r);
  return ROLES.filter(k => r.rosa[k] < MAX_TITOLARI[k] + r.panchina[k])
    .map(k => `${ROLE_NAMES[k]}: in rosa ${r.rosa[k]}, ma per schierare ogni modulo ne servono ${MAX_TITOLARI[k] + r.panchina[k]} (${MAX_TITOLARI[k]} titolari + ${r.panchina[k]} in panchina).`);
}

/** Prezzo pagato (crediti) di un giocatore; 0 se non impostato. */
export const prezzoOf = (p) => Math.max(0, Number(p?.prezzo) || 0);

/** Squadra proprietaria del giocatore (in prestito resta del proprietario). */
export const ownerOf = (p) => sid(p?.loan?.fromTeamId || p?.teamId || '');

/** Giocatori di proprietà di una squadra (compresi quelli dati in prestito, esclusi quelli presi in prestito). */
export function ownedPlayers(teamId, players) {
  const id = sid(teamId);
  return (players || []).filter(p => p && id && ownerOf(p) === id);
}

/** Giocatori per ruolo di una lista. */
export function countByRole(list) {
  const c = { P: 0, D: 0, C: 0, A: 0 };
  (list || []).forEach(p => { if (p && c[p.role] !== undefined) c[p.role]++; });
  return c;
}

/**
 * Situazione crediti e rosa di una squadra.
 * @returns {{ iniziali, spesi, restanti, perRuolo: {P,D,C,A}, limiti: {P,D,C,A}, senzaPrezzo }}
 */
export function creditiSquadra(teamId, players, regole) {
  const r = normalizeRegole(regole);
  const own = ownedPlayers(teamId, players);
  const spesi = own.reduce((s, p) => s + prezzoOf(p), 0);
  return {
    iniziali: r.crediti,
    spesi,
    restanti: r.crediti - spesi,
    perRuolo: countByRole(own),
    limiti: { ...r.rosa },
    senzaPrezzo: own.filter(p => !prezzoOf(p)).length,
  };
}

/**
 * Controlla un acquisto (assegnazione di uno svincolato a una squadra): posto libero nel ruolo e crediti sufficienti.
 * @returns {{ ok: boolean, error?: string }}
 */
export function verificaAcquisto(player, teamId, prezzo, players, regole) {
  const r = normalizeRegole(regole);
  const s = creditiSquadra(teamId, players, r);
  const role = player?.role;
  if (role && s.perRuolo[role] >= r.rosa[role]) {
    return { ok: false, error: `Rosa piena: ${ROLE_NAMES[role].toLowerCase()} già ${s.perRuolo[role]} su ${r.rosa[role]}.` };
  }
  const n = Math.max(0, Number(prezzo) || 0);
  if (n > s.restanti) return { ok: false, error: `Crediti insufficienti: servono ${n}, ne restano ${s.restanti}.` };
  return { ok: true };
}
