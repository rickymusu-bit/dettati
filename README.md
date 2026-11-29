# dettati.

Un sito educativo in italiano per dettare parole e testi in più lingue, in classe o individualmente. Implementa l’MVP della [issue #1](https://github.com/rickymusu-bit/dettati/issues/1).

React, TypeScript e Vite. Il frontend è statico. Le voci Neural Google Cloud dei contenuti predefiniti vengono generate una volta e pubblicate come file statici. Solo il materiale nuovo richiede Google Cloud durante l’uso. Il browser prepara un unico WAV con pause e ripetizioni, riproducibile anche a schermo bloccato. La chiave resta sul backend o nei segreti della generazione iniziale. Gli audio predefiniti funzionano senza backend. Senza audio statici e senza backend usa le voci del dispositivo, con i limiti del browser durante il blocco schermo. Non ci sono account utente, database o analytics.

Configurazione e pubblicazione del backend: [server/README.md](server/README.md).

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

Le voci Google Neural2 sono `en-GB` (A/B), `fr-FR` (F/G), `es-ES` (A/F) e `de-DE` (G/H), una femminile e una maschile per variante. La scelta mostra solo voci della stessa variante.

### Lista di parole

1. **Raccolta**: scegli un tema oppure **Crea la tua lista**. Le raccolte iniziali sono Tempo e stagioni, Colori, Oggetti della casa e Giorni e mesi.
2. **Parole**: nei temi puoi selezionare i sottoargomenti e togliere parole. **Crea la tua lista** riunisce lista personale e composizione: scegli zero, una o più raccolte, poi aggiungi, modifica o cancella parole nello stesso editor multilinea. Parsing per righe e virgole, con accenti, maiuscole ed espressioni composte conservati. Le parole tematiche condivise compaiono una volta; le ripetizioni scritte manualmente sono conservate. Le scelte dei sottoargomenti e le rimozioni rimangono quando una raccolta viene tolta e riaggiunta. La lista deve contenere almeno una parola.
3. **Impostazioni**: la scelta della voce compare solo con più voci della stessa variante; con una sola voce viene usata automaticamente, con zero voci adatte anteprima e avvio sono bloccati. Una voce salvata non più disponibile viene sostituita solo con una della stessa variante. Scegli anteprima, velocità, ripetizioni, pause, ordine e quantità. Non c’è una seconda scelta della lingua indipendente. L’ordine casuale mescola l’intero insieme prima di estrarre il numero di parole richiesto. Le letture sono 1–3; le pause tra letture 0–30 s e per scrivere 0–120 s. Velocità Facile 0.75×, Intermedio 1× e Difficile 1.2×, con regolazione fine 0.5–1.5×. Pause e ripetizioni restano indipendenti dalla velocità.

**Indietro**, **Torna alle modalità** e **Cambia lingua** conservano le scelte e le modifiche nella pagina corrente. Il tasto Indietro del telefono/browser segue le viste interne e i passaggi della lista; Avanti recupera le scelte senza riavviare audio o preparazione. La cronologia contiene solo identificatori di navigazione, mai testi o parole personali. I materiali delle diverse lingue e delle diverse composizioni restano separati in memoria. Il ricaricamento riparte dalla home e non recupera le parole personali.

Le parole eliminate non vengono ripristinate da un semplice cambio di selezione. Nell'editor personale, modificare una parola tematica la rende una voce personale e conserva la rimozione dell'originale. Le bozze personali sono separate per lingua e conservano le raccolte selezionate; il tasto Indietro/Avanti non cancella le modifiche.

La tassonomia iniziale è volutamente piccola:

| Raccolta               | Sottoargomenti                                                                                |
| ---------------------- | --------------------------------------------------------------------------------------------- |
| Giorni e mesi          | Giorni della settimana; mesi dell’anno; ieri, oggi e domani; momenti della giornata; stagioni |
| Il tempo e le stagioni | Cielo e condizioni; stagioni; fenomeni atmosferici                                            |
| I colori               | Colori comuni; tonalità e sfumature                                                           |
| Gli oggetti della casa | Mobili e arredi; oggetti di tutti i giorni                                                    |

**Giorni e mesi** permette di selezionare 7 giorni della settimana, 12 mesi dell’anno e 3 parole per ieri, oggi e domani: 22 parole in ciascuna delle quattro lingue del wizard. Momenti della giornata e stagioni sono gruppi separati; con tutti i sottoargomenti selezionati le parole sono 34. I livelli storici di vocabolario Base/Intermedio/Avanzato e i vocabolari delle altre lingue restano nei dati e nei test: non vengono confusi con i sottoargomenti e non introducono un ulteriore passaggio obbligatorio nel wizard. Il wizard usa il vocabolario completo delle raccolte, organizzato per argomento. L’inglese britannico è una scelta didattica del progetto, senza affermare uno standard normativo unico per l’Europa.

### Testo e svolgimento

**Testo** apre l’editor nella lingua scelta sulla home. **Testo di esempio** carica un breve brano predefinito, modificabile. Incolla il brano e scegli la voce, se ne esiste più di una per la stessa variante. I testi delle diverse lingue restano separati in memoria e si svuotano al ricaricamento. La segmentazione usa `Intl.Segmenter` con fallback, conserva contenuto e punteggiatura e divide le frasi lunghe agli spazi in segmenti di circa 180 caratteri. Gli spazi tra segmenti vengono normalizzati; la punteggiatura non viene annunciata con il suo nome.

Con Google Cloud, **Prepara il dettato** genera un unico WAV con parole, ripetizioni e pause. Poi **Avvia il dettato** avvia la riproduzione con un gesto esplicito, necessario anche per Safari mobile. Durante la sessione l’intera configurazione viene rimossa dal DOM e dall’albero di accessibilità. La soluzione è inserita nella pagina solo dopo richiesta esplicita. La pausa conserva il punto esatto del file audio, anche nel mezzo di una parola. Ripetizione e precedente/successivo spostano il lettore ai punti del file che corrispondono ai segmenti. Il tempo per scrivere è previsto anche dopo l’ultimo segmento. Cambiare scheda o spegnere lo schermo non attiva una pausa dell’app. La pausa rimane esplicita; tornare alla home o abbandonare la pagina ferma la riproduzione. Parole e pause avanzano nel file audio anche se JavaScript viene sospeso; al ritorno nell’app l’interfaccia si riallinea al tempo del lettore.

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
- `src/lib/recorded-speech.ts`, `audio-speech.ts` e `wav.ts`: client HTTP verso il backend, cache PCM in memoria e decodifica WAV. I segmenti predefiniti vengono letti dai file statici; solo quelli nuovi sono inviati ad Google Cloud a gruppi.
- `src/lib/predefined-material.ts`, `static-audio.ts` e `scripts/generate-audio.mjs`: catalogo pubblico, manifest e generazione iniziale riutilizzabile. Il workflow manuale apre una PR con le registrazioni; non genera audio nei normali deploy.
- `server/`: backend Node.js e API REST Google Cloud Text-to-Speech, whitelist delle voci, SSML con timepoint SSML, CORS e limite globale delle richieste.
- `src/lib/prepared-audio.ts` e `src/lib/audio-session.ts`: WAV completo e mappa temporale; un solo elemento audio e comandi Media Session per la schermata di blocco.
- `src/lib/session.ts`: adapter storico Web Speech e macchina a stati esplicita `idle → speaking → waiting → … → completed`, con `paused` ed `error`. È l’unico proprietario del timer di sessione. Ogni interruzione invalida i callback tramite un contatore di generazione. Le pause iniziano solo dopo `onEnd`, senza stimare la durata dell’audio.
- `src/lib/speech.ts`: contratto del motore vocale e adapter Web Speech, usato quando il backend Google Cloud non è configurato.
- `src/lib/preferences.ts`: preferenze validate e versionate in `localStorage`, con fallback quando lo storage è bloccato o corrotto.

## Limite e controllo ortografico

Il limite è **5.000 caratteri da generare per dettato**, contati come caratteri Unicode dopo la normalizzazione. Il contatore nelle impostazioni usa il sottoinsieme effettivamente scelto, anche casuale: cambiare velocità o ripetizioni non effettua una nuova estrazione. Il limite non tronca il materiale e non è un tetto mensile di spesa.

Il riconoscimento cerca in tutte le raccolte della lingua selezionata. Le grafie Unicode equivalenti e gli apostrofi tipografici condividono l'audio; maiuscole e accenti restano distinti. Parole predefinite e campioni già in cache per la voce scelta non consumano il limite; i duplicati da sintetizzare sono contati una sola volta. Nei testi viene contato l'intero segmento nuovo, con spazi e punteggiatura, senza montare frasi da audio di singole parole. Un audio predefinito mancante resta un errore di pubblicazione e non produce una chiamata Google.

Le parole nuove della selezione vengono controllate localmente con nspell e dizionari Hunspell per inglese britannico, francese, spagnolo e tedesco. Il dizionario viene caricato soltanto quando serve, in un Web Worker; il primo caricamento può richiedere alcuni secondi. Si può scegliere una correzione proposta o **Mantieni questa parola**, utile anche per nomi propri e parole rare. Per correggere liberamente si può tornare all'editor. Le conferme restano solo in memoria per bozza, lingua e grafia.

La preparazione resta bloccata mentre il controllo è in corso, se il dizionario non si carica o se rimangono parole da rivedere. Un errore permette di riprovare il controllo. I suggerimenti sono al massimo tre; per termini oltre 32 caratteri non vengono calcolate alternative onerose, ma restano controllo e conferma. Numeri e punteggiatura non sono errori ortografici. Il materiale del controllo non viene inviato a un servizio esterno.

Ogni richiesta Google rispetta comunque 5.000 byte UTF-8 compreso il markup, attraverso la suddivisione automatica. Restano il limite di 1.000 segmenti e di 20 minuti di audio. `npm run spelling:prepare` copia i dizionari e le relative licenze nella build; le dipendenze e le origini esatte sono indicate nel link **Licenze dei dizionari** dentro Informazioni.

## Privacy e audio

Solo il materiale nuovo viene inviato a Microsoft tramite il backend; non viene salvato dal codice del server. Il materiale personale, i campioni PCM decodificati e il WAV del dettato restano in memoria; il ricaricamento li elimina. Le registrazioni pubbliche possono essere conservate nella cache HTTP del browser. `localStorage` conserva esclusivamente le preferenze. La cache PCM è limitata a 8 MB. Il motore meccanico eSpeak è stato rimosso.

Il limite è 20 minuti per dettato. Gli audio sono generati a velocità normale; il lettore nativo regola la velocità mantenendo l’altezza della voce. Le pause sono compensate per mantenere i secondi richiesti e sono campioni audio: la riproduzione multimediale nativa e i comandi Media Session non dipendono dai timer della pagina. La preparazione è annullabile e un risultato tardivo non avvia audio. Il browser può comunque essere chiuso dal sistema; continuità e pronuncia devono essere verificate su Android e iOS reali con gli audio Google Cloud.

## Test

`npm test` copre liste, segmentazione, voci e varianti, preferenze, UI, navigazione Back/Forward, annullamento, WAV, timeline, pausa/ripresa e Media Session con API simulate. I test Google Cloud verificano riuso statico, chiamate solo per segmenti nuovi, nessun ripiego live per audio predefiniti mancanti, generazione riutilizzabile e ripresa dopo errori, velocità e pause indipendenti, limiti, input SSML, timepoint SSML e annullamento e timeout del fornitore. I test HTTP verificano CORS, dati UTF-8, assenza di dettagli privati negli errori, serializzazione e quota di richieste.

I test non richiedono chiavi né consumano quota Google Cloud. `npm run build` controlla TypeScript e i percorsi degli asset Pages. La verifica dal vivo di Google Cloud e del blocco schermo richiede un progetto Google Cloud con API e fatturazione configurate e telefoni reali.

## Deploy su GitHub Pages

**La sorgente di Pages deve essere GitHub Actions, non la pubblicazione dal ramo `main`.** Il file `index.html` dei sorgenti carica `/src/main.tsx`: pubblicarlo direttamente produce una pagina inutilizzabile perché i browser non eseguono TSX. Vite genera invece `dist/index.html` con riferimenti a `/dettati/assets/*.js` e `*.css`. Il workflow pubblica esclusivamente `dist/`; `npm run build` verifica anche la presenza dei file compilati e il corretto prefisso degli asset. Prima del deploy viene controllato che la sorgente Pages sia `workflow`, con un messaggio esplicito in caso di configurazione errata. L’HTML include un messaggio di caricamento e un’alternativa senza JavaScript invece di una radice completamente vuota.

La GitHub Action `.github/workflows/pages.yml` esegue `npm ci`, test e build su ogni pull request e push a `main`. Solo un push a `main` o un avvio manuale del workflow carica `dist/` e pubblica su Pages; le pull request non pubblicano. Il job di deploy usa l’ambiente `github-pages` con i permessi `pages: write` e `id-token: write`.

L’amministratore del repository deve attivare una volta **Settings → Pages → Build and deployment → Source: GitHub Actions** e consentire l’esecuzione delle Actions. Se l’ambiente `github-pages` ha regole di approvazione, il deploy attenderà l’approvazione prevista da quelle regole. Fare poi il merge della PR in `main`, oppure eseguire **Actions → Verify and deploy Pages → Run workflow** sul ramo `main`.

Il percorso pubblico previsto è `https://rickymusu-bit.github.io/dettati/`. `vite.config.ts` imposta esplicitamente `base: '/dettati/'`; per un repository con altro nome o un dominio personalizzato adattare quel valore. Il frontend è statico. Per Google Cloud configura la variabile pubblica Actions `TTS_BACKEND_URL` con l’URL HTTPS del backend seguito da `/synthesize`, poi esegui una nuova build. Le credenziali Google Cloud devono restare sul backend: vedi [la guida](server/README.md).

Gli audio predefiniti vanno generati una prima volta con **Actions → Generate predefined audio** e i il segreto `GOOGLE_TTS_API_KEY`. `npm run audio:plan` mostra il lavoro restante senza consumare quota; `npm run audio:generate` salva i file e riutilizza quelli esistenti. Il catalogo iniziale vuoto non contiene audio reali: vedi [la guida](server/README.md).

Google Neural2 include 1 milione di caratteri al mese, poi l’uso è addebitato automaticamente: la fatturazione deve essere attiva. La stima `audio:plan` include anche il markup SSML fatturabile. Le richieste rispettano il limite Google di 5.000 byte UTF-8 con un helper condiviso tra frontend, generatore e backend.
