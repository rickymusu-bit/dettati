# Catalogo illustrato: campione e manutenzione

Il catalogo revisionato include tre brani divulgativi contemporanei (uno per lingua), le 25 raccolte tematiche comuni e una raccolta ortografica per lingua. L'obiettivo di circa 200 brani rimane una successiva espansione editoriale, subordinata alla verifica del campione sui dispositivi reali.

## Fonti, trascrizioni e diritti

`src/content/library.json` è la fonte unica: ID stabile, locale, opera, edizione, riferimento, autore, testo, classificazioni, URL di revisione/cronologia, attribuzione, licenza, motivazione dei diritti, hash della pagina consultata e data della verifica. Gli estratti sono stati confrontati con le pagine HTML delle fonti: uguaglianza dei caratteri escluso whitespace, marcatori di pagina/verso e caratteri editoriali invisibili. Nessun brano è stato inventato, tradotto o riscritto. Le maiuscole e la grafia storica sono intenzionali, comprese `THE`, `ONCE`, `giengen`, `seyn`. Le note della scheda lo indicano; i versi sono ricomposti con spazi per la dettatura.

Sono esclusi poesia, teatro, versi, dialoghi estesi, lingua non contemporanea e nomi propri insoliti. Si ammette soltanto discorso diretto breve e con punteggiatura semplice. I criteri permanenti e la procedura per le ricerche automatiche sono in [selezione-testi.md](selezione-testi.md), `AGENTS.md` e `src/content/editorial-policy.json`. Ogni candidato richiede una revisione registrata, verificata prima della build e della sintesi.

I tre testi correnti sono estratti divulgativi di Wikipedia nella lingua originale, con revisione e cronologia collegate e licenza CC BY-SA 4.0; non traduzioni seriali dello stesso brano. La selezione tedesca omette la prima frase, con le denominazioni latine della classificazione animale. Il testo e l’audio sono estratti continui della fonte e della registrazione già disponibile, senza riscritture o cambi di velocità. Attribuzioni e fonti restano nella pagina Crediti. Le classificazioni CEFR sono stime sul singolo estratto.

`src/content/art.json` registra immagini autentiche, fonti, artisti, date, collezioni, licenze e hash. Le immagini iniziali sono riproduzioni bidimensionali in pubblico dominio; è possibile aggiungere statue, monumenti, architettura e illustrazioni verificando i diritti dell’opera **e** della fotografia. PD-Art non estende automaticamente il pubblico dominio a fotografie di opere tridimensionali. Tutti i crediti sono nella pagina dedicata del sito.

`src/content/thumbnails.json` associa ogni card a un’opera e a un rettangolo normalizzato 16:10. I ritagli modificati vengono esportati dall’editor come WebP 960×600; quelli iniziali sono centrati. L’editor locale e l’importazione validata sono descritti nel README e restano esclusi dalla build pubblica. Le immagini intere sono conservate per i crediti. Il logo lungo è stato aggiornato con il prompt approvato, mantenendo il logo breve.

