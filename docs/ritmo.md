# Ritmo del dettato — issue #20

## Comportamento

Il ritmo è indipendente da CEFR e difficoltà linguistica. Principiante usa
pronuncia lenta, 5 s per parola e gruppi brevi; Intermedio pronuncia moderata,
3 s e gruppi medi; Avanzato pronuncia naturale, 2 s e gruppi lunghi.
Le impostazioni avanzate sono chiuse inizialmente. Pronuncia, pausa (1–8 s,
passi di 0,5) e gruppi dei soli testi sono indipendenti; una modifica mostra
«Personalizzato», il ripristino e la scelta di un preset ne ristabiliscono i
valori. Le preferenze precedenti migrano a Principiante senza perdere lingua
e voce. Restano escluse le lingue/voci rimosse dal catalogo.

Le nuove impostazioni sono salvate nel campo `rhythm` delle preferenze esistenti;
assenza, dati corrotti e valori fuori intervallo hanno fallback sicuri. Le vecchie
impostazioni di playback restano compatibili finché il ritmo non viene pubblicato.

## Audio e confini dei gruppi

Il catalogo resta statico. Google genera le varianti usando `audioConfig.speakingRate`,
non un rallentamento nel browser. I coefficienti iniziali 0,75/0,90/1 sono per voce
e devono essere valutati all'ascolto. API di riferimento:
[AudioConfig](https://docs.cloud.google.com/text-to-speech/docs/reference/rest/v1/AudioConfig)
e [voci supportate](https://docs.cloud.google.com/text-to-speech/docs/list-voices-and-types).
La verifica documentale non certifica la naturalezza della singola voce: servono
i campioni prodotti dalle API effettive. Il sito non espone questi coefficienti.

Le chiavi naturali `[voce, testo]` rimangono invariate. Le varianti aggiungono
pronuncia e coefficiente: `[voce, testo, pronuncia, coefficiente]`. Cambiare la
calibrazione rende automaticamente diverse le chiavi, evitando riuso di clip
incompatibili. Manifest v1 e audio naturali rimangono leggibili dalle vecchie
versioni del sito. Anche la cache PCM e la prova audio distinguono le varianti.
Il generatore separa i batch per voce e coefficiente; riprende una generazione
interrotta senza ripetere registrazioni valide.

`src/content/rhythm-groups.json` contiene tre segmentazioni esplicite per i tre
estratti attuali, allineate alle unità e ai timepoint originali. La ricomposizione
restituisce il testo originale. Si privilegiano gruppi sintattici coerenti:
preposizioni, negazioni, ausiliari e incisi possono richiedere più parole degli
intervalli indicativi, in particolare nel testo tedesco. Nessuna parola viene
riscritta e nessuna segmentazione viene inventata durante la visita.

Prima lettura e rilettura dei testi riusano il clip continuo naturale con i suoi
timepoint; le liste usano gli audio naturali delle singole voci. Solo la fase di
dettato usa la variante scelta. Anche gli annunci di punteggiatura usano il ritmo
selezionato nella voce alternata già prevista dal sito. La pausa di scrittura
segue l'annuncio completo e vale numero di parole effettive × secondi scelti;
segni isolati non contano come parole. Quattro parole a Intermedio producono 12 s.

Il WAV contiene clip e silenzi; il lettore resta a 1× senza timer per avanzare.
Le tre fasi, i segnali e tutte le pause concorrono al limite di 20 minuti;
l'eccesso produce un errore esplicito, mai un taglio silenzioso. Resta il limite
di 1.000 gruppi e il controllo dimensioni della distribuzione Pages.

## Campioni, costi e passaggio alla pubblicazione

**Stato: revisione percettiva pendente; preset non abilitati in produzione.**
Le verifiche automatiche non equivalgono a una valutazione d'ascolto.

Il [workflow dei campioni](https://github.com/rickymusu-bit/dettati/actions/runs/46446160292)
ha completato la generazione delle 90 registrazioni il 30 novembre 2026.
[Scaricare il campione](https://github.com/rickymusu-bit/dettati/actions/runs/46446160292/artifacts/15392215541)
ed estrarre lo ZIP per aprire `review.html`. Il [report tecnico](ritmo-campioni.json)
registra le risposte effettive delle API: su tutte le sei voci le varianti lente
durano in mediana circa 1,32–1,34 volte il naturale e le moderate 1,10–1,12.
Questo conferma l'applicazione del controllo di ritmo; non certifica timbro o
naturalezza. Nessuna revisione percettiva è stata registrata automaticamente.

1. `npm run audio:samples:plan` stima il piccolo campione per tutte le sei voci.
   Il piano iniziale comprende 90 registrazioni, circa 3.558 caratteri fatturabili,
   0,0569 USD prima delle quote gratuite e circa 0,97 MiB MP3. Stima a 16 USD per
   milione di caratteri [Neural2](https://cloud.google.com/text-to-speech/pricing?hl=it),
   da verificare nella fatturazione effettiva; include SSML, esclusi i mark.
2. Avviare il workflow **Generate predefined audio** sul branch di questa PR,
   operazione `samples`. Usa il segreto esistente `GOOGLE_TTS_API_KEY`, genera
   solo il campione e carica l'artefatto `rhythm-comparison-samples` (30 giorni).
   In locale: `npm run audio:samples` con la chiave nell'ambiente. Nessun segreto
   entra negli artefatti o nella build. Il campione è limitato a 15.000 caratteri.
3. Aprire `review.html` nell'artefatto estratto e confrontare le tre versioni
   delle stesse parole/gruppi per ciascuna voce. Registrare timbro, prosodia,
   intelligibilità, accenti, naturalezza, eventuali distorsioni e adattamenti.
   `report.json` contiene hash, durate, coefficienti e impronta del campione.
4. Calibrare nuovamente le voci problematiche e rigenerare il piccolo campione.
   Per ciascuna voce approvata compilare `review` in `shared/rhythm-voices.json`
   con `reviewer`, `date` ISO, percorso `report` del verbale e coefficienti
   `slow`, `moderate`, `natural` effettivamente ascoltati. Salvare il verbale
   e i riferimenti agli artefatti nel repository. Non compilare approvazioni
   automatiche o presunte. Ogni successivo cambio di coefficienti le invalida.
5. `npm run audio:rhythm:plan` stima **tutto** il catalogo aggiuntivo. Rivedere
   caratteri, costi, spazio e budget prima del batch. `audio:rhythm:generate`
   rifiuta la generazione completa se manca una revisione coerente per una voce.
   Restano i limiti esistenti di 900.000 caratteri e 150 MiB stimati per batch.
   Il primo dry-run sul catalogo corrente richiede 5.688 nuovi clip su 8.430
   totali, nessuna nuova lettura integrale, 164.982 caratteri fatturabili e
   circa 27 MiB; costo stimato 2,64 USD prima della quota gratuita. Tutti i
   2.742 clip naturali esistenti vengono riutilizzati. Ricalcolare dopo ogni
   calibrazione o modifica del catalogo.
6. Dopo la revisione e la verifica del preventivo, usare l'operazione
   `rhythm-catalog`, che genera i soli clip mancanti e apre la PR degli audio.
   Quando tutte le voci sono approvate la generazione ordinaria conserva anche
   le varianti. `audio:check` e la build esigono allora copertura completa;
   non si può pubblicare un preset con audio mancanti.

Il sito pubblico abilita i controlli soltanto dopo l'approvazione di tutte le
voci e una build con catalogo completo. Per rivedere la sola UI locale:
`VITE_RHYTHM_PREVIEW=1 npm run dev`. Il flag è ignorato nelle build di produzione;
la preview non rende validi o disponibili gli audio mancanti.

## Verifiche

### Benchmark progressivo 50–100%

Il secondo confronto usa una frase fissa per lingua, con lo stesso significato:

- Inglese: «In the morning, I open the window and listen to the birds.»
- Francese: «Le matin, j’ouvre la fenêtre et j’écoute le chant des oiseaux.»
- Tedesco: «Am Morgen öffne ich das Fenster und höre den Vögeln zu.»

`npm run audio:benchmark:plan` e `npm run audio:benchmark` preparano 36 sintesi:
50%, 60%, 70%, 80%, 90%, 100% per tutte le sei voci. Il materiale serve solo
al confronto e non entra nel catalogo dei dettati. I PCM originali sono
conservati; per ogni voce una traccia MP3 contiene le sei enunciazioni in ordine
crescente, separate da un secondo di silenzio. I cue sono nel report; il
lettore resta a 1×. Non è un confronto ottenuto cambiando playbackRate.

Il [workflow](https://github.com/rickymusu-bit/dettati/actions/runs/46472495072)
ha generato tutte le 36 registrazioni. Il [report](ritmo-benchmark.json)
contiene frasi, voci, coefficienti e posizioni delle singole enunciazioni.
L'artefatto è `rhythm-speed-benchmark`, con conservazione di 30 giorni.
Stima del piccolo test: 2.640 caratteri fatturabili e 0,0422 USD prima delle
quote gratuite. Le velocità 0,6/0,8/1 sono proposte da valutare: i preset
pubblici e le approvazioni non sono stati modificati sulla base del benchmark.

### Copertura

Test automatici: preset, avanzate, migrazione, selezione/prova audio, tutte le
voci/varianti, cache separate, batch distinti, continuità dei testi, pause
indipendenti, punteggiatura, durata massima e assenza di sintesi runtime.

I controlli Chromium e axe coprono desktop, touch emulato, 320 px e zoom 200%.
Le prove Android e iOS **fisiche** a schermo bloccato e la revisione percettiva
restano da documentare prima della pubblicazione dei preset. Non dichiarare
queste prove superate sulla base dell'emulazione o dei test sintetici.
