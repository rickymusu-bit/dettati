# Dettati.

Dettati di parole e testi in inglese, francese, spagnolo e tedesco. Il sito è statico: tutti i materiali e gli audio sono predefiniti. Non contiene editor, account, backend, analytics o chiamate di sintesi durante l’uso.

## Uso

1. Scegli la lingua e la modalità: lista di parole oppure testo.
2. Per le parole scegli una raccolta o **Mischia le liste**. Puoi selezionare i sottoargomenti e rimuovere parole. I termini condivisi compaiono una volta; non si possono aggiungere parole o modificare testi.
3. Scegli Principiante, Intermedio, Avanzato o Esperto. I controlli precisi di voce, velocità, ripetizioni e pause sono in **Impostazioni avanzate**. Nelle liste puoi scegliere quante parole dettare; l’ordine è sempre casuale.
4. Premi **Continua** e attendi il caricamento. La schermata pronta consiglia di verificare il volume e offre **Prova audio**, facoltativa, e **Avvia il dettato**. La prova usa l’anteprima statica della voce selezionata, precaricata per avviarsi dal tocco; avviare il dettato interrompe la prova.
5. Durante l’ascolto sono visibili soltanto la numerazione **Parola N di M** (oppure **Gruppo** nei testi, con l’indicazione delle letture integrali) e i comandi **Precedente**, **Pausa/Riprendi**, **Successivo**, **Termina dettato**. Non ci sono countdown o anticipazioni delle soluzioni.
6. **Termina dettato** e la conclusione naturale mostrano automaticamente le soluzioni: una volta per ogni parola iniziata, nell’ordine del primo ascolto, escludendo quelle saltate. **Nuovo dettato** torna alle impostazioni e prepara una nuova estrazione casuale. Il Back del browser resta disponibile anche senza pulsanti Indietro nel lettore.

Sono disponibili cinque brani per lingua, una biblioteca con ricerca e filtri facoltativi e otto voci nelle varianti en-GB, fr-FR, es-ES e de-DE. La homepage mostra soltanto il nome della lingua. Le scelte delle raccolte e le rimozioni restano in memoria; localStorage conserva le preferenze, senza materiale personale.

Gli audio vengono scaricati dal sito e composti localmente in un unico WAV con pause e ripetizioni. Per le liste, il lettore nativo regola la velocità mantenendo l’altezza. Per i testi, un Worker locale prepara le diverse velocità delle tre fasi, mantenendo il timbro e lasciando il lettore a 1×. Entrambi supportano Media Session. La riproduzione non dipende da timer JavaScript e può continuare a schermo bloccato; la continuità effettiva dipende dal dispositivo e va verificata su telefoni reali. Il limite è 1.000 segmenti e 20 minuti. Un file mancante produce un errore senza richiedere una nuova sintesi.

I campi delle pause consentono cancellazione e riscrittura prima della conferma. I limiti sono 0–30 secondi tra letture e 0–120 secondi per scrivere; la pausa tra letture si applica solo quando le letture sono almeno due. Quantità e materiale determinano la selezione: cambiare velocità o pause e riprovare un caricamento non rimescola l’ordine. Il vecchio parametro di ordinamento salvato viene ignorato e rimosso dalle preferenze.

Il volume hardware non è rilevabile in modo affidabile dal sito. La prova permette di regolarlo manualmente, senza microfono o altri permessi. Solo il muto o il volume zero segnalati dall’elemento audio bloccano avvio/ripresa: **Attiva audio** riabilita il lettore tramite gesto dell’utente. Se viene silenziato durante il dettato, questo si mette in pausa conservando la posizione.

Lo storico delle parole riprodotte è locale alla sessione. Tiene conto degli intervalli di riproduzione continua, anche quando mancano callback della pagina a schermo bloccato; un salto o una pausa non vengono conteggiati come ascolto delle parole attraversate.

## Sviluppo e verifiche

Richiede Node.js 24.

```sh
npm ci
npm run dev
npm test
npm run build
```

Il percorso locale è `http://localhost:5173/dettati/`. `npm run build` verifica TypeScript, il catalogo completo, hash SHA-256, WAV e risorse Pages. I test coprono selezione e mix, rimozioni, lingue, navigazione Back/Forward, caricamento, annullamento, audio nativo, impostazioni e assenza di sintesi online. Non usano credenziali e non consumano quota.

L’interfaccia usa Helvetica, borgogna #72263D, sfondo écru #FAF7EF e pannelli crema #FFFCF6. I loghi in corsivo da penna stilografica `Dettati.` e `D.` sono immagini locali con trasparenza. La Content Security Policy limita le connessioni del sito alla stessa origine.

## Pubblicazione

In GitHub **Settings → Pages → Build and deployment → Source** seleziona **GitHub Actions**. Il workflow **Verify and deploy Pages** esegue test e build sulle PR; pubblica `dist/` solo su push a `main` o avvio manuale. Non pubblicare direttamente i sorgenti dal ramo: `index.html` deve essere compilato da Vite.

Sito: https://rickymusu-bit.github.io/dettati/. Non servono variabili di backend né credenziali nel deploy; la vecchia variabile `TTS_BACKEND_URL` non viene più letta. Il backend HTTP è stato eliminato e non deve essere distribuito.

## Audio del catalogo: solo manutenzione

Il catalogo comprende 5.296 registrazioni Google Cloud Neural2: le 1.000 già pubblicate sono riutilizzate e le 4.296 aggiuntive sono MP3 pre-generati. Il generatore amministrativo è separato dall’app: `scripts/tts/` contiene esclusivamente l’adattatore Google usato dal generatore, senza server HTTP. Solo un manutentore che modifica il catalogo può avviare nuove sintesi.

```sh
npm run audio:plan
npm run audio:check -- --complete
```

Il piano mostra registrazioni mancanti e caratteri stimati senza chiamare Google. Per nuovi contenuti, configura `GOOGLE_TTS_API_KEY` nei **Repository secrets** ed esegui manualmente **Actions → Generate predefined audio**. La chiave è esposta soltanto al passo di generazione; non entra in build o browser. Il workflow non parte da visite al sito, PR o normali deploy. In locale il generatore legge la variabile d’ambiente `GOOGLE_TTS_API_KEY` con `npm run audio:generate`.

Il generatore riutilizza WAV e MP3 validi, salva i progressi e pubblica un ramo con i file. Per l’apertura automatica della PR serve **Settings → Actions → General → Allow GitHub Actions to create and approve pull requests**; altrimenti apri la PR dal ramo `audio/generated-*` già creato. Non rilanciare la sintesi soltanto per creare una PR. Gli artifact conservano anche i progressi parziali di una generazione interrotta.

Google richiede API e fatturazione attive. Le richieste rispettano 5.000 byte UTF-8 incluso il markup; `audio:plan` comprende il markup fatturabile. Le condizioni economiche sono nella [pagina ufficiale](https://cloud.google.com/text-to-speech/pricing).

## Biblioteca illustrata e difficoltà

La prima fase della issue #14 aggiunge 20 brani verificabili nelle quattro lingue, 25 temi e raccolte ortografiche, ricerca e filtri combinabili, opere d'arte locali con crediti e tre fasi di dettatura dei testi. I livelli Principiante, Intermedio, Avanzato ed Esperto regolano insieme velocità, letture e pause; i controlli precisi sono in Impostazioni avanzate. Il livello linguistico dei testi è indipendente.

Vedere [procedura editoriale e audio](docs/catalogo.md) e [licenze dei contenuti](CONTENT-LICENSE.md). L'espansione successiva del campione richiede prima la revisione percettiva e le prove su telefoni reali descritte nella procedura.
