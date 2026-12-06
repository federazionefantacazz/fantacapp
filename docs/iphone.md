# iPhone (Safari e Chrome)

Su iPhone **tutti i browser usano il motore di Safari** (WebKit), anche Chrome: limiti e problemi sono gli stessi.
Qui le cose da sapere prima di toccare installazione, aggiornamenti, 3D e colori.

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

## 3. Grafica 3D e memoria
- **Contesto WebGL perso**: iOS lo toglie quando l'app va in secondo piano o manca memoria. Prima le foto delle
  maglie e dello stadio (palcoscenico unico `shot`) uscivano vuote per sempre. Ora `shotLost()` (Kit3D.js,
  Stadium3D.js) ricrea il palcoscenico; una foto venuta vuota non va in cache e si riprova; le anteprime girevoli si
  ridisegnano all'evento `webglcontextrestored`.
- **Memoria delle tele (canvas)**: Safari ha un limite totale (circa 384 MB) e libera le tele tardi; oltre il limite le
  nuove tele restano vuote. `paintKitTexture` (KitRenderer.js) creava una tela 2048×2048 (16 MB) **per ogni pezzo**
  della maglia: ora ne usa una sola, svuotata a ogni pezzo e liberata alla fine (`width = height = 0`).
- Regola: tele grandi e temporanee → riusarle o liberarle subito con `c.width = c.height = 0`.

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
WebKit (memoria, WebGL) si vedono solo sul telefono.
