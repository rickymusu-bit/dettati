# dettati.

Un sito educativo in italiano per dettare parole e testi in più lingue, in classe o individualmente. Implementa l’MVP della [issue #1](https://github.com/rickymusu-bit/dettati/issues/1).

React, TypeScript e Vite. Nessun account, backend, database, analytics o chiave API. La lettura usa le voci disponibili sul dispositivo attraverso la Web Speech API.

## Sviluppo

Requisiti: Node.js 24 LTS e npm. Il lockfile è incluso.

```sh
npm ci
npm run dev
```

Aprire `http://localhost:5173/dettati/`. Il server ascolta su `0.0.0.0`; per cambiare porta: `npm run dev -- --port 3000`.

```sh
npm test           # test unitari e integrazione UI, senza servizi esterni
npm run test:watch # sviluppo dei test
npm run build     # controllo TypeScript e build statica in dist/
npm run preview   # anteprima della build, percorso /dettati/
```

## Utilizzo

In modalità **Lista di parole** sono disponibili le raccolte **Il tempo e le stagioni**, **I colori** e **Gli oggetti della casa**, in italiano, inglese, francese, tedesco, spagnolo e portoghese. I tre livelli di vocabolario sono progressivi: **Base** include 10 parole comuni; **Intermedio** ne include 20, aggiungendo termini più lunghi e specifici; **Avanzato** ne include 30, aggiungendo vocaboli meno comuni. Le liste sono curate come punto di partenza didattico: non sono classifiche statistiche di frequenza né livelli certificati CEFR. Per inglese e portoghese si usano principalmente grafie britanniche ed europee; tutte le parole sono modificabili.

È disponibile anche **Giorni, mesi e momenti della giornata**, nelle stesse sei lingue. Il livello Base contiene i sette giorni della settimana e ieri/oggi/domani (10 voci); Intermedio aggiunge tutti i dodici mesi, mantenuti insieme (22 voci); Avanzato aggiunge mattina, mezzogiorno, pomeriggio, sera, notte, alba, tramonto e mezzanotte, o le espressioni equivalenti nella lingua scelta (30 voci). Le etichette mostrano i conteggi specifici della raccolta. Anche queste parole si possono aggiungere, togliere e selezionare per il dettato.

La **Difficoltà delle parole** è indipendente dalla **Velocità di lettura**. Puoi leggere la lista completa nel campo di testo e sotto **Tutte le parole**, rimuovere una singola occorrenza con il suo pulsante, aggiungere parole o espressioni, oppure modificare il testo completo. **Ripristina raccolta** annulla le modifiche solo per la raccolta, lingua e livello correnti. I cambiamenti sono mantenuti in memoria quando cambi raccolta o modalità, fino al ricaricamento della pagina. **Lista personalizzata** apre un elenco libero separato, senza difficoltà prestabilita.

Con **Quante parole dettare** puoi usare tutta la lista oppure scegliere un numero preciso. Il conteggio si limita automaticamente alle parole rimaste dopo le rimozioni. In ordine originale si usano le prime parole; in ordine casuale si mescola l’intera lista una sola volta e poi si prendono le parole richieste, senza estrarre due volte la stessa posizione. I duplicati inseriti intenzionalmente sono conservati. Ripetere la sessione mantiene lo stesso sottoinsieme e lo stesso ordine. La modalità Testo continua a leggere tutti i segmenti in sequenza.

**La lingua del materiale guida sempre la voce.** Per una raccolta, modificare **Lingua della raccolta** aggiorna automaticamente voce e varianti del sintetizzatore. Per parole personalizzate e testi incollati, dichiarare la lingua in **Lingua del materiale**: il sito non deduce la lingua da parole isolate o materiali misti. Il campo **Lingua** nella sezione vocale mostra la scelta sincronizzata ed è bloccato; restano selezionabili soltanto varianti e voci di quella lingua. Al cambio di lingua viene preferita una voce locale disponibile. Una variante regionale già selezionata nella stessa lingua viene conservata e, se non è più disponibile, occorre scegliere una variante o voce utilizzabile. Se mancano voci nella lingua del materiale, anteprima e avvio sono disabilitati: non si usa mai una voce di un’altra lingua. I cambi di lingua annullano l’anteprima precedente.

1. Scegli **Lista di parole** oppure **Testo** e incolla il materiale. La lista accetta righe e virgole, ignora gli elementi vuoti e conserva accenti, maiuscole, espressioni composte e duplicati. L’ordine casuale viene calcolato una sola volta all’avvio.
2. Controlla il numero di segmenti riconosciuti. In modalità testo si usa `Intl.Segmenter` con la lingua selezionata, unendo abbreviazioni comuni; è disponibile un fallback. Le frasi lunghe sono divise agli spazi in segmenti di circa 180 caratteri senza spezzare le parole. L’ordine e la punteggiatura vengono mantenuti; gli spazi tra segmenti vengono normalizzati. La punteggiatura non viene annunciata con il suo nome.
3. Imposta la lingua nel materiale e scegli variante e voce tra quelle effettivamente presenti per quella lingua. Le voci locali hanno precedenza nell’elenco; la variante non viene sostituita in silenzio. Se una voce salvata manca, occorre sceglierne una disponibile. **Ricarica voci** aggiorna l’elenco; viene gestito anche l’evento `voiceschanged`.
4. Prova **Ascolta la voce**: le anteprime dedicate a italiano, inglese, francese, tedesco, spagnolo e portoghese includono frasi e parole isolate. Per le altre lingue vengono letti i numeri 1, 2 e 3. Imposta velocità, 1–3 letture, pausa tra letture (0–30 s) e tempo per scrivere (0–120 s).
5. Avvia con un clic o un tocco e prepara carta e penna. Il materiale viene rimosso dal DOM e dall’albero di accessibilità durante la sessione. La soluzione viene inserita nella pagina solo dopo una richiesta esplicita, anche prima del termine se desiderato.

I livelli propongono rate **0.75**, **1.0** e **1.2**; la regolazione fine va da **0.5** a **1.5**. Sono valori iniziali da valutare con le voci e gli studenti effettivi. Ripetizioni e pause sono indipendenti dalla difficoltà. Il tempo per scrivere è previsto anche dopo l’ultimo segmento.

**Pausa** interrompe la sintesi. **Riprendi** ricomincia la lettura interrotta mantenendo il numero della ripetizione; durante una pausa temporizzata conserva invece il tempo residuo. Questo evita di dipendere dal supporto irregolare di `speechSynthesis.pause()` e `resume()` sui dispositivi mobili.

**Ripeti segmento** riparte dalla prima lettura del segmento corrente, o dell’ultimo letto durante il tempo per scrivere. **Precedente** e **Successivo** azzerano le ripetizioni per il segmento selezionato. Se la sessione è in pausa, questi comandi mantengono la pausa fino a **Riprendi**. La navigazione ai limiti è disabilitata. **Termina dettato** ferma voce e timer e apre la conclusione. **Ripeti la sessione** riusa lo stesso ordine, anche casuale; tornando alla configurazione e avviando un nuovo dettato si effettua un nuovo mescolamento.

Cambiare scheda mette in pausa la sessione. Tornare alla configurazione, chiudere o abbandonare la pagina interrompe voce e timer. Il sito è pensato per l’uso con la scheda attiva.

## Architettura

- `src/App.tsx`: configurazione, disponibilità delle voci, anteprima e interfaccia della sessione; controlli nativi, focus visibile e gestione del focus ai cambi di schermata.
- `src/WordListEditor.tsx`: raccolte tematiche, livelli di vocabolario, lista personalizzata, modifica delle parole e numero da dettare.
- `src/lib/collections.ts`: vocabolari in sei lingue e selezione del sottoinsieme da dettare, con estrazione dopo il mescolamento.
- `src/lib/voice-selection.ts`: selezione della voce guidata dalla lingua del materiale, preferenza per voci locali e conservazione delle varianti esplicite nella stessa lingua.
- `src/lib/segments.ts`: parsing delle liste, segmentazione e Fisher–Yates su una copia del materiale.
- `src/lib/session.ts`: macchina a stati esplicita `idle → speaking → waiting → … → completed`, con `paused` ed `error`. È l’unico proprietario del timer di sessione. Ogni interruzione invalida i callback tramite un contatore di generazione. Le pause iniziano solo dopo `onEnd`, senza stimare la durata dell’audio.
- `src/lib/speech.ts`: interfaccia astratta `SpeechEngine` e adapter `BrowserSpeechEngine`. Seleziona la voce esatta, passa lingua e rate e conserva il riferimento all’utterance; gli eventi delle utterance annullate vengono scollegati. Un futuro provider che restituisce audio potrà implementare questa interfaccia e conservare in cache i segmenti sintetizzati nella sessione.
- `src/lib/preferences.ts`: preferenze validate e versionate in `localStorage`, con fallback quando lo storage è bloccato o corrotto.

## Privacy e limiti delle voci

Il materiale incollato, la lista personalizzata e le modifiche alle raccolte rimangono in memoria nella scheda e **non vengono salvati dall’app**. Dopo un ricaricamento i campi personali sono vuoti e le raccolte tornano al vocabolario originale. Si conservano esclusivamente modalità, lingua, identificativo della voce, velocità, ripetizioni, pause, ordine, raccolta scelta, lingua della raccolta, lingua dichiarata del materiale, livello di vocabolario e numero di parole nella chiave `dettati.preferences.v1` di `localStorage`. Per azzerare le preferenze, cancellare i dati locali di questo sito dal browser.

Le voci indicate come **servizio remoto** possono inviare il testo al fornitore del browser o del sistema operativo e richiedere Internet. Il trattamento dipende dal fornitore: per materiale sensibile scegliere una voce indicata come locale e verificare le impostazioni del dispositivo. Il sito non inoltra direttamente il materiale a un proprio server e non carica font, tracciamenti o risorse di terze parti. La disponibilità offline non è garantita dalla sola presenza della Web Speech API.

Lingue, varianti, pronuncia delle parole isolate e velocità reale dipendono da sistema, browser e voce installata. Un rate non equivale a una velocità universale. Alcuni dispositivi possono esporre inizialmente zero voci; installare una voce di sistema, attendere il caricamento o provare un altro browser. Gli errori della sintesi sono mostrati con possibilità di riprovare dopo un’interazione esplicita. Il browser può comunque interrompere l’audio quando la scheda o il dispositivo non sono attivi.

Le abbreviazioni variano per lingua e contesto; il fallback è conservativo e non è un analizzatore linguistico completo. Per materiale particolare verificare il conteggio e, se necessario, usare una lista con segmenti preparati manualmente. Singole parole molto lunghe o scritture senza spazi non vengono troncate per rispettare il limite indicativo dei segmenti.

La Web Speech API non espone normalmente un file audio: non ci sono download o generazione di audio riutilizzabile. Ogni ripetizione richiama il motore. Non sono inclusi correzione automatica, confronto della trascrizione, archivio di dettati o provider vocali a pagamento.

## Test e verifica dei dispositivi

La suite Vitest usa un motore vocale simulato e timer controllati. Copre parsing, accenti e duplicati, segmentazione multilingue con/fallback, conservazione del contenuto, abbreviazioni, mescolamento, ordine stabile al riavvio, fine effettiva della voce, ripetizioni, countdown, pausa/ripresa, navigazione rapida, callback obsoleti o duplicati, errori, cleanup, voci tardive e mancanti, soluzione assente dal DOM e persistenza senza salvare il materiale. L’adapter Web Speech è verificato separatamente con una API simulata.

Verifiche eseguite nell’ambiente di sviluppo il 28 novembre 2026:

| Ambiente                                       | Esito e limite                                                                                                                                                                                                                                                 |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Vitest + React Testing Library                 | 81 test superati con TTS simulato.                                                                                                                                                                                                                             |
| TypeScript + Vite                              | Build statica di produzione superata, base `/dettati/`.                                                                                                                                                                                                        |
| Chromium 156.0.8078.79 desktop Linux del cloud | Verificati interfaccia, conteggio parole/frasi, controllo velocità da tastiera, preferenze dopo ricaricamento e testo non salvato. Il browser espone zero voci: avvio correttamente disabilitato e messaggio visibile. Audio e pronuncia non verificabili qui. |
| Layout con zoom fino al 400%                   | Verificate disposizione a una colonna e assenza di overflow orizzontale anche a circa 312 px CSS. Non equivale a una prova su dispositivo mobile reale.                                                                                                        |
| Chrome/Edge desktop con voci installate        | Da verificare su dispositivo reale.                                                                                                                                                                                                                            |
| Chrome Android                                 | Da verificare su dispositivo reale.                                                                                                                                                                                                                            |
| Safari / iOS                                   | Da verificare su dispositivo reale.                                                                                                                                                                                                                            |

Prima dell’uso in classe eseguire su ciascuno dei browser/dispositivi mancanti: anteprima e parole isolate (`città`, `perché`, `thought`, `école` nelle lingue appropriate); testo con abbreviazioni; 1 e 3 letture; pause a zero e non zero; pausa/ripresa durante voce e countdown; pressioni rapide di ripeti/precedente/successivo; soluzione nascosta anche allo screen reader; cambio scheda, ritorno alla configurazione e ricaricamento. Annotare dispositivo, versione, voce e risultati: l’emulazione non certifica audio, pronuncia o comportamento di Safari/iOS.

## Deploy su GitHub Pages

**La sorgente di Pages deve essere GitHub Actions, non la pubblicazione dal ramo `main`.** Il file `index.html` dei sorgenti carica `/src/main.tsx`: pubblicarlo direttamente produce una pagina inutilizzabile perché i browser non eseguono TSX. Vite genera invece `dist/index.html` con riferimenti a `/dettati/assets/*.js` e `*.css`. Il workflow pubblica esclusivamente `dist/`; `npm run build` verifica anche la presenza dei file compilati e il corretto prefisso degli asset. Prima del deploy viene controllato che la sorgente Pages sia `workflow`, con un messaggio esplicito in caso di configurazione errata. L’HTML include un messaggio di caricamento e un’alternativa senza JavaScript invece di una radice completamente vuota.

La GitHub Action `.github/workflows/pages.yml` esegue `npm ci`, test e build su ogni pull request e push a `main`. Solo un push a `main` o un avvio manuale del workflow carica `dist/` e pubblica su Pages; le pull request non pubblicano. Il job di deploy usa l’ambiente `github-pages` con i permessi `pages: write` e `id-token: write`.

L’amministratore del repository deve attivare una volta **Settings → Pages → Build and deployment → Source: GitHub Actions** e consentire l’esecuzione delle Actions. Se l’ambiente `github-pages` ha regole di approvazione, il deploy attenderà l’approvazione prevista da quelle regole. Fare poi il merge della PR in `main`, oppure eseguire **Actions → Verify and deploy Pages → Run workflow** sul ramo `main`.

Il percorso pubblico previsto è `https://rickymusu-bit.github.io/dettati/`. `vite.config.ts` imposta esplicitamente `base: '/dettati/'`; per un repository con altro nome o un dominio personalizzato adattare quel valore. Il sito è interamente statico e non richiede segreti di deploy o servizi vocali a consumo.

Verifica dell’aggiornamento raccolte del 28 novembre 2026: test di vocabolari, livelli, copie modificabili, limite delle parole, mescolamento prima dell’estrazione, modifiche indipendenti per lingua/tema/livello, lista personalizzata separata, ripetizione del sottoinsieme, mancata persistenza del materiale e corrispondenza tra lingua della voce e raccolta. Nella build di produzione aperta in Chromium sono stati controllati la raccolta Colori avanzata, rimozione di `rosso`, aggiunta di due espressioni e scelta di 5 parole su 31. Con zoom al 400% non è stato rilevato overflow orizzontale a circa 291 px CSS. Rimangono validi i limiti delle prove audio e su dispositivi reali indicati sopra.

Verifica lingua e calendario del 28 novembre 2026: 81 test superati, inclusi cambio automatico di lingua della voce, preferenza per voci locali, preservazione delle varianti regionali nella stessa lingua, caricamento tardivo delle voci, blocco di anteprima/avvio senza una voce adatta, migrazione delle preferenze e gruppi completi del calendario nelle sei lingue. Nella build di produzione in Chromium sono stati verificati i 22 elementi del calendario intermedio in inglese e i 30 elementi avanzati in italiano: il campo della lingua vocale segue la raccolta, anche quando il browser non dispone di voci per riprodurla.
