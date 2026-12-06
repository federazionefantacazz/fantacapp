# Come provare l'app dal computer

L'utente prova dal telefono; Claude, prima di consegnare, può fare un **giro di prova** automatico. Mai leggere o
scrivere il database Firebase vero: si usa sempre il Firebase finto.

## 1. Giro completo (app e area Patron)
Strumenti in [`tools/app-test/`](../tools/app-test/README.md): Firebase finto in memoria (`fb.js`), dati inventati
(`data.js`) e `run.js` che apre le pagine a misura di telefono, salva uno screenshot per passo e stampa gli errori
della console. Comandi pronti nel README della cartella.

Per vedere i riquadri di caricamento: `PRE="window.__MOCKSLOW = { players: 6000 }"` (quei nodi arrivano dopo 6 s).
Il contesto del browser è "telefono" (`hasTouch`): i gesti si simulano con `Input.dispatchTouchEvent` di CDP.

Cosa guardare negli screenshot:
- testi con `<b>` **visibili come testo** (es. `Real <b>Bufala</b>`): vuol dire che `esc()` funziona. Se invece la
  parola appare in grassetto, quel punto mette nell'HTML un testo dell'utente senza protezione → correggere con `esc`;
- `undefined`, `NaN`, `null` scritti a schermo;
- testi tagliati o che escono dalla card, colonne di una lettera (testo schiacciato);
- numeri sempre uguali (es. "0" o "6.0" per tutti): spesso un campo che non esiste nei dati.

## 2. Editor e 3D
- Maglia: `tools/kit3d/render/render.sh` (vedi [kit3d.md](kit3d.md)): render da tutti i lati prima di consegnare.
- Stadio e editor: pagina temporanea `_test_*.html` nella radice (vedi [editor.md](editor.md) §6 e
  [stadio3d.md](stadio3d.md) §6), **da cancellare prima del commit**.

## 3. Controlli prima del commit
- Sintassi: `sed 's#^import .*https.*##' file.js > /tmp/t.mjs && node --check /tmp/t.mjs`.
- eslint facoltativo (variabili non definite): vedi [architettura.md](architettura.md) §7.
- Niente righe di debug né file `_test_*.html` / `_dump.html` nella radice.
