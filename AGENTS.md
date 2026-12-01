# Preferenze editoriali permanenti

Per qualsiasi ricerca, selezione automatica o ampliamento dei testi di Dettati,
leggere `docs/selezione-testi.md` e `src/content/editorial-policy.json`.

- Solo prosa continua: escludere poesia, teatro, versi e testi dialogati, anche
  quando etichettati come favole o racconti. Ricomporre i versi in un paragrafo
  non li rende prosa.
- È ammesso soltanto discorso diretto breve e occasionale, con punteggiatura
  semplice. Escludere dialoghi estesi, copioni e battute con incisi complessi.
- Usare lingua e ortografia contemporanee. Non modernizzare o riscrivere una
  fonte antica per farla rientrare nei criteri.
- Evitare nomi propri insoliti, inventati, rari o difficili da pronunciare.
  I nomi propri comuni sono ammessi se non distraggono dal dettato.
- Verificare il testo effettivo, non soltanto autore, data, titolo o genere.
  Registrare la revisione editoriale, fonte, attribuzione e licenza prima
  dell'inclusione. Non aggiungere automaticamente candidati non verificati.
- Conservare il testo autentico: scegliere un altro estratto continuo se una
  parte non è adatta; non inventare, tradurre o semplificare il brano.

Queste preferenze dell'utente, aggiornate il 30 novembre 2026, prevalgono sulle
vecchie scelte del campione. Non reintrodurre testi esclusi solo per raggiungere
un numero prefissato. Non creare o cambiare una ricerca periodica senza una
richiesta sul relativo calendario.

## Progettazione delle interfacce e dei contenuti

Applicare questi criteri alla progettazione, all'implementazione e alla
revisione delle interfacce, così come alla redazione di issue, specifiche
funzionali e documenti progettuali.

- Progettare dal punto di vista dell'utente finale. Privilegiare semplicità,
  immediatezza, leggibilità e facilità d'uso. Mostrare solo le informazioni
  pertinenti all'attività in corso, con un linguaggio naturale, sintetico e
  adatto al pubblico.
- Evitare avvisi non necessari, precisazioni ridondanti, introduzioni superflue
  e spiegazioni di elementi autoesplicativi. Non aggiungere testo o componenti
  grafici per riempire lo spazio.
- Conservare specifiche funzionali, tecniche, editoriali e progettuali, metadati
  interni, dettagli implementativi, procedure di elaborazione e note
  metodologiche nella documentazione, nei metadati o negli strumenti di
  amministrazione. Portare in interfaccia soltanto le informazioni che hanno
  un'utilità pratica per chi la usa.
- Applicare la divulgazione progressiva. Rendere disponibili su richiesta le
  informazioni secondarie utili. Evitare sezioni, finestre, tooltip e
  impostazioni avanzate per informazioni prive di utilità.
- Mantenere accessibili le informazioni necessarie per obblighi normativi,
  attribuzioni, sicurezza, accessibilità e decisioni consapevoli. Verificare
  anche l'uso da dispositivi mobili, riducendo ingombro e scorrimento superflui.
- Prima di concludere un'implementazione o una revisione, verificare ogni
  elemento visibile e rimuovere ciò che non aiuta a capire, orientarsi o
  raggiungere un obiettivo. Trattare le informazioni superflue come un difetto
  di progettazione.
- Nel tema a quaderno la rigatura governa l'impaginazione: il logo appoggia
  sulla prima riga, i bordi delle card e le basi dei testi esterni alle card
  seguono la stessa griglia, anche dopo a capo, ridimensionamento e ingrandimento
  dei caratteri. Conservare i due margini laterali simmetrici, gli spazi liberi
  superiore e inferiore del riferimento e la texture di carta invecchiata.
  I margini verticali usano il rosso della palette. Non allineare soltanto la
  home: applicare questa regola alle schermate e ai contenuti futuri.

## Classificazione e gestione del catalogo multilingue

- Classificare ogni contenuto editoriale pubblicabile come trasversale
  (`shared`) o specifico della lingua (`language_specific`). La
  classificazione è indipendente da difficoltà, livello scolastico, CEFR e
  modalità del dettato.
- I contenuti trasversali trattano argomenti universali (per esempio meteo,
  arredamento, animali e professioni). Definire una sola struttura tematica
  comune, con identificatori stabili, categorie, sottocategorie, concetti e
  illustrazioni condivisi. Rendere ogni argomento disponibile in tutte le
  lingue supportate, adattando il lessico e le etichette alla lingua di
  destinazione. Non imporre traduzioni letterali, cardinalità identiche o
  corrispondenze lessicali inesistenti.
- Ogni nuova lingua deve ereditare l'intero catalogo trasversale. Ogni nuovo
  argomento trasversale deve essere predisposto per tutte le lingue attive.
  Segnalare le versioni mancanti o incomplete e completarle mediante il
  normale processo editoriale; non pubblicare contenuti non verificati.
- I contenuti specifici appartengono a una sola lingua e sono curati
  autonomamente: liste culturali (per esempio cucina francese), liste
  linguistiche (per esempio verbi irregolari, omofoni e difficoltà
  ortografiche) e testi autentici di autori o fonti della lingua di
  riferimento, inclusi eventuali articoli di giornale. Non replicarli o
  tradurli automaticamente per le altre lingue. Per i testi rispettare
  integralmente le preferenze editoriali permanenti e verificare fonte,
  attribuzione e licenza.
- Rappresentare esplicitamente questa distinzione nel modello dei dati e
  nella dashboard amministrativa: catalogo trasversale centralizzato con
  matrice di copertura per lingua e strumenti per completare le versioni
  mancanti; cataloghi specifici separati per lingua. Conservare una sola
  definizione della struttura condivisa, evitando duplicazioni da
  sincronizzare manualmente.
- Non esporre questa classificazione interna nell'interfaccia pubblica:
  mantenere la navigazione per liste, testi, argomenti e filtri utili
  all'utente. Non confondere l'obbligo di copertura del catalogo con
  l'obbligo di pubblicare materiale incompleto.
