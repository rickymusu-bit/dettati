# Azure Speech F0

Backend Node.js 24 per sintetizzare soltanto parole e testi nuovi. Le raccolte, i testi di esempio e le anteprime usano registrazioni statiche da GitHub Pages, senza chiamate Azure durante l’uso. Non vengono create risorse Azure o attivati piani a pagamento.

## Generare una volta gli audio predefiniti

1. Crea una risorsa Speech **Free F0** nel [portale Azure](https://portal.azure.com/). Non scegliere S0 se F0 non è disponibile.
2. Nel repository GitHub → **Settings → Secrets and variables → Actions → Secrets** aggiungi `AZURE_SPEECH_KEY` e `AZURE_SPEECH_REGION`. La regione è quella effettiva della risorsa, per esempio `westeurope`. Sono segreti per la sola generazione: non inserirli in variabili pubbliche, sorgenti o chat.
3. Dopo il merge del codice, apri **Actions → Generate predefined audio → Run workflow** su `main`. Il workflow genera gli audio mancanti a velocità normale e apre una PR pronta con i WAV e `public/audio/manifest.json`. Se GitHub non consente alle Actions di creare PR, abilita **Settings → Actions → General → Allow GitHub Actions to create and approve pull requests**, oppure crea la PR dal ramo `audio/generated-*` già pubblicato. Il workflow non approva né unisce PR.
4. Dopo il merge della PR degli audio, il normale deploy Pages pubblica i file. Per i contenuti predefiniti non serve un backend attivo. Ogni parola e segmento ha un audio per voce; selezioni, composizioni, quantità, ordine, velocità e ripetizioni riutilizzano gli stessi file.

Il catalogo attuale comprende 1.000 registrazioni (otto voci) e circa 7.652 caratteri di testo da sintetizzare inizialmente. Il conteggio aggiornato, senza chiamate Azure, si ottiene con:

```sh
npm run audio:plan
```

Per generare dal proprio computer, configura `server/.env` come nell'esempio e usa:

```sh
npm run audio:generate
npm run audio:check -- --complete
```

Il generatore verifica hash SHA-256 e WAV esistenti e sintetizza solo registrazioni mancanti o corrotte. Salva i progressi dopo ogni gruppo, con richieste distanziate per F0. Puoi riprenderlo dalla stessa cartella dopo un'interruzione. Su Actions i file parziali sono conservati nell'artifact `predefined-audio`: per riprendere un run fallito senza ripetere le sintesi già concluse, scarica l'artifact nella cartella `public/audio/` del checkout prima di rilanciare il generatore. Le build e i normali deploy non effettuano sintesi.

Una build con catalogo parziale o corrotto viene bloccata. Il manifest vuoto iniziale consente di verificare e unire il codice prima di avere le credenziali; **non contiene registrazioni**. Fino alla prima generazione, senza backend configurato resta la lettura del dispositivo. Se Azure è configurato, un audio predefinito assente produce un errore e non viene sostituito da una sintesi live. Le registrazioni reali richiedono la risorsa F0: i test non producono file vocali da pubblicare.

## Configurazione del backend per i contenuti personalizzati

1. Nel [portale Azure](https://portal.azure.com/) crea una risorsa **Speech**, selezionando il piano **Free F0**, e annota la regione. Se F0 non è disponibile, fermati: non scegliere S0. Può essere necessario un account Azure con sottoscrizione; il credito iniziale non equivale al piano F0.
2. In **Keys and Endpoint** copia una chiave direttamente nei segreti del servizio che ospiterà questo backend. Non inserirla in chat, nei sorgenti, in variabili `VITE_*` o nelle variabili pubbliche di GitHub Actions.
3. Configura questi valori sul backend:

   | Variabile             | Valore                                                    |
   | --------------------- | --------------------------------------------------------- |
   | `AZURE_SPEECH_TIER`   | `F0`                                                      |
   | `AZURE_SPEECH_KEY`    | Segreto della risorsa Speech                              |
   | `AZURE_SPEECH_REGION` | Regione effettiva della risorsa, per esempio `westeurope` |
   | `ALLOWED_ORIGINS`     | `https://rickymusu-bit.github.io`                         |
   | `PORT`                | Porta fornita dall'hosting; predefinita `8787`            |

   `AZURE_SPEECH_TIER` è una protezione contro avvii accidentali, non verifica il piano remoto: la risorsa creata nel portale deve essere realmente F0.

4. Pubblica il backend con HTTPS su un servizio che supporta Node.js 24 o Docker. GitHub Pages ospita solo il frontend e non può eseguire questo server. L'hosting è separato dalla quota gratuita Speech: verificane il piano prima di attivarlo. Dal repository:

   ```sh
   docker build -f server/Dockerfile -t dettati-tts .
   docker run --rm --env-file server/.env -p 8787:8787 dettati-tts
   ```

   In alternativa usa `npm ci --omit=dev` e `node server/index.mjs`, impostando le variabili nell'hosting. Il percorso di controllo è `GET /health`; conferma solo la configurazione del processo, senza consumare sintesi e senza certificare la validità della chiave.

5. In GitHub → **Settings → Secrets and variables → Actions → Variables** aggiungi **`TTS_BACKEND_URL`** con l'indirizzo completo `https://<backend>/synthesize`. Questo URL è pubblico e non contiene la chiave. Esegui il workflow Pages su `main` dopo il merge. La build legge la variabile come `VITE_TTS_URL`.

Con gli audio statici pubblicati l’app legge i contenuti predefiniti anche senza URL del backend. Per materiale nuovo serve il backend; un messaggio segnala quando non è configurato. Senza audio statici e senza backend rimane la lettura del dispositivo, con i suoi limiti durante il blocco schermo. Non viene cambiato motore durante una sessione.

## Prova locale

Copia `server/.env.example` in `server/.env` e compila i valori sul tuo computer. Questi file di segreti sono esclusi da Git. Poi, in due terminali:

```sh
npm run tts:serve
```

```sh
VITE_TTS_URL=http://localhost:8787/synthesize npm run dev
```

Apri `http://localhost:5173/dettati/`, ascolta l'anteprima e prepara un dettato breve. L'avvio del file pronto richiede un secondo tocco. Verifica voce, ripetizioni, pause e blocco/sblocco schermo su Android e iOS reali. Le prove automatiche simulano Azure: non certificano la pronuncia né la continuità su un telefono reale.

## Quota, trattamento dei dati e limiti

- Il piano [Speech F0](https://azure.microsoft.com/en-us/pricing/details/speech/) include 500.000 caratteri di sintesi Neural al mese, condivisi dagli utenti del sito. I [limiti F0](https://learn.microsoft.com/en-us/azure/ai-services/speech-service/speech-services-quotas-and-limits) prevedono 20 richieste ogni 60 secondi. Controlla i consumi nel portale; esaurita la quota, il servizio può rifiutare la preparazione. Non c'è un passaggio automatico a S0 in questo codice.
- Il browser scarica le registrazioni pubbliche con cache HTTP. In una lista modificata invia ad Azure solo gli elementi nuovi: anche una parola nota scritta nella lista personale riusa il file. I testi di esempio sono suddivisi negli stessi segmenti del lettore; modificare una frase richiede solo il nuovo segmento.
- Una richiesta live contiene fino a 100 segmenti e 6.000 caratteri. Anche il materiale nuovo viene sintetizzato a velocità normale e riutilizzato in memoria per voce; cambiare velocità non consuma altri caratteri. La cache PCM è limitata a 8 MB e non è persistente: ricaricare la pagina o ripreparare materiale personalizzato espulso dalla cache può richiedere una nuova sintesi. I contenuti personali non vengono inclusi nel manifest pubblico.
- Il browser compone ripetizioni e silenzi nel WAV; usa `playbackRate` e `preservesPitch` del lettore nativo. I silenzi sono compensati rispetto alla velocità per conservare i secondi impostati. La lettura continua in un unico file senza timer JavaScript, anche per velocità diverse. La resa della voce e il blocco schermo vanno verificati sui telefoni reali.
- Il backend ammette solo le otto voci definite in `shared/azure-voices.json`, serializza le chiamate e limita complessivamente a 20 richieste/minuto per processo. È pensato per una sola istanza. CORS limita le origini browser, non autentica i client: un endpoint pubblico può consumare la quota gratuita. Più istanze richiederebbero un limitatore condiviso.
- Solo il materiale nuovo passa dal backend a Microsoft Azure. Questo codice non lo scrive su disco, database o log e restituisce `Cache-Control: no-store`. Controlla separatamente eventuali log/proxy del tuo hosting e le condizioni di trattamento dati di Azure. La chiave resta sul server.
- Limite frontend: 1.000 segmenti, 30.000 caratteri e 20 minuti di audio completo. Le richieste sovradimensionate o con voce/velocità non valide vengono rifiutate. Annullare interrompe l'attesa e chiude la sintesi; una richiesta già elaborata da Azure può comunque consumare quota.

Il Dockerfile usa soltanto le dipendenze di produzione. Le voci e l'SDK non vengono inclusi come motore Azure nel browser: il frontend contiene solo i nomi delle voci e il client HTTP.
