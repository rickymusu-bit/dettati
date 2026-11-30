# Tema editoriale — issue #17

Il tema conserva layout, Helvetica, loghi, opere d'arte, catalogo e navigazione.
`src/theme.css` definisce i livelli di carta e gli stati dei controlli; il CSS
esistente continua a gestire le griglie e le dimensioni dei contenuti.

## Carta e colori

Base écru `#FAF7EF`, crema `#FFFCF6`, ceralacca `#72263D` e inchiostro
`#392B30` invariati. Righe `#C1CBD0` e margine `#CB9199`, con opacità separate;
interlinea e posizione del margine sono token CSS indipendenti dalla grana.
Il margine resta fuori dall'area utile, anche sugli schermi stretti.

La grana locale, 256×256 pixel e circa 11 KB, è generata da
`scripts/paper-texture.py`, con seme fisso 17072263 e fibre che attraversano
i bordi della tessera. Nessuna immagine remota, filtro sulle opere o filtro
SVG ripetuto. Asset dedicato CC0: `public/licenses/paper-grain-CC0.txt`.
Per rigenerare occorre Python con Pillow; il file risultante è già incluso e
la build non richiede questi strumenti.

Il colore secondario è leggermente più scuro (`#66595E`) per conservare il
contrasto anche sulle righe. `python3 scripts/check-theme-contrast.py` verifica
la composizione della grana effettiva: il minimo è 4,586:1 anche sul pixel
più scuro sovrapposto alla riga. Rapporti dei token: oltre 5:1 per il testo
secondario sulla riga composita `#DFE2E0`, 4,14:1 per il bordo dei controlli
sulla crema e 9,95:1 per crema/borgogna. Testi principali e controlli hanno
contrasto superiore; disabilitati e decorazioni sono distinguibili come tali.

## Contorni

`InkBorder` è un SVG assoluto dentro l'elemento HTML esistente: non aggiunge
contenitori, padding, spostamenti o aree cliccabili. I bordi CSS conservano
lo spessore originario ma diventano trasparenti. Angoli vivi, nessuna rotazione
di card o contenuti, `pointer-events: none`, `aria-hidden` e nessun focus SVG.

Ogni lato è un tratto indipendente con quattro brevi curve controllate.
Il seme deriva da un identificativo esplicito con namespace e ID del contenuto,
non dall'indice o da `Math.random()`. La stessa card mantiene il suo disegno
al reload e al riordinamento. `useMemo` riutilizza la geometria; `ResizeObserver`
la aggiorna soltanto al cambio delle dimensioni. Su browser senza observer
si usa l'evento resize, con rimozione del listener all'uscita.

Deviazioni, pressione, spessore, distanza dal bordo e scostamento della ripassata
sono centralizzati in `src/lib/ink-border.ts`. Le deviazioni restano dell'ordine
di 1–2 CSS pixel, anche su pannelli grandi; `non-scaling-stroke` conserva lo
spessore. Lo stato selezionato rivela un secondo tratto sovrapposto, accompagnato
dal checkbox nativo e dal fondo tenue. Il focus usa un contorno esterno spesso,
distinto dalla selezione. In modalità forced-colors tornano bordi di sistema.

Il lettore ha un contorno più discreto. Le righe delle soluzioni dipendono
dall'interlinea effettiva di ciascun elemento, compresi gli a capo automatici.

## Verifica ripetibile

Avviare il sito con `npm run dev -- --port 3000 --strictPort`.
Gli strumenti di verifica visuale sono facoltativi, separati dalle dipendenze
del sito e non distribuiti:

```sh
npm install --prefix /tmp/dettati-theme-verification --no-package-lock --no-audit --no-fund playwright-core@1.56.1 @axe-core/playwright@4.10.2
node scripts/preview-theme.mjs
```

Il runner usa Chromium di sistema e soltanto il sito locale, in un profilo
isolato. `DETTATI_VISUAL_TOOLS` e `DETTATI_CHROMIUM_PATH` permettono di indicare
percorsi locali alternativi. Non usa account o chiavi e blocca richieste esterne.

Controlla home, modalità, griglia, wizard, impostazioni, avvio, lettore,
soluzioni e biblioteca; anche dialogo CEFR, avviso del volume, pagina Crediti e titolo lungo di prova. Verifica
identità dei bordi al reload e al riordinamento, diversità tra card, selezione,
focus, assenza di overflow e axe WCAG A/AA. Viewport desktop 1280 px, mobile
390 px con touch, stretto 320 px e reflow equivalente al 200%: 640 CSS pixel
a DPR 2, per un'immagine larga 1280 pixel. Non è una prova su telefoni fisici.

Le [anteprime](anteprime-tema.md) sono screenshot del sito, non mockup. Il report
strutturato è in `previews/notebook-theme/verification.json`. I test unitari
coprono determinismo, geometria, dimensioni reali, selezione e cleanup.

## Rifinitura del logo e delle card

Il logo lungo è stato modificato con lo strumento di modifica immagini a partire
dall'asset precedente: asole delle t più strette e punto pieno sulla i separato
dal tratto orizzontale. Nell'ultima revisione il punto finale è stato eliminato;
la i è più bassa e la sua altezza complessiva, puntino incluso, coincide con
quella delle e e a. È stata scelta la penultima variante, con il tratto destro
dell'ultima t che passa sopra il puntino della i. L'asset approvato viene
ripristinato integralmente, senza rigenerarlo. Il logo breve non cambia.
Il margine rosso è continuo e spesso 2 CSS px; le card hanno una seconda passata
visibile anche a riposo. Una sottolineatura SVG borgogna compare sotto il titolo
al passaggio del mouse, al focus e alla pressione; sulle opzioni selezionate resta
visibile. Il focus esterno e i checkbox mantengono distinta la selezione.
