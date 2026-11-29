# dettati.

Un sito educativo in italiano per dettare parole e testi in più lingue, in classe o individualmente. Implementa l’MVP della [issue #1](https://github.com/rickymusu-bit/dettati/issues/1).

React, TypeScript e Vite. Nessun account, backend, database, analytics o chiave API. La lettura usa eSpeak NG nel browser: il testo viene trasformato localmente in un file WAV, con pause e ripetizioni incluse. Nessun testo viene inviato a un servizio di sintesi.

## Criterio per i testi dell’interfaccia

Applicare sempre il principio di economia informativa: etichette brevi, nessuno slogan o riepilogo duplicato. Conservare istruzioni necessarie, unità, errori risolvibili e nomi accessibili; raccogliere privacy e limiti in «Informazioni», chiuso inizialmente.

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

La home mostra le lingue: **Inglese**, **Francese**, **Spagnolo** e **Tedesco**. Selezionandone una si sceglie tra **Lista di parole** e **Testo**. **Cambia lingua** riporta alla home; entrambi i percorsi usano la lingua selezionata senza un secondo selettore.

Le voci locali sono `en-GB`, `fr-FR`, `es-ES` e `de-DE`. Non dipendono da voci installate nel sistema operativo.

### Lista di parole

1. **Raccolta**: scegli un riquadro tematico, **Scrivi la tua lista**, oppure **Combina le raccolte**. La composizione richiede almeno due raccolte e porta alla stessa revisione. Le raccolte iniziali sono Tempo e stagioni, Colori, Oggetti della casa e Giorni e mesi.
2. **Parole**: al primo ingresso tutti i sottoargomenti sono selezionati. Leggi l’intera lista e il conteggio, deseleziona gli argomenti, togli singole occorrenze o aggiungi parole/espressioni. Il comando **Modifica tutta la lista** permette anche la modifica completa; nella lista personale il campo è subito visibile. Parsing per righe e virgole, con accenti, maiuscole ed espressioni composte conservati; gli elementi vuoti vengono ignorati. Non puoi confermare una lista vuota.
3. **Impostazioni**: la scelta della voce compare solo con più voci della stessa variante; con una sola voce viene usata automaticamente, con zero voci adatte anteprima e avvio sono bloccati. Una voce salvata non più disponibile viene sostituita solo con una della stessa variante. Scegli anteprima, velocità, ripetizioni, pause, ordine e quantità. Non c’è una seconda scelta della lingua indipendente. L’ordine casuale mescola l’intero insieme prima di estrarre il numero di parole richiesto. Le letture sono 1–3; le pause tra letture 0–30 s e per scrivere 0–120 s. Velocità Facile 0.75×, Intermedio 1× e Difficile 1.2×, con regolazione fine 0.5–1.5×. Pause e ripetizioni restano indipendenti dalla velocità.

**Indietro**, **Torna alle modalità** e **Cambia lingua** conservano le scelte e le modifiche nella pagina corrente. Il tasto Indietro del telefono/browser segue le viste interne e i passaggi della lista; Avanti recupera le scelte senza riavviare audio o preparazione. La cronologia contiene solo identificatori di navigazione, mai testi o parole personali. I materiali delle diverse lingue e delle diverse composizioni restano separati in memoria. Il ricaricamento riparte dalla home e non recupera le parole personali.

Le parole aggiunte manualmente restano quando cambi sottoargomento; quelle eliminate non vengono ripristinate da un semplice cambio di selezione. I cambi aggiornano solo le parole tematiche. Modificare la grafia di una parola equivale a togliere l’originale e aggiungere il nuovo termine. Nelle composizioni una parola tematica comune a più raccolte compare una sola volta; le ripetizioni aggiunte dall’utente sono mantenute, e ogni rimozione riguarda una singola occorrenza.

La tassonomia iniziale è volutamente piccola:

| Raccolta               | Sottoargomenti                                                                                      |
| ---------------------- | --------------------------------------------------------------------------------------------------- |
| Giorni e mesi          | Giorni della settimana; mesi dell’anno; ieri, oggi e domani; momenti della giornata; stagioni |
| Il tempo e le stagioni | Cielo e condizioni; stagioni; fenomeni atmosferici                                                  |
| I colori               | Colori comuni; tonalità e sfumature                                                                 |
| Gli oggetti della casa | Mobili e arredi; oggetti di tutti i giorni                                                          |

**Giorni e mesi** permette di selezionare 7 giorni della settimana, 12 mesi dell’anno e 3 parole per ieri, oggi e domani: 22 parole in ciascuna delle quattro lingue del wizard. Momenti della giornata e stagioni sono gruppi separati; con tutti i sottoargomenti selezionati le parole sono 34. I livelli storici di vocabolario Base/Intermedio/Avanzato e i vocabolari delle altre lingue restano nei dati e nei test: non vengono confusi con i sottoargomenti e non introducono un ulteriore passaggio obbligatorio nel wizard. Il wizard usa il vocabolario completo delle raccolte, organizzato per argomento. L’inglese britannico è una scelta didattica del progetto, senza affermare uno standard normativo unico per l’Europa.

### Testo e svolgimento

**Testo** apre l’editor nella lingua scelta sulla home. Incolla il brano e scegli la voce, se ne esiste più di una per la stessa variante. I testi delle diverse lingue restano separati in memoria e si svuotano al ricaricamento. La segmentazione usa `Intl.Segmenter` con fallback, conserva contenuto e punteggiatura e divide le frasi lunghe agli spazi in segmenti di circa 180 caratteri. Gli spazi tra segmenti vengono normalizzati; la punteggiatura non viene annunciata con il suo nome.

**Prepara il dettato** genera un unico WAV con parole, ripetizioni e pause. Poi **Avvia il dettato** avvia la riproduzione con un gesto esplicito, necessario anche per Safari mobile. Durante la sessione l’intera configurazione viene rimossa dal DOM e dall’albero di accessibilità. La soluzione è inserita nella pagina solo dopo richiesta esplicita. La pausa conserva il punto esatto del file audio, anche nel mezzo di una parola. Ripetizione e precedente/successivo spostano il lettore ai punti del file che corrispondono ai segmenti. Il tempo per scrivere è previsto anche dopo l’ultimo segmento. Cambiare scheda o spegnere lo schermo non attiva una pausa dell’app. La pausa rimane esplicita; tornare alla home o abbandonare la pagina ferma la riproduzione. Parole e pause avanzano nel file audio anche se JavaScript viene sospeso; al ritorno nell’app l’interfaccia si riallinea al tempo del lettore.

Ripetere la sessione conserva lo stesso ordine e sottoinsieme di parole; tornando alle impostazioni e avviando una nuova sessione si effettua una nuova estrazione casuale. Il nuovo percorso guidato per Testo e il ridisegno delle fasi di svolgimento/conclusione restano fuori dall’ambito della issue #5.

## Tipografia

L’interfaccia usa `Helvetica, Arial, sans-serif`, inclusi titoli, campi e controlli. Helvetica viene usato se installato sul dispositivo; in alternativa si usa Arial o il sans-serif di sistema. Restano interlinea 1.65 e spaziatura positiva. Non vengono scaricati font esterni.

## Architettura

- `src/App.tsx`: configurazione, disponibilità delle voci, anteprima e interfaccia della sessione; controlli nativi, focus visibile e gestione del focus ai cambi di schermata.
- `src/WordWizard.tsx` e `src/ChoiceArt.tsx`: schede, riquadri illustrati, navigazione e revisione della lista.
- `src/lib/word-wizard.ts`: tassonomia, composizione delle raccolte e provenienza delle parole, per conservare aggiunte/rimozioni durante i cambi di sottoargomento.
- `src/lib/collections.ts`: vocabolari in sei lingue e selezione del sottoinsieme da dettare, con estrazione dopo il mescolamento.
- `src/lib/voice-selection.ts`: selezione della voce guidata dalla lingua del materiale, preferenza per voci locali e conservazione delle varianti esplicite nella stessa lingua.
- `src/lib/segments.ts`: parsing delle liste, segmentazione e Fisher–Yates su una copia del materiale.
- `src/lib/local-speech.ts` e `public/speech-worker.js`: client e motore di sintesi locale; il calcolo avviene in un worker separato. I dati vocali (circa 24 MB) e la licenza GPL-3.0 del motore sono copiati nella build da `scripts/prepare-speech.mjs`.
- `src/lib/prepared-audio.ts` e `src/lib/audio-session.ts`: WAV completo e mappa temporale; un solo elemento audio e comandi Media Session per la schermata di blocco.
- `src/lib/session.ts`: adapter storico Web Speech e macchina a stati esplicita `idle → speaking → waiting → … → completed`, con `paused` ed `error`. È l’unico proprietario del timer di sessione. Ogni interruzione invalida i callback tramite un contatore di generazione. Le pause iniziano solo dopo `onEnd`, senza stimare la durata dell’audio.
- `src/lib/speech.ts`: contratto del motore vocale e adapter Web Speech storico, mantenuto per compatibilità e test. In produzione viene usato il motore locale che restituisce PCM.
- `src/lib/preferences.ts`: preferenze validate e versionate in `localStorage`, con fallback quando lo storage è bloccato o corrotto.

## Privacy e audio locale

Parole, testi, campioni vocali e audio del dettato restano solo in memoria nella scheda. Il ricaricamento li elimina; `localStorage` conserva esclusivamente le preferenze. La cache dei campioni vocali è limitata a 8 MB e non viene scritta sul dispositivo.

Il motore e i dati vocali si caricano dal sito al primo utilizzo. La sintesi non richiede chiavi, abbonamenti o chiamate a server TTS. Le voci hanno una qualità meccanica. Il pacchetto `@echogarden/espeak-ng-emscripten` è fissato alla versione 0.3.5; il worker indipendente, la licenza GPL-3.0 e i riferimenti al sorgente compilabile sono distribuiti insieme ai dati sotto `vendor/espeak/`.

Ogni sessione viene preparata come un singolo file PCM WAV: anche le pause sono campioni audio. La prosecuzione a schermo spento usa la riproduzione multimediale nativa, senza dipendere dai timer della pagina. I comandi del dispositivo possono mettere in pausa, riprendere e cambiare segmento quando Media Session è supportata. Il browser può comunque essere chiuso dal sistema o da modalità di risparmio energetico particolarmente restrittive; blocco schermo e continuità vanno verificati su Android e iOS reali.

Il limite di preparazione è 20 minuti, per contenere memoria e tempo di generazione. Se viene superato, l’app chiede di ridurre parole o pause. La preparazione si può annullare; il worker viene fermato e un risultato tardivo non può avviare audio. La soluzione resta nascosta fino alla richiesta esplicita.

## Test e verifica dei dispositivi

La suite Vitest usa un motore vocale simulato e timer controllati. Copre parsing, accenti e duplicati, segmentazione multilingue con/fallback, conservazione del contenuto, abbreviazioni, mescolamento, ordine stabile al riavvio, fine effettiva della voce, ripetizioni, countdown, pausa/ripresa, navigazione rapida, callback obsoleti o duplicati, errori, cleanup, voci tardive e mancanti, soluzione assente dal DOM e persistenza senza salvare il materiale. L’adapter Web Speech è verificato separatamente con una API simulata.

Verifiche eseguite nell’ambiente di sviluppo il 28 novembre 2026:

| Ambiente                                       | Esito e limite                                                                                                                                                                                                                                                 |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Vitest + React Testing Library                 | 135 test superati, più verifica del motore locale reale nelle quattro lingue.                                                                                                                                                                                                                             |
| TypeScript + Vite                              | Build statica di produzione superata, base `/dettati/`.                                                                                                                                                                                                        |
| Chromium 156.0.8078.79 desktop Linux del cloud | Verificati interfaccia, conteggio parole/frasi, controllo velocità da tastiera, preferenze dopo ricaricamento e testo non salvato. Il motore locale è verificato con dati reali in Node; la prova del nuovo lettore nel browser è in attesa di autorizzazione. |
| Layout con zoom fino al 400%                   | Verificate disposizione a una colonna e assenza di overflow orizzontale anche a circa 312 px CSS. Non equivale a una prova su dispositivo mobile reale.                                                                                                        |
| Chrome/Edge desktop        | Da verificare su dispositivo reale.                                                                                                                                                                                                                            |
| Chrome Android                                 | Da verificare su dispositivo reale.                                                                                                                                                                                                                            |
| Safari / iOS                                   | Da verificare su dispositivo reale.                                                                                                                                                                                                                            |

Prima dell’uso in classe eseguire su ciascuno dei browser/dispositivi mancanti: anteprima e parole isolate (`Straße`, `mañana`, `thought`, `école` nelle lingue appropriate); testo con abbreviazioni; 1 e 3 letture; pause a zero e non zero; pausa/ripresa durante voce e countdown; pressioni rapide di ripeti/precedente/successivo; soluzione nascosta anche allo screen reader; cambio scheda e blocco/sblocco schermo durante voce e countdown, ritorno alla configurazione e ricaricamento. Annotare dispositivo, versione, voce e risultati: l’emulazione non certifica audio, pronuncia o comportamento di Safari/iOS.

## Deploy su GitHub Pages

**La sorgente di Pages deve essere GitHub Actions, non la pubblicazione dal ramo `main`.** Il file `index.html` dei sorgenti carica `/src/main.tsx`: pubblicarlo direttamente produce una pagina inutilizzabile perché i browser non eseguono TSX. Vite genera invece `dist/index.html` con riferimenti a `/dettati/assets/*.js` e `*.css`. Il workflow pubblica esclusivamente `dist/`; `npm run build` verifica anche la presenza dei file compilati e il corretto prefisso degli asset. Prima del deploy viene controllato che la sorgente Pages sia `workflow`, con un messaggio esplicito in caso di configurazione errata. L’HTML include un messaggio di caricamento e un’alternativa senza JavaScript invece di una radice completamente vuota.

La GitHub Action `.github/workflows/pages.yml` esegue `npm ci`, test e build su ogni pull request e push a `main`. Solo un push a `main` o un avvio manuale del workflow carica `dist/` e pubblica su Pages; le pull request non pubblicano. Il job di deploy usa l’ambiente `github-pages` con i permessi `pages: write` e `id-token: write`.

L’amministratore del repository deve attivare una volta **Settings → Pages → Build and deployment → Source: GitHub Actions** e consentire l’esecuzione delle Actions. Se l’ambiente `github-pages` ha regole di approvazione, il deploy attenderà l’approvazione prevista da quelle regole. Fare poi il merge della PR in `main`, oppure eseguire **Actions → Verify and deploy Pages → Run workflow** sul ramo `main`.

Il percorso pubblico previsto è `https://rickymusu-bit.github.io/dettati/`. `vite.config.ts` imposta esplicitamente `base: '/dettati/'`; per un repository con altro nome o un dominio personalizzato adattare quel valore. Il sito è interamente statico e non richiede segreti di deploy o servizi vocali a consumo.

Verifica dell’aggiornamento raccolte del 28 novembre 2026: test di vocabolari, livelli, copie modificabili, limite delle parole, mescolamento prima dell’estrazione, modifiche indipendenti per lingua/tema/livello, lista personalizzata separata, ripetizione del sottoinsieme, mancata persistenza del materiale e corrispondenza tra lingua della voce e raccolta. Nella build di produzione aperta in Chromium sono stati controllati la raccolta Colori avanzata, rimozione di `rosso`, aggiunta di due espressioni e scelta di 5 parole su 31. Con zoom al 400% non è stato rilevato overflow orizzontale a circa 291 px CSS. Rimangono validi i limiti delle prove audio e su dispositivi reali indicati sopra.

Verifica lingua e calendario del 28 novembre 2026: 81 test superati, inclusi cambio automatico di lingua della voce, preferenza per voci locali, preservazione delle varianti regionali nella stessa lingua, caricamento tardivo delle voci, blocco di anteprima/avvio senza una voce adatta, migrazione delle preferenze e gruppi completi del calendario nelle sei lingue. Nella build di produzione in Chromium sono stati verificati i 22 elementi del calendario intermedio in inglese e i 30 elementi avanzati in italiano: il campo della lingua vocale segue la raccolta, anche quando il browser non dispone di voci per riprodurla.

Verifica della issue #5 del 28 novembre 2026: 92 test superati. Coperti home a due scelte, singola scheda attiva, tassonomia, conservazione delle modifiche tra sottoargomenti e composizioni, lista personale, blocco dell’elenco vuoto, impostazioni, voci britanniche mancanti/tardive, varianti francesi, estrazione casuale prima del limite, riavvio e privacy. Nella build di produzione in Chromium sono stati verificati accesso con Invio, scelta della lingua con i tasti freccia e focus visibile, percorso francese completo fino alle impostazioni, rimozione di lundi e aggiunta di École/New York senza perdita al cambio di sottoargomento, composizione Colori/Casa e preparazione britannica senza voci. Home e quattro passaggi non mostrano overflow orizzontale a circa 299 px CSS con zoom al 400%. Non si tratta di una certificazione di Chrome Android o Safari/iOS reali; audio e pronuncia restano da verificare con voci installate.

Verifica economia informativa del 28 novembre 2026: 93 test e build Pages superati, incluso un test UI del conto alla rovescia unico durante pausa e ripresa. In Chromium verificati navigazione da tastiera, focus, modifica delle parole, avvio disabilitato senza voci e apertura di «Informazioni». Home, revisione parole, impostazioni e testo senza overflow orizzontale a 300 px CSS con zoom al 400%. Audio verificato solo con motore simulato.
