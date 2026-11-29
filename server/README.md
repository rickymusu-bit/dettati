# Azure Speech F0

Backend Node.js 24 per ottenere voci naturali senza esporre la chiave nel sito GitHub Pages. Non crea risorse Azure e non attiva piani a pagamento.

## Configurazione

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

Senza URL configurato l'app usa le voci del dispositivo: la continuità a schermo bloccato dipende dal browser. Con Azure configurato un errore del servizio viene mostrato all'utente; non viene cambiato motore durante il dettato.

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
- Il browser invia una volta ogni segmento distinto per voce e velocità. Una richiesta contiene fino a 100 segmenti e 6.000 caratteri. SSML con bookmark restituisce i confini dei segmenti; il browser compone ripetizioni e silenzi senza ulteriori chiamate Azure. La cache PCM in memoria è limitata a 8 MB. Cambiare voce/velocità, ricaricare la pagina o ripreparare materiale espulso dalla cache può consumare di nuovo caratteri.
- Il backend ammette solo le otto voci definite in `shared/azure-voices.json`, serializza le chiamate e limita complessivamente a 20 richieste/minuto per processo. È pensato per una sola istanza. CORS limita le origini browser, non autentica i client: un endpoint pubblico può consumare la quota gratuita. Più istanze richiederebbero un limitatore condiviso.
- Il testo passa dal backend a Microsoft Azure. Questo codice non lo scrive su disco, database o log e restituisce `Cache-Control: no-store`. Controlla separatamente eventuali log/proxy del tuo hosting e le condizioni di trattamento dati di Azure. La chiave resta sul server.
- Limite frontend: 1.000 segmenti, 30.000 caratteri e 20 minuti di audio completo. Le richieste sovradimensionate o con voce/velocità non valide vengono rifiutate. Annullare interrompe l'attesa e chiude la sintesi; una richiesta già elaborata da Azure può comunque consumare quota.

Il Dockerfile usa soltanto le dipendenze di produzione. Le voci e l'SDK non vengono inclusi come motore Azure nel browser: il frontend contiene solo i nomi delle voci e il client HTTP.
