# iPhone (Safari e Chrome)

Su iPhone **tutti i browser usano il motore di Safari** (WebKit), anche Chrome: limiti e problemi sono gli stessi.
Qui le cose da sapere prima di toccare installazione, aggiornamenti, sfondo e colori.

## 1. Installazione ("Installa l'app")
- Su iPhone nessun browser offre l'installazione automatica (`beforeinstallprompt` esiste solo su Android/computer).
- Per questo la voce **Installa l'app** del menu laterale su iPhone/iPad è **sempre visibile** finché l'app non è
  installata (`navigator.standalone`), e apre le istruzioni (`showIOSInstallHelp` in index.html):
  - **Safari**: Condividi (in basso) → *Aggiungi alla schermata Home*;
  - **Chrome con iOS 16.4 o più**: Condividi nella barra dell'indirizzo (in alto a destra) → *Aggiungi alla schermata Home*;
  - **Chrome/altri con iOS più vecchio**: si può installare solo da Safari (pulsante *Copia indirizzo*).
- L'app installata si apre con il motore di Safari anche se è stata aggiunta da Chrome: service worker, offline e
  notifiche funzionano solo lì. **Dentro Chrome (non installata) il service worker non c'è**: niente offline e gli
  aggiornamenti arrivano solo quando scade la cache di GitHub Pages (circa 10 minuti).

## 2. Aggiornamenti automatici (`js/pwaBoot.js`)
- iOS **non chiude quasi mai** l'app installata: la riprende da dove era. L'aggiornamento "all'avvio" quindi non
  scattava quasi mai, e dopo "Dopo" sul banner la nuova versione restava in attesa per sempre.
- Ora:
  - al ritorno in primo piano dopo almeno 1 minuto, se una nuova versione è pronta, l'app si ricarica da sola,
    **ma solo se non si sta facendo nulla** (`window.canAutoUpdate` in index.html: nessun menu, editor o finestra
    aperta, non in Formazione, nessun campo attivo); altrimenti torna il banner "Aggiorna";
  - controllo delle nuove versioni anche ogni 30 minuti con l'app aperta;
  - **tira giù per aggiornare** (`window.pwaCheckUpdate`) controlla e, se c'è, applica subito la nuova versione.
- `BackNav.layers()` dice quali livelli sono aperti (serve a `canAutoUpdate`).
- **Versione in basso a destra** (`#sw-version`): `pwaBoot.js` chiede al service worker attivo il suo `CACHE_NAME`
  (messaggio `GET_VERSION` → `sw-version`) e mostra es. `v1.1.0.64`. Se il numero cambia, l'aggiornamento è arrivato.

## 3. Sfondo del tema e colori di Safari
- Safari (iOS 26) colora la sua barra in alto (la sfumatura sopra l'intestazione) e la fascia sotto la barra in basso
  con il **fondo di `html`/`body`**. Prima era `--bg` (es. giallo del tema): sfumatura gialla in alto e striscia gialla
  in fondo. Ora `html` e `body` hanno `--chrome-bg`, il colore della barra in basso in `#rrggbb`, scritto da
  `syncStatusBarColor` (themeService.js).
- Il colore `--bg` e l'immagine della competizione stanno in **`#bg-layer`**, primo figlio di `#app` in index.html,
  `position: absolute` con `z-index: -1`. Prima era un livello `fixed` con `translateZ(0)` nel `body` (anch'esso
  `fixed`): su iPhone non si vedeva e restava un fondo grigio. In admin.html il livello si crea ancora nel body.
- **Prima i dati, poi l'app**: su iPhone l'app si apriva prima che lo sfondo fosse scaricato (si vedeva il fondo
  vuoto). Ora la schermata col logo resta finché tema, sfondo, loghi e dati della pagina iniziale non sono arrivati
  (massimo 10 s): vedi `essentialsReady` in index.html e docs/architettura.md §4.
- **Riscarica immagini** (Impostazioni → Immagini, `AssetPreloader.redownloadAll`): svuota la cache
  `fantacapp-images-v1`, riscarica sfondi, loghi e foto della propria rosa con `cache: 'reload'` (anche il service
  worker la rispetta) e controlla che ogni immagine si apra. Segnala anche le immagini oltre circa 16 milioni di
  pixel, che Safari su iPhone può non mostrare.
- Le modifiche al 3D provate per iPhone (contesto WebGL perso, tela unica nella maglia) sono state tolte su richiesta.

## 4. CSS
- `color-mix()` esiste da iOS 16.2: per gli iPhone più vecchi c'è un ripiego per `--nav-bg` e `--drawer-bg`
  (`@supports not (color: color-mix(...))` in index.html), altrimenti le barre restano trasparenti.
- `canvas.letterSpacing`, `roundRect`, `requestIdleCallback`: usati sempre con un controllo (non esistono ovunque).
- In alto, app installata: `#status-bar` (fascia sotto l'ora) prende il colore della **barra in basso** del tema
  (`--nav-bg`) e il meta `theme-color` lo copia (`syncStatusBarColor`). Se il tema ha una barra in basso colorata,
  quel colore si vede anche in alto.

## 5. Come provare senza iPhone
`tools/app-test/` con `userAgent` da iPhone (Safari: `... Version/18.1 Mobile ... Safari`, Chrome: `... CriOS/131 ...`)
mostra le parti che dipendono dal browser (istruzioni di installazione). Il motore resta Chromium: i problemi veri di
WebKit (sfondi, colori di Safari, memoria, WebGL) si vedono solo sul telefono.
