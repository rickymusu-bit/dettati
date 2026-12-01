# Dettati.

Dettati predefiniti di parole e testi in inglese, francese e tedesco. Sito statico senza account, analytics, input libero o chiamate TTS durante l’uso.

## Uso

1. Scegli lingua e modalità: lista di parole oppure testo.
2. Scegli una raccolta, oppure mischia liste e sottotemi; puoi rimuovere parole ma non aggiungerle. In biblioteca puoi cercare e filtrare i testi. Le card riportano il CEFR editoriale; **Scuola e CEFR** spiega i riferimenti scolastici orientativi.
3. Scegli la voce. Velocità sempre naturale a **1×**: nessuna elaborazione del timbro, regolazione della velocità o difficoltà di riproduzione. Le precedenti preferenze numeriche vengono ignorate.
4. Premi **Continua**. Prima dell’avvio trovi il consiglio di verificare il volume e una **Prova audio** facoltativa.
5. Seguono **Prima lettura**, **Dettato**, **Rilettura finale**. Segnali distinti aprono e chiudono ciascuna fase; tra fasi ci sono 2 secondi di pausa. La barra mostra la durata rimanente senza countdown numerico. Nel dettato ogni elemento è letto una volta, con 8 secondi per scrivere; nei testi la pausa è di 8 secondi per parola del gruppo. Le letture integrali restano naturali, senza annunciare punteggiatura. Nelle liste le letture iniziale e finale separano gli elementi di 0,3 secondi.
6. Durante il dettato dei testi la punteggiatura di frase e dialogo è obbligatoria: la annuncia l’altra voce della stessa lingua e variante, con pause di 0,25 secondi prima e dopo. Apostrofi interni, trattini delle parole, abbreviazioni e punti decimali restano naturali.
7. **Precedente**, **Pausa/Riprendi**, **Successivo**, **Termina dettato** controllano la sessione. Alla conclusione compaiono le soluzioni, una volta per elemento effettivamente iniziato e nell’ordine del primo ascolto. I salti non contano come ascolto; le letture integrali contribuiscono alle soluzioni. **Nuovo dettato** rimescola le liste. Tutte le parole selezionate vengono usate, nello stesso ordine in tutte le fasi.

Le tre fasi, i segnali e i silenzi sono composti in un solo WAV prima dell’avvio e riprodotti da HTMLAudioElement a 1× con Media Session. Il proseguimento non dipende da timer JavaScript. La continuità a schermo bloccato richiede comunque una prova sui telefoni reali. Limiti: 1.000 elementi e 20 minuti complessivi, senza troncamenti. Il limite viene verificato anche per le aggiunte future al catalogo.

Il volume hardware non è rilevabile dal sito: il test permette di verificarlo senza microfono o permessi aggiuntivi. Muto o volume zero segnalati dall’elemento audio bloccano la riproduzione e mostrano **Attiva audio**.

## Sviluppo e pubblicazione

Node.js 24:

```sh
npm ci
npm run dev
npm test
npm run build
```

Anteprima locale: http://localhost:5173/dettati/. Il workflow **Verify and deploy Pages** controlla le PR e pubblica `dist/` su push a `main`. In Settings → Pages la sorgente deve essere **GitHub Actions**. Sito: https://rickymusu-bit.github.io/dettati/.

La build verifica TypeScript, completezza del catalogo, hash e decodifica degli audio, asset compilati e assenza di sintesi online o strumenti di manutenzione nella distribuzione. La CSP limita le connessioni alla stessa origine. Helvetica, borgogna e sfondo écru; loghi locali trasparenti.

In GitHub Actions la verifica audio è incrementale. A ogni esecuzione vengono
ricontrollati il catalogo completo, i marcatori, la presenza dei file e gli hash
SHA-256 dei byte effettivi. La decodifica e il controllo del formato vengono
riutilizzati solo per file identici già verificati con lo stesso codice,
dipendenze, Node e decoder. Aggiungere liste o testi richiede quindi la
decodifica dei soli nuovi audio; cambiare CSS, componenti grafici o immagini non
fa ripetere le decodifiche esistenti. La cache contiene soltanto nomi di file
verificati ed è salvata dopo il successo del workflow. Se manca, è danneggiata
o cambia il verificatore, il controllo completo riparte automaticamente.

`npm run build` continua a eseguire il controllo completo senza cache per
impostazione predefinita. Il workflow esegue esplicitamente contenuti, test e
audio prima di `npm run build:app` (TypeScript, Vite e verifica della
distribuzione), evitando di ricontrollare gli audio durante la compilazione.
Per usare la stessa ottimizzazione in locale:

