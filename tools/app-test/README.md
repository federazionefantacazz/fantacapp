# Giro di prova dell'app (Firebase finto)

Apre `index.html` o `admin.html` in Chromium (Playwright) con un **Firebase finto in memoria** e **dati inventati**:
nessun accesso al database vero. Serve a trovare errori JavaScript e problemi grafici pagina per pagina, a misura di
telefono (390×844).

| File | Cosa fa |
|---|---|
| `fb.js` | Sostituisce i moduli Firebase di `gstatic.com` (database + auth + messaging): `ref`, `onValue`, `get`, `set`, `update`, `remove`, `push`... su un oggetto in memoria (`window.__MOCKDB`). Utente finto `u1`, già approvato e Patron. |
| `data.js` | Dati inventati: 8 squadre (nomi con `<b>` per scoprire testi non protetti da `esc`), 18 calciatori a testa + 30 svincolati, una competizione `campionato` con 6 giornate (1-3 finite, 4 in corso), formazioni, voti, uno scambio. |
| `run.js` | Avvia il browser, entra nell'app con la squadra `team-1`, apre le pagine e salva uno screenshot per passo, stampando gli errori della console. |
| `giro-menu.js` | Passi extra: pannelli del menu, scheda squadra + Info Club, replay dell'ultima partita. |
| `giro-live.js` | Passi extra con la diretta attiva (usare con `PRE="window.__MOCKDB.status.live = true"`). |
| `giro-caricamento.js` | Riquadri grigi di caricamento (con `PRE="window.__MOCKSLOW = { players: 6000, competitions: 6000 }" STEPS=`) e gesto "tira giù per aggiornare". |
| `giro-admin.js` | Tutte le sezioni dell'area Patron (usare con `URL=admin.html STEPS=`). |

## Come si usa
```bash
cd /home/user/fantacapp && (python3 -m http.server 8765 >/dev/null 2>&1 &)
export NODE_PATH=$(npm root -g)
node tools/app-test/run.js                                                # pagine della barra in basso
EXTRA=tools/app-test/giro-menu.js node tools/app-test/run.js              # + menu, squadre, replay
PRE="window.__MOCKDB.status.live = true" STEPS=home EXTRA=tools/app-test/giro-live.js node tools/app-test/run.js
URL=admin.html STEPS= EXTRA=tools/app-test/giro-admin.js node tools/app-test/run.js
```
Screenshot in `/tmp/app-test-shots` (o `OUT=...`). Le righe `-- nome` mostrano gli errori di quel passo.

## Da sapere
- Le icone (Remix Icon) e i font esterni sono bloccati: i pulsanti con sola icona sembrano vuoti, è normale.
- Il service worker è disattivato: l'errore "Errore SW ... waiting" in console è dovuto al test.
- La pagina scorre dentro i contenitori, non con `window.scrollTo`: per vedere più in basso usare screenshot
  `fullPage` o scorrere l'elemento giusto.
- Per provare un caso particolare basta cambiare `data.js` (o `PRE`), es. formazione bloccata, mercato vuoto, ecc.
