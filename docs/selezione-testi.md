# Criteri per la ricerca automatica dei testi

Preferenze dell'utente del 30 novembre 2026, da applicare a ogni ricerca e
ampliamento del catalogo, anche automatico.

Accettare soltanto **prosa continua**, con lingua e ortografia contemporanee.
Escludere poesia, teatro, qualunque testo in versi e testi costruiti come
dialoghi. Una favola può essere in versi: il genere bibliografico non basta.
Eliminare gli a capo non rende ammissibile un testo poetico.

Il discorso diretto è ammesso solo se breve, occasionale e facile da scandire:
frasi lineari e punteggiatura chiara, senza scambi prolungati di battute o incisi
che interrompono ripetutamente la citazione. Se il caso è dubbio, scegliere
un altro brano.

Evitare nomi propri insoliti, inventati o difficili da pronunciare. Non sono
vietati tutti i nomi propri: quelli comuni possono comparire se non diventano
l'ostacolo principale del dettato. Evitare anche elenchi di denominazioni
latine o traslitterazioni estranee al lessico da esercitare.

Non modernizzare, semplificare, inventare o tradurre il testo. Cercare una fonte
autentica riutilizzabile oppure un altro estratto continuo della stessa fonte,
conservando le parole e la punteggiatura originali. Verificare sempre fonte,
revisione, attribuzione e licenza.

## Procedura di selezione

1. Leggere il candidato sulla fonte originale e controllare forma, lingua,
   ortografia, nomi propri e presenza di discorso diretto.
2. Registrare `selectionReview` con `continuousProse: true`,
   `contemporaryLanguage: true`, `unusualProperNames: false`,
   `directSpeech: "none"` oppure `"brief-simple"`, e una motivazione concreta
   in `notes`. `brief-simple` certifica entrambe le condizioni: brevità e
   semplicità della punteggiatura.
3. Compilare fonte, edizione, licenza, CEFR e segmentazioni. Controllare la durata
   totale con il ritmo fisso del sito. Non pubblicare candidati non verificati
   e non abbassare i criteri per raggiungere un numero di testi.
4. Eseguire `npm run content:check`, test e piano audio prima di generare
   registrazioni mancanti. Riutilizzare quelle compatibili.

La policy strutturata è in `src/content/editorial-policy.json`. I controlli
automatici verificano che la revisione sia presente e conforme; la valutazione
linguistica richiede la lettura del testo e non può essere dedotta dal solo anno.

## Revisione del catalogo precedente

Esclusi Stevenson, La Fontaine e Goethe perché in versi; Austen per dialogo,
lingua e punteggiatura non adatti; Perrault e i Musicanti di Brema per grafie o
forme storiche; Verne, Potter e Kafka per nomi propri insoliti e/o lingua non
adatta; l'estratto di Alice per discorso diretto interrotto da incisi. Anche
il breve estratto tradizionale del Porridge è stato tolto privilegiando, in
questa selezione, fonti contemporanee già verificate.

Restano tre estratti divulgativi contemporanei verificati, uno per lingua.
Nel testo tedesco sugli scoiattoli si usano soltanto la seconda e la terza
frase, escludendo i nomi della classificazione latina. La lettura integrale
è ricavata dalla registrazione esistente usando i timepoint delle frasi:
nessuna riscrittura, variazione di velocità o nuova sintesi.
