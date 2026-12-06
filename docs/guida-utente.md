# Guida per te (proprietario di FantaCapp)

Questa guida spiega in modo semplice com'è fatta l'app, come usare gli editor dal telefono e come chiedere le modifiche
a Claude. Per i dettagli tecnici ci sono gli altri documenti in `docs/` (vedi [README.md](README.md)).

## 1. L'app in due righe
- **FantaCapp** (`index.html`): l'app delle squadre. Barra in basso: Home, Calendario, Classifica, Formazione (Live
  durante la diretta), Mercato, Squadre. Menu laterale: Impostazioni, Configurazione squadra (logo, staff, **Divisa**,
  **Stadio**), Listone, Svincolati, Notifiche.
- **Area Patron** (`admin.html`): tu, come amministratore della lega: squadre, giocatori, voti, calendario,
  competizioni, regole, temi grafici, materiale per le divise, trofei, notifiche, approvazione degli account.
- I dati stanno su **Firebase**; le immagini caricate su **ImgBB**. L'app si installa sul telefono (PWA) e funziona
  anche senza rete con gli ultimi dati scaricati.
- Uno sfondo o un logo non si vede? **Impostazioni → Immagini → Riscarica immagini**: cancella le immagini salvate sul
  telefono, le riscarica da ImgBB e dice quali non si sono potute scaricare (e perché, es. immagine troppo grande).

## 2. Gli editor (Divisa e Stadio) dal telefono
In alto resta sempre ferma l'**anteprima 3D**, con sotto *Annulla modifiche*, *Salva* e la **barra delle fasi**.

- **Barra delle fasi** (es. `1 Busto` `2 Stili` `3 Disegni` …): scorri col dito in orizzontale e tocca una fase per
  aprirla subito, senza tornare su a cercarla. La fase aperta è colorata.
- In fondo a ogni fase ci sono **‹ fase precedente** e **fase successiva ›**: puoi fare tutto il percorso in ordine
  solo con il pollice.
- **Zoom automatico**: quando apri una fase o tocchi una voce, l'anteprima si gira e si avvicina da sola alla parte
  che stai modificando:
  - maglia: colletto, spalle, maniche, polsini, petto, sponsor, retro, patch, fascia da capitano;
  - stadio: copertura, esterno, ingressi (dal lato dove li hai messi), campo e pista, spalti (seggiolini, scritte,
    parapetti, tifo).
- **Ruotare**: trascina col dito in orizzontale sull'anteprima. Il centro della rotazione è sempre il **centro** della
  maglia o dello stadio (anche dopo lo zoom sulla spalla).
- **Lente 🔍**: apre la vista grande, con zoom a due dita e rotazione libera.
- **Occhio 👁** (stadio): toglie la copertura per guardare dentro (solo anteprima, non si salva).
- Le modifiche si salvano **solo** col pulsante *Salva*. "Modifiche non salvate" ti ricorda che c'è qualcosa in sospeso.

## 3. Login
- Nella schermata di accesso c'è **"Password dimenticata?"**: scrivi la tua email e toccalo, arriva un'email con il
  link per sceglierne una nuova (guardare anche nello spam). Il testo dell'email si può cambiare dalla console di
  Firebase → Authentication → Templates.

## 4. Come chiedere modifiche a Claude
- Ogni nuova chat parte da zero: incolla all'inizio, per esempio,
  > Leggi `docs/README.md` e `docs/editor.md`. Poi: …
  Per le maglie: "leggi `docs/kit3d.md`"; per lo stadio: "leggi `docs/stadio3d.md`".
- Descrivi **cosa vedi** e **cosa vorresti** (meglio con uno screenshot dal telefono). Dì in quale schermata, fase o
  voce.
- Quando va bene scrivi **"crea pr e mergia"**: Claude unisce le modifiche su `main` e alza la versione della cache,
  così il telefono scarica l'aggiornamento.
