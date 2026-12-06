// dati inventati per il test
const roles = ['P','P','D','D','D','D','D','D','C','C','C','C','C','C','A','A','A','A'];
const clubs = ['Alfa','Beta','Gamma','Delta','Epsilon','Zeta','Eta','Theta','Iota','Kappa'];
const teamNames = ['Real <b>Bufala</b>','Atletico Ma Non Troppo','Sporting Lisbona Bassa','Dinamo Divano','Inter Nos','Bayern Monaco di Baviera','Olympique Marsala','Union Bergamo Lunghissimo Nome FC'];
const teams = {}, players = {}, votes = {};
teamNames.forEach((n, i) => {
  const id = 'team-' + (i + 1);
  teams[id] = { id, name: n, owner: 'Mister ' + (i + 1), motto: 'Forza ' + n, pts: 0, w: 0, d: 0, l: 0, owners: i === 0 ? { u1: true } : {} };
  roles.forEach((r, j) => { const pid = `p${i}_${j}`; players[pid] = { id: pid, name: `Giocatore ${r}${i}${j} Cognomelungo`, role: r, club: clubs[(i + j) % 10], value: 1 + ((i * 7 + j * 3) % 40), teamId: id, ...(j % 6 ? { prezzo: 5 + ((i * 11 + j * 7) % 60) } : {}) }; });
});
for (let k = 0; k < 30; k++) players['sv' + k] = { id: 'sv' + k, name: 'Svincolato ' + k, role: 'PDCA'[k % 4], club: clubs[k % 10], value: 1 + k, teamId: '' };
const ids = Object.keys(teams);
const matches = {}; const assoc = {};
for (let g = 1; g <= 6; g++) {
  assoc[String(g)] = 'gw' + g;
  const couples = {}; const lineups = {};
  const rot = ids.slice(1); for (let s = 0; s < g - 1; s++) rot.push(rot.shift());
  const order = [ids[0], ...rot];
  for (let m = 0; m < 4; m++) {
    const h = order[m], a = order[7 - m]; const fin = g <= 3;
    couples['m' + (m + 1)] = { id: 'm' + (m + 1), girone: 'A', homeId: h, awayId: a, homeScore: fin ? (g + m) % 4 : null, awayScore: fin ? (g * m) % 3 : null, goalHome: fin ? (g + m) % 4 : null, goalAway: fin ? (g * m) % 3 : null, punteggioFinaleHome: fin ? 70.5 : null, punteggioFinaleAway: fin ? 66 : null, finished: fin };
  }
  if (g <= 4) ids.forEach(t => { const ps = Object.values(players).filter(p => p.teamId === t); const tit = [ps[0], ...ps.filter(p=>p.role==='D').slice(0,4), ...ps.filter(p=>p.role==='C').slice(0,4), ...ps.filter(p=>p.role==='A').slice(0,2)]; const pan = ps.filter(p => !tit.includes(p)); lineups[t] = { teamId: t, modulo: '4-4-2', titolari: tit.map(p => p.id), panchina: pan.map(p => p.id), capitano: tit[10].id, timestamp: Date.now() - 86400000 * (7 - g) }; });
  matches['gw' + g] = { couples, lineups };
  if (g <= 4) { votes['gw' + g] = {}; Object.keys(players).forEach((pid, j) => { if (j % 7) votes['gw' + g][pid] = { voto: 5 + (j % 5) * 0.5, gol: j % 13 === 0 ? 1 : 0, assist: j % 11 === 0 ? 1 : 0, amm: j % 9 === 0 ? 1 : 0 }; }); }
}
window.__MOCKDB = {
  teams, players, votes,
  users: { u1: { role: 'patron', status: 'approved', teamId: 'team-1' } },
  meta: { patronExists: true }, '.info': { connected: true },
  status: { live: false, currentRealGW: 4, onFire: { weeks: 4, players: 5 }, regoleLega: { crediti: 1000, rosa: { P: 3, D: 8, C: 8, A: 6 }, panchina: { P: 1, D: 4, C: 3, A: 3 } } },
  competitions: { serieA: { name: 'Campionato <i>Test</i>', type: 'campionato', matches, associazioniGwReali: assoc, status: 'active' } },
  trades: { t1: { from: 'team-2', to: 'team-1', status: 'pending', type: 'scambio', give: ['p1_3'], get: ['p0_4'], createdAt: Date.now() - 3600000 } },
  trophies: {}, themes: {}, notifications: {},
};
