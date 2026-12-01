# Aggiornamenti dopo la pubblicazione

La build emette `version.json` e include lo stesso identificativo nel codice.
In GitHub Actions l'identificativo comprende commit, run e tentativo; una build
locale usa un UUID. Il manifest e la pagina vengono pubblicati insieme.

L'avvio controlla il manifest con `no-store`, query univoca e timeout di 1,5 s.
Il controllo è incorporato nell'HTML prima dell'importazione del bundle: funziona
anche quando l'HTML vecchio è in cache ma Pages ha già rimosso il suo JavaScript
con hash. Un errore di caricamento del modulo mostra un pulsante di ricaricamento.
Anche il manifest audio usa la versione della build nell'URL, evitando che un'app
nuova legga un indice precedente. Le registrazioni mantengono gli URL con hash:
gli audio invariati restano riutilizzabili senza scaricarli a ogni pubblicazione.
Una versione diversa provoca una navigazione con `v` e `_refresh`, preservando
gli altri parametri e il frammento. Se l'URL richiede già quella versione,
non avviene un altro aggiornamento automatico: si evitano cicli in caso di
propagazione non uniforme tra nodi della CDN. Il pulsante può ritentare con
un'altra query. Un errore non impedisce l'uso del sito.

Le schede visibili controllano ogni minuto e al ritorno alla pagina; gli eventi
ravvicinati sono accorpati. L'avviso resta discreto e non ricarica una sessione
già avviata. Preparazione, prova audio e sessione impediscono l'azione finché
non si torna alla configurazione. Non vengono cancellate le preferenze.

I tempi del workflow e della propagazione GitHub Pages restano necessari.
La prima installazione del meccanismo non può aggiornare una pagina che esegue
ancora il vecchio codice: deve prima scaricare questa versione almeno una volta.
Una pagina rimasta aperta rileva i rilasci successivi entro il controllo seguente,
quando il nuovo manifest è raggiungibile. Nessun service worker viene aggiunto.
