# FantaCapp rispetto alle app moderne

Confronto fatto a dicembre 2026 guardando il codice e provando l'app (vedi [test.md](test.md)). Serve per decidere
cosa fare dopo. Ordine = utilità per una lega di amici, non difficoltà.

## Cosa c'è già (ed è da app moderna)
- **Si installa** sul telefono (PWA), si apre **anche senza rete** (copia locale in IndexedDB) e avvisa quando c'è una
  nuova versione.
- **Notifiche push** (Firebase Messaging) e centro notifiche nell'app.
- **Tasto Indietro** del telefono gestito bene (chiude prima finestre e pannelli).
- **Scorciatoie** dall'icona (`manifest.json` → `shortcuts`) e apertura della pagina giusta dalla notifica.
- **Temi** grafici per competizione, sfondo, font; anteprima.
- **3D**: maglia e stadio personalizzabili, live con lo stadio, replay delle partite.
- **Classifica live e simulata**, mercato con scambi e prestiti, listone con filtri e preferiti.
- Registrazione con **approvazione del Patron**, **password dimenticata**.

## Cosa manca

### Importante (lo nota chi usa l'app)
1. **Scadenza della formazione** con conto alla rovescia in Home e promemoria push automatico ("mancano 2 ore").
   Oggi la formazione si blocca solo quando il Patron accende il live.
2. **Condividi** (`navigator.share`): immagine della maglia, dello stadio, del risultato o della classifica su
   WhatsApp. Le immagini PNG l'app le sa già creare (`renderKitImage`, `renderStadiumImage`).
3. **Account**: cambio password ed email dalle Impostazioni, **eliminazione dell'account**, pagina **Privacy**.
   Obbligatori se un giorno l'app va su Play Store / App Store (e per il GDPR).
4. **Caricamento "a scheletro"**: oggi alcune pagine restano vuote un attimo mentre arrivano i dati; le app moderne
   mostrano dei riquadri grigi animati al posto del contenuto.
5. **Aggiorna tirando giù** (pull-to-refresh) sulle pagine principali: gesto che tutti si aspettano.

### Utile
6. **Statistiche della squadra**: punti per giornata in un grafico, miglior giocatore, record della lega, confronto
   tra due squadre (testa a testa).
7. **Ricerca globale** (squadre e calciatori) dall'intestazione.
8. **Bacheca della lega**: messaggi del Patron con reazioni/commenti, o almeno il link al gruppo WhatsApp.
9. **Tema chiaro/scuro automatico** come il telefono (`prefers-color-scheme`): oggi c'è solo il tema scelto.
10. **Badge sull'icona** con il numero di notifiche non lette (`navigator.setAppBadge`).
11. **Vibrazione leggera** su gol del live e azioni importanti (`navigator.vibrate`, solo Android).
12. **Annulla/ripeti** negli editor.

### Per la cura dell'app (non si vede, ma conta)
13. **Segnalazione automatica degli errori**: oggi se l'app si rompe sul telefono di un amico nessuno lo sa. Basta
    salvare gli errori JavaScript in un nodo Firebase (`errors/`) da leggere nell'area Patron.
14. **Backup** del database dall'area Patron (scarica/ripristina un file JSON).
15. **Regole di sicurezza di Firebase** nel repo e controllate (vedi [bug-e-idee.md](bug-e-idee.md)).
16. **Accessibilità**: dimensione del testo regolabile, etichette per i pulsanti con sola icona (lettori di schermo),
    contrasto dei colori dei temi.
17. **Test automatici**: il giro di prova di `tools/app-test/` si può allargare (formazione, mercato) e lanciare prima di
    ogni PR.

## Ordine consigliato
Scadenza formazione → Condividi → Account/Privacy → Segnalazione errori → Statistiche squadra → il resto.
