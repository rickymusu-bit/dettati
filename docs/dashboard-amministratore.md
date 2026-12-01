# Dashboard amministratore

La dashboard è separata dalla build pubblica GitHub Pages. I sorgenti sono in
`admin/`; `npm run admin:build` produce `artifacts/admin-dist` e include un catalogo
con revisione e hash di base, immagini e campioni audio fissi già generati.

## Stato del collegamento

Questa versione è un editor di bozze nel browser con esportazione: **non legge
GitHub in tempo reale, non salva sul repository e non apre PR**. Il sito privato
è registrato con Sites (ID `appgprj_6b0de75c18588191830675a35f9b2b73`).

Il controllo `sites_list_plugin_eligibility`, obbligatorio per dichiarare il
connettore GitHub nella dashboard ospitata, non è disponibile nella sessione.
Il connettore della conversazione non concede credenziali al sito. Non è stato
inserito alcun token nella pagina e non è stata implementata una falsa funzione
«salva su GitHub». Prima di abilitare l'integrazione occorre eseguire quel
controllo, dichiarare gli ID restituiti e implementare chiamate server con
identità e consenso del visitatore. Vedere la guida Sites `app-integrations.md`.

## Uso della versione con esportazione

1. Modificare ritmo, letture, liste, testi o miniature. La bozza resta in
   IndexedDB nel browser usato; esportare una copia per conservarla altrove.
2. In **Modifiche**, correggere i campi obbligatori ed esportare la proposta.
3. Nel checkout: `npm run admin:import -- dettati-proposta.json --check`, poi
   `npm run admin:import -- dettati-proposta.json`.
4. Eseguire `npm run content:check`, `npm test` e `npm run audio:rhythm:plan`.
   Per cambiamenti al parlato generare gli asset nel workflow GitHub, verificare
   `audio:check` e `build`, quindi aprire e controllare la PR prima del merge.

L'importatore confronta gli hash di **tutti** i dati di base per impedire
sovrascritture silenziose. Valida l'intera proposta e tutte le immagini prima di
scrivere, prepara i byte in staging e ripristina i file se la sostituzione
fallisce. Non è un servizio HTTP e non accetta percorsi arbitrari.

## Modello e limiti

- Tutti i 26 temi e le 77 liste effettive sono ora in JSON, compresa l'ortografia.
  Le liste possono essere disponibili in una o più delle tre lingue; il QCER è
  richiesto per ogni lingua con parole. Identificativi esistenti stabili.
- `shared/dictation-settings.json` alimenta il motore: pause, raggruppamenti,
  ripetizioni, letture, punteggiatura, segnali e durata massima (fino a 20 minuti).
  `shared/rhythm-voices.json` definisce le velocità comuni alle tre fasi; i file audio sono associati
  anche alla velocità effettiva, evitando di riutilizzare registrazioni sbagliate.
- Cambiare la velocità richiede una conferma esplicita nella dashboard. Il registro
  è `shared/rhythm-admin-review.json`; la conferma non attesta prove didattiche.
- I testi nuovi partono senza revisione. Conservare l'estratto autentico; unità e
  gruppi devono ricostruirlo esattamente. Le dichiarazioni editoriali richiedono
  una verifica umana della fonte; i controlli non la sostituiscono.
- Il confronto audio usa 36 registrazioni esistenti (50–100%, sei voci). Non invoca
  sintesi online e non riproduce automaticamente nuovi valori intermedi.
- L'editor miniature usa il validatore esistente; i nuovi slot sono ammessi solo
  se corrispondono al catalogo proposto. I nuovi slot diventano visibili nel suo
  iframe dopo importazione e nuova build.

La dashboard non viene copiata in `dist` del sito pubblico. Per riprodurre la
build serve il pacchetto del benchmark nel percorso `artifacts/rhythm-benchmark`
(scaricabile dal workflow 46472495072) oppure il parametro `ADMIN_BENCHMARK_DIR`.

Dal 1 dicembre 2026 letture e dettatura condividono sempre la velocità. Il campo
readingOffset è rimosso; le proposte che lo reintroducono sono respinte. Una
bozza della versione precedente può essere conservata con «Scarica copia della
bozza», poi va aggiornata usando «Riparti dal catalogo incluso».
