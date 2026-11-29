# Dettati.

Dettati di parole e testi in inglese, francese, spagnolo e tedesco. Il sito è statico: tutti i materiali e gli audio sono predefiniti. Non contiene editor, account, backend, analytics o chiamate di sintesi durante l’uso.

## Uso

1. Scegli la lingua e la modalità: lista di parole oppure testo.
2. Per le parole scegli una raccolta o **Mischia le liste**. Puoi selezionare i sottoargomenti e rimuovere parole. I termini condivisi compaiono una volta; non si possono aggiungere parole o modificare testi.
3. Imposta voce, velocità, ripetizioni e pause. Nelle liste puoi scegliere quantità e ordine delle parole.
4. Premi **Continua**, attendi il caricamento e poi **Avvia il dettato**. **Indietro** riporta alle impostazioni; **Mostra soluzione** rivela il materiale.

Sono disponibili un testo per lingua e otto voci nelle varianti en-GB, fr-FR, es-ES e de-DE. La homepage mostra soltanto il nome della lingua. Le scelte delle raccolte e le rimozioni restano in memoria; localStorage conserva le preferenze, senza materiale personale.

Gli audio vengono scaricati dal sito e composti localmente in un unico WAV con pause e ripetizioni. Il lettore nativo regola la velocità mantenendo l’altezza e supporta Media Session. La riproduzione non dipende da timer JavaScript e può continuare a schermo bloccato; la continuità effettiva dipende dal dispositivo e va verificata su telefoni reali. Il limite è 1.000 segmenti e 20 minuti. Un file mancante produce un errore senza richiedere una nuova sintesi.

## Sviluppo e verifiche

Richiede Node.js 24.

```sh
npm ci
npm run dev
npm test
npm run build
```

Il percorso locale è `http://localhost:5173/dettati/`. `npm run build` verifica TypeScript, il catalogo completo, hash SHA-256, WAV e risorse Pages. I test coprono selezione e mix, rimozioni, lingue, navigazione Back/Forward, caricamento, annullamento, audio nativo, impostazioni e assenza di sintesi online. Non usano credenziali e non consumano quota.

L’interfaccia usa Helvetica. I loghi in corsivo da penna stilografica `Dettati.` e `D.` sono immagini locali con trasparenza. La Content Security Policy limita le connessioni del sito alla stessa origine.

## Pubblicazione

In GitHub **Settings → Pages → Build and deployment → Source** seleziona **GitHub Actions**. Il workflow **Verify and deploy Pages** esegue test e build sulle PR; pubblica `dist/` solo su push a `main` o avvio manuale. Non pubblicare direttamente i sorgenti dal ramo: `index.html` deve essere compilato da Vite.

Sito: https://rickymusu-bit.github.io/dettati/. Non servono variabili di backend né credenziali nel deploy; la vecchia variabile `TTS_BACKEND_URL` non viene più letta. Il backend HTTP è stato eliminato e non deve essere distribuito.

## Audio del catalogo: solo manutenzione

Le 1.000 registrazioni Google Cloud Neural2 già pubblicate sono riutilizzate. Il generatore amministrativo è separato dall’app: `scripts/tts/` contiene esclusivamente l’adattatore Google usato dal generatore, senza server HTTP. Solo un manutentore che modifica il catalogo può avviare nuove sintesi.

```sh
npm run audio:plan
npm run audio:check -- --complete
```

Il piano mostra registrazioni mancanti e caratteri stimati senza chiamare Google. Per nuovi contenuti, configura `GOOGLE_TTS_API_KEY` nei **Repository secrets** ed esegui manualmente **Actions → Generate predefined audio**. La chiave è esposta soltanto al passo di generazione; non entra in build o browser. Il workflow non parte da visite al sito, PR o normali deploy. In locale il generatore legge la variabile d’ambiente `GOOGLE_TTS_API_KEY` con `npm run audio:generate`.

Il generatore riutilizza WAV validi, salva i progressi e pubblica un ramo con i file. Per l’apertura automatica della PR serve **Settings → Actions → General → Allow GitHub Actions to create and approve pull requests**; altrimenti apri la PR dal ramo `audio/generated-*` già creato. Non rilanciare la sintesi soltanto per creare una PR. Gli artifact conservano anche i progressi parziali di una generazione interrotta.

Google richiede API e fatturazione attive. Le richieste rispettano 5.000 byte UTF-8 incluso il markup; `audio:plan` comprende il markup fatturabile. Le condizioni economiche sono nella [pagina ufficiale](https://cloud.google.com/text-to-speech/pricing).