- Dopo il merge, sul telefono: chiudi e riapri l'app (o accetta l'avviso "nuova versione"). Se non cambia nulla,
  aspetta un minuto (GitHub Pages pubblica con un piccolo ritardo) e riprova.

## 5. Cosa provare dopo un aggiornamento (2 minuti)
1. Accesso, Home, cambio pagina dalla barra in basso.
2. Formazione: apri la scelta di un giocatore e chiudila.
3. Menu → Configurazione squadra → Divisa: ruota la maglia, apri 2-3 fasi dalla barra, prova lo zoom sulle spalle.
4. Menu → Configurazione squadra → Stadio: apri *Copertura*, *Ingressi*, *Campo*: lo stadio deve girarsi da solo.
5. Se c'è il live: visuale stadio e ritorno alle colonne.

## 6. Dove sono le cose (se vuoi curiosare)
| Cosa | File |
|---|---|
| Pagine dell'app | `js/home.js`, `js/calendario.js`, `js/classifica.js`, `js/formazione.js`, `js/liveMatch.js`, `js/mercato.js`, `js/teams.js` |
| Editor della divisa | `js/menu/DivisaSquadra.js` (+ `js/components/Kit3D.js`, `KitRenderer.js`) |
| Editor dello stadio | `js/menu/StadioSquadra.js` (+ `js/components/Stadium3D.js`) |
| Area Patron | `admin.html` + `js/admin/` |
| Versione della cache (aggiornamenti) | `sw.js`, riga `CACHE_NAME` |
| Bug noti e idee | [bug-e-idee.md](bug-e-idee.md) |

## Crediti e regole della lega
- **Area Patron → Regole lega**: crediti iniziali di ogni squadra (1000), quanti giocatori per ruolo in **rosa**
  (3 P, 8 D, 8 C, 6 A) e in **panchina** (2 P, 3 D, 3 C, 3 A). Sotto c'è il riepilogo dei crediti di tutte le squadre.
  Avvisa se la rosa è troppo corta per schierare titolari + panchina.
- **Area Patron → Mercato**: quando assegni uno svincolato scrivi il **prezzo pagato**. Non si può superare il limite
  del ruolo né spendere più dei crediti rimasti. Nella tabella sotto puoi correggere il prezzo dei giocatori già in rosa
  (utile per inserire l'asta già fatta). Svincolando un giocatore i suoi crediti tornano alla squadra.
- Nell'app: crediti in **Home** (sotto il nome della squadra), nella **scheda della squadra** e in **Mercato → Rosa**
  (con il prezzo di ogni giocatore). Negli scambi il prezzo passa con il giocatore: uno scambio che porterebbe una
  squadra sotto zero non si può fare. Un giocatore in prestito conta per il proprietario.

## Aggiornare e caricamento
- **Tira giù** la pagina col dito (quando sei già in cima): compare un cerchietto con la freccia; lascia quando è
  colorato e l'app riprende gli ultimi dati e controlla se c'è una nuova versione. Senza rete ti avvisa che stai vedendo
  i dati dell'ultimo aggiornamento.
- La prima volta (o dopo aver cancellato i dati) mentre arrivano i dati vedi dei **riquadri grigi animati** con la forma
  della pagina, invece di una pagina vuota.

## Classifica live e simulata
In alto nella pagina Classifica ci sono tre pulsanti (se ne usa uno alla volta):
- **Ufficiale**: la classifica salvata dal Patron.
- **Live** (c'è solo durante la diretta, e si apre da solo): somma alla classifica i risultati della giornata in
  corso, dando 6 a chi deve ancora giocare (come "Simula partita" del Live). Accanto al nome: il risultato live e le
  posizioni guadagnate (▲) o perse (▼).
- **Simulata**: tocca **Scegli** e, per ogni partita delle prossime giornate, scegli 1, X o 2 ("Giornate avanti" dice
  quante giornate contare; "Casuale" riempie a caso). Contano solo i punti: gol e punti fanta restano quelli veri.
  Le scelte restano salvate sul telefono.