```sh
AUDIO_VALIDATION_CACHE=.cache/audio-validation/verified.json npm run build
```

## Manutenzione audio

```sh
npm run audio:plan
npm run audio:check
```

Il dry-run stima le registrazioni mancanti e i caratteri fatturabili senza chiamare Google. Per nuovi contenuti avvia manualmente **Generate predefined audio** sul branch scelto. La chiave `GOOGLE_TTS_API_KEY` rimane nei segreti GitHub ed è disponibile solo al generatore. Il workflow riutilizza gli audio validi, conserva i progressi, rimuove i file non più referenziati e salva un artifact anche in caso di errore. Se GitHub impedisce l’apertura automatica della PR, usa il ramo `audio/generated-*` già creato: non rigenerare soltanto per aprire una PR.

I nuovi clip sono MP3 mono 24 kHz, 48 kbit/s. Le letture integrali usano SSML continuo con timepoint, senza pause aggiunte. Le richieste rispettano il limite Google di 5.000 byte incluso il markup. Controllare [prezzi e quote](https://cloud.google.com/text-to-speech/pricing) e il consumo effettivo in console.

## Miniature e crediti

```sh
npm run media:editor
```

Apri http://127.0.0.1:4174 sulla macchina di manutenzione. L’editor non fa parte del sito pubblico. Scegli la card e l’opera, trascina il ritaglio 16:10 o usa le frecce; regola lo zoom e verifica le anteprime desktop/mobile. Puoi aggiungere un’immagine locale compilando autore, fonte e diritti dell’opera e della fotografia. **Esporta modifiche** salva un pacchetto JSON con configurazione e file WebP:

```sh
npm run media:import -- /percorso/dettati-miniature.json
npm test
npm run build
```

L’importazione verifica tutte le immagini e i ritagli prima di scrivere. I ritagli delle card sono indipendenti, anche se condividono l’opera. Nessuna credenziale GitHub viene usata dall’editor. La pagina **Crediti** raccoglie immagini complete, attribuzioni, fonti, licenze dei testi e del software.

## Spazio

GitHub Pages consente un sito pubblicato fino a 1 GB. Il controllo della build usa un margine prudente di 750 MiB. R2 non è necessario per il catalogo attuale. Rimuovere file dal ramo corrente riduce la distribuzione, senza cancellare la cronologia Git.

Vedere [procedura editoriale](docs/catalogo.md) e [licenze dei contenuti](CONTENT-LICENSE.md). Le prove automatiche non sostituiscono la revisione percettiva e le prove Android/iOS a schermo bloccato.

## Criteri permanenti per i testi

Solo prosa continua contemporanea; niente poesia, teatro, versi, dialoghi estesi, grafie storiche o nomi propri insoliti. Sono ammessi soltanto brevi interventi di discorso diretto con punteggiatura semplice. I criteri per le ricerche automatiche sono salvati in [AGENTS.md](AGENTS.md), nella [procedura di selezione](docs/selezione-testi.md) e nella policy strutturata.

Il catalogo corrente contiene tre estratti divulgativi conformi, uno per lingua. Non si reinseriscono brani esclusi per raggiungere un numero prefissato. `npm run content:check`, la build e il generatore audio richiedono la revisione editoriale di ogni testo prima di pubblicarlo o sintetizzarlo.

## Tema grafico

Carta écru con grana locale CC0, righe e margine CSS; card con angoli vivi e contorni SVG deterministici, diversi per ogni ID. Selezione con tratto ripassato, focus distinto e controlli angolari. Helvetica, colori principali, loghi e opere rimangono invariati. Le righe compaiono anche nelle soluzioni, allineate all’interlinea.

[Specifiche e verifiche](docs/tema-grafico.md) · [Anteprime desktop e mobile](docs/anteprime-tema.md). Le prove visuali usano strumenti facoltativi esterni alle dipendenze del sito.

## Pubblicazioni e ritmo

Il sito rileva le nuove pubblicazioni con un manifest di versione e propone
l'aggiornamento senza interrompere i dettati: [funzionamento e limiti](docs/aggiornamenti.md).

L'implementazione dei tre ritmi della issue #20 comprende preset, avanzate,
preferenze e varianti audio pregenerate. L'attivazione pubblica richiede prima
la revisione dei campioni e il catalogo completo: [procedura e verifiche](docs/ritmo.md).
