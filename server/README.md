# Google Cloud Text-to-Speech

Voci **Neural2** nelle varianti `en-GB`, `fr-FR`, `es-ES` e `de-DE`. Le raccolte tematiche, i testi di esempio e le anteprime usano audio statici; solo i contenuti personali nuovi richiedono il backend durante l’uso.

## Preparare Google Cloud

1. Apri la [console Google Cloud](https://console.cloud.google.com/) e crea un progetto dedicato a Dettati.
2. Collega un account di fatturazione e abilita **Cloud Text-to-Speech API** (`texttospeech.googleapis.com`).
3. In **API e servizi → Credenziali** crea una chiave API e limita le **restrizioni API** a **Cloud Text-to-Speech API**. La chiave serve sul server, non nel browser: non applicare restrizioni per referrer web. Se l'hosting ha IP fissi, puoi limitare anche gli IP del server.
4. Conserva la chiave esclusivamente nei segreti GitHub e/o del backend, come `GOOGLE_TTS_API_KEY`. Non inserirla in chat, nel repository, nelle variabili pubbliche o in variabili `VITE_*`.

[Neural2 include 1 milione di caratteri gratuiti al mese](https://cloud.google.com/text-to-speech/pricing), poi costa 16 USD per milione. **La fatturazione deve essere attiva e il superamento della quota gratuita viene addebitato automaticamente.** Imposta avvisi di budget e controlla le quote del progetto; gli avvisi di budget non sono un tetto di spesa. L'hosting del backend è separato. Questo codice non crea progetti, account di fatturazione o risorse cloud.

## Generare una volta gli audio predefiniti

1. Nel repository GitHub → **Settings → Secrets and variables → Actions → Secrets** aggiungi `GOOGLE_TTS_API_KEY`.
2. Dopo il merge del codice, apri **Actions → Generate predefined audio → Run workflow** su `main`.
3. Il workflow genera i WAV mancanti e apre una PR pronta con `public/audio/manifest.json` e le registrazioni. Dopo il merge della PR degli audio, il normale deploy Pages pubblica i file.

Se GitHub impedisce alle Actions di creare PR, abilita **Settings → Actions → General → Allow GitHub Actions to create and approve pull requests**, oppure crea la PR dal ramo `audio/generated-*` già pubblicato. Il workflow non approva né unisce PR.

Gli audio pubblicati funzionano senza un backend attivo. Selezioni, composizioni, quantità, ordine, velocità e ripetizioni riutilizzano gli stessi file. Le voci sono definite in `shared/tts-voices.json`; gli audio sono indicizzati per voce e testo, così un file di un altro fornitore non viene riutilizzato come voce Google.

Il catalogo attuale comprende **1.000 registrazioni**, otto voci e circa 7.652 caratteri di testo. Google conta anche il markup SSML, esclusi i tag `mark`: per la stima aggiornata, senza consumare quota, esegui:

```sh
npm run audio:plan
```

Per generare dal computer, copia `server/.env.example` in `server/.env`, inserisci la chiave localmente e usa:

```sh
npm ci
npm run audio:generate
npm run audio:check -- --complete
```

Il generatore verifica hash SHA-256 e decodifica WAV e sintetizza solo registrazioni mancanti o corrotte. Salva i progressi dopo ogni gruppo e può essere ripreso dalla stessa cartella. Su Actions i file parziali sono conservati nell'artifact `predefined-audio`: scaricalo in `public/audio/` del checkout prima di rilanciare localmente un run interrotto, evitando di ripetere le sintesi concluse. I normali deploy non effettuano sintesi.

Una build con catalogo parziale o corrotto viene bloccata. Il manifest vuoto iniziale consente di verificare il codice prima di creare il progetto: **non contiene registrazioni reali**. Senza audio statici e senza backend resta la voce del dispositivo. Se il motore Google è attivo, un audio predefinito assente produce un errore e non viene rigenerato durante l’uso.

## Backend per i soli contenuti personali

Il server richiede **Node.js 24** e queste variabili:

| Variabile            | Valore                                         |
| -------------------- | ---------------------------------------------- |
| `GOOGLE_TTS_API_KEY` | Chiave API segreta del progetto Google Cloud   |
| `ALLOWED_ORIGINS`    | `https://rickymusu-bit.github.io`              |
| `PORT`               | Porta fornita dall'hosting; predefinita `8787` |

Pubblicalo con HTTPS su un servizio che supporta Node.js 24 o Docker. GitHub Pages non esegue backend. Dal repository:

```sh
docker build -f server/Dockerfile -t dettati-tts .
docker run --rm --env-file server/.env -p 8787:8787 dettati-tts
```

In alternativa usa `npm ci --omit=dev` e `node server/index.mjs`, con la chiave nei segreti dell'hosting. `GET /health` verifica il processo, senza provare la chiave né consumare sintesi.

Nel repository GitHub → **Settings → Secrets and variables → Actions → Variables** aggiungi `TTS_BACKEND_URL` con l'indirizzo completo `https://<backend>/synthesize`, poi ricostruisci Pages. Questo URL è pubblico e non contiene la chiave; la build lo legge come `VITE_TTS_URL`.

Con il catalogo pubblicato e senza URL del backend, l'app legge i contenuti predefiniti e segnala che il servizio personale non è configurato quando necessario. Non cambia motore nel mezzo di un dettato.

Per una prova locale, in due terminali:

```sh
npm run tts:serve
```

```sh
VITE_TTS_URL=http://localhost:8787/synthesize npm run dev
```

Apri `http://localhost:5173/dettati/`. Prova una raccolta e una lista personale che contenga parole note e nuove; solo quelle nuove devono produrre POST al backend. L'avvio del file pronto richiede un secondo tocco. Pronuncia, altezza della voce e blocco/sblocco schermo richiedono prove su Android e iOS reali.

## Limiti e trattamento dei dati

- Il limite Google è **5.000 byte UTF-8 per richiesta**, compresi markup, caratteri accentati ed escape XML. Frontend, generatore e backend usano la stessa costruzione SSML e lo stesso conteggio; una richiesta contiene al massimo 100 segmenti. Il limite [Neural2 del progetto](https://cloud.google.com/text-to-speech/quotas) è normalmente 1.000 richieste/minuto.
- Il backend mantiene un limite applicativo prudenziale di **20 richieste/minuto per processo** e serializza le chiamate. Questo limite non garantisce di restare sotto la quota mensile gratuita. CORS limita le origini browser, non autentica i client: un endpoint pubblico può consumare la quota del progetto. Più istanze richiederebbero un limitatore condiviso.
- La sintesi usa l'API REST `v1beta1`, `LINEAR16` mono a 24 kHz e `SSML_MARK`. I segni sono solo tra segmenti parlati; i tempi restituiti e una pausa separatrice di 200 ms permettono di estrarre le registrazioni senza tag ai bordi o segni consecutivi. Il primo segmento parte dall'inizio del WAV e l'ultimo termina alla fine, conservando l'attacco e la coda della voce.
- I file pubblici usano la cache HTTP. Il PCM decodificato ha una cache in memoria limitata a 8 MB. Anche i contenuti nuovi vengono sintetizzati a velocità normale e riutilizzati cambiando velocità. Ricaricare la pagina o ripreparare materiale personale espulso dalla cache può richiedere una nuova sintesi.
- Il lettore nativo usa `playbackRate` e `preservesPitch`; i silenzi sono compensati per mantenere i secondi impostati. La sessione è un singolo WAV e non dipende dai timer JavaScript.
- Solo il materiale nuovo passa dal backend a Google Cloud. Il codice non lo scrive su disco, database o log e restituisce `Cache-Control: no-store`. Controlla separatamente eventuali log/proxy dell'hosting e le condizioni di Google Cloud. La chiave resta sul server; il frontend non chiama direttamente Google.
- Limite per dettato: 5.000 caratteri Unicode da sintetizzare, escludendo audio predefiniti e cache della voce scelta; inoltre 1.000 segmenti e 20 minuti di audio. Le richieste vengono suddivise mantenendo il limite Google di 5.000 byte con il markup. Il controllo ortografico locale e la revisione esplicita precedono qualsiasi sintesi nell’app. Il limite per dettato non è un tetto mensile di spesa. Annullare interrompe l'attesa; una richiesta già elaborata da Google può comunque consumare quota. Errori, throttling e timeout sono restituiti senza dettagli privati del fornitore.

I test usano risposte Google simulate, senza credenziali o consumi. Il progetto, la fatturazione e la prima generazione devono essere configurati prima della prova con le voci reali.