Riferimenti per la manutenzione: [politica Wikisource](https://en.wikisource.org/wiki/Wikisource:Copyright_policy), [riuso PD-Art](https://commons.wikimedia.org/wiki/Commons:Reuse_of_PD-Art_photographs), [direttiva UE durata](https://eur-lex.europa.eu/eli/dir/2006/116/oj), [legge spagnola, disposizione transitoria quarta](https://www.boe.es/buscar/act.php?id=BOE-A-1996-8930).

## Segmentazioni e riproduzione

Ogni brano salva unità sintattiche/prosodiche e quattro varianti esplicite. I test richiedono la ricomposizione esatta del testo, normalizzando solo whitespace. Non si segmenta automaticamente a runtime. I gruppi sono indipendenti dal livello linguistico del brano. Le fasce di lunghezza sono orientative: è ammessa una deroga per tenere unita una costruzione.

La riproduzione è sempre a velocità originale 1×. Si usa la variante editoriale `beginner`, senza selezione della difficoltà o parametri avanzati. Le vecchie preferenze di velocità e tempi non hanno effetto.

Liste e testi hanno tre fasi obbligatorie: prima lettura, dettato, rilettura finale. Sei segnali sonori di 0,3 secondi delimitano le fasi; due pause di 2 secondi le separano. Durante il dettato ogni elemento è letto una volta; la pausa di scrittura è 8 secondi per elemento nelle liste e 8 secondi per parola nei testi. Le letture iniziale/finale delle liste hanno 0,3 secondi tra gli elementi. Il medesimo ordine casuale viene conservato in tutte le fasi delle liste.

La punteggiatura strutturale dei testi è pronunciata soltanto durante il dettato, dall’altra voce della stessa variante linguistica, con 0,25 secondi prima e dopo. I frammenti e gli annunci sono pre-generati; apostrofi interni, trattini delle parole, abbreviazioni e punti decimali restano naturali. La trascrizione originale non cambia. Una parola è un token separato da whitespace con almeno una lettera o cifra; i segni isolati non aumentano la pausa.

I timepoint delle letture integrali mappano i gruppi iniziati. Soluzioni nell’ordine del primo ascolto, senza includere segnali o annunci; i salti non simulano ascolto. Le frecce navigano tra fase integrale e gruppi di dettato. La barra della fase deriva dalla posizione dell’audio, si ferma in pausa e si riallinea al ritorno in primo piano; supporta movimento ridotto.

Un solo WAV finale viene riprodotto da HTMLAudioElement a 1×: nessun DSP, cambio di playback rate o timer per avanzare le fasi. Il limite di 20 minuti include tutte le letture, segnali e pause. Un testo troppo lungo è rifiutato esplicitamente e non troncato.

Le card dei testi mostrano autore, opera, genere e CEFR. `src/content/topic-cefr.json` contiene intervalli editoriali per lingua e sottotema, aggregati nei mix. Sono indicazioni sul lessico, non certificazioni o equivalenze di età. Il pulsante Scuola e CEFR collega i traguardi italiani ai descrittori ufficiali, con limiti e fonti.

## Aggiungere contenuti e audio

1. Applicare i criteri permanenti di selezione, registrare `selectionReview` e scegliere una fonte autentica; verificare opera, edizione, trascrizione, diritti territoriali e destinazione scolastica. Salvare revisione e attribuzione; confrontare il testo con la fonte. Non caricare testi liberi degli utenti.
2. Preparare e rivedere le quattro segmentazioni e una riproduzione artistica pertinente. Aggiornare gli ID e i metadati; non cambiare in silenzio grafia o punteggiatura. Il catalogo UI e quello amministrativo condividono gli stessi dati.
3. Eseguire `npm test` e `npm run audio:plan`. Il dry-run indica clip mancanti, voci, caratteri fatturabili, stima MP3 e costo prima dell'eventuale quota gratuita. I markup SSML contano, tranne i mark. [Prezzi Neural2](https://cloud.google.com/text-to-speech/pricing): 1 milione di caratteri mensili gratuiti, poi 16 USD/milione alla verifica del 30/11/2026. La console del progetto resta la fonte per il consumo mensile effettivo.
4. Avviare **manualmente** il workflow Generate predefined audio sul branch scelto, con il segreto GitHub esistente. Nessuna sintesi durante visite, PR o deploy. Il generatore riusa file validi e conserva il manifest dopo ogni batch; riprendere dopo un errore non richiede rigenerare gli audio validi. Le letture integrali sono richieste dedicate con mark, senza break. I clip nuovi vengono tagliati in PCM e convertiti con ffmpeg in MP3 mono 24 kHz, 48 kbit/s, quindi verificati. I WAV esistenti rimangono riutilizzabili.
5. Controllare `npm run audio:check`, `npm test` e `npm run build`; verificare associazioni, durata, pronuncia, intonazione, liaison, punteggiatura e raccordi. Confrontare il piano con il consumo effettivo in console. Dimensioni: nuovi asset del campione entro 150 MiB, build completa entro 750 MiB. Le configurazioni oltre 1.000 gruppi o 20 minuti, incluse letture e pause, devono essere rifiutate esplicitamente, mai troncate.
6. Prima di espandere a circa 200 brani: ascolto editoriale del campione e prova su Android/iOS reali, schermo bloccato, controlli multimediali, navigazione Indietro/Avanti e rete intermittente. Le prove automatiche verificano campioni PCM invariati, durata, segnali e ordine degli eventi, ma non sostituiscono l’ascolto e le prove sui sistemi operativi.

Il workflow conserva un artifact anche se una fase successiva fallisce. Se l'impostazione del repository impedisce a GitHub Actions di aprire PR, il branch degli audio resta disponibile: aprire la PR da quel branch, senza ripetere la generazione.
