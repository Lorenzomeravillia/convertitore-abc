# Convertitore ABC

Una pagina che trasforma gli spartiti in **notazione ABC**, direttamente nel browser:

- **MuseScore**: file `.mscz` e `.mscx` (versioni 3 e 4; le 2 dovrebbero andare, non provate)
- **Harmony Assistant / Melody Assistant**: file `.myr`, sia delle versioni più vecchie sia delle più recenti (formato ricostruito da file di prova)

Il file non viene inviato a nessuno: la conversione avviene sul dispositivo.

**Provala:** https://convertitore-abc.vercel.app/ (la stessa pagina è anche su https://lorenzomeravillia.github.io/convertitore-abc/)

Su iPhone, da Safari: **Condividi → Aggiungi alla schermata Home** per averla come un'app, con la sua icona.

<p>
<img src="docs/telefono.png" alt="La pagina sul telefono, con l'esempio Fra Martino" width="260">
<img src="docs/computer.png" alt="La pagina sul computer, stile Neutro scuro: testo ABC e spartito affiancati" width="560">
</p>

## Come si usa

1. Apri la pagina all'indirizzo qui sopra. Senza internet: scarica il file unico `Convertitore_ABC.html`, che contiene
   tutto, e aprilo nel browser.
2. Tocca **Scegli un file** (sul computer puoi anche trascinarlo sulla pagina).
3. Guarda lo **Spartito**, ascoltalo con **Ascolta**, poi **Copia** o **Scarica** il testo ABC.

Nella scheda **Testo ABC** puoi modificare il testo: lo spartito si aggiorna da solo e, se qualcosa non va,
sotto compare l'elenco dei punti da sistemare (toccandone uno il cursore va lì). Sul computer, un clic su una nota
seleziona il suo pezzo di testo.

**Opzioni**: battute per riga; per i file `.myr` anche la tonalità (il formato non la scrive, viene dedotta dalle note).
Se un nuovo file o un'opzione sostituisce un testo, per 5 secondi c'è **Annulla**.

Due stili: **Strumento** e **Neutro**; entrambi seguono chiaro/scuro del dispositivo.

**Scarica** salva un file `.abc`. Solo se la pagina è aperta dentro claude.ai il file si chiama `Nome.abc.txt` (lì
`.abc` non è tra i tipi ammessi): è lo stesso testo, basta togliere `.txt` dal nome.

## File

| File | Cosa contiene |
|---|---|
| `index.html` | la pagina (aspetto e comandi) |
| `convert.js` | il convertitore (funziona anche in Node: `require('./convert.js').convert(nome, bytes, opzioni)`) |
| `favicon.ico`, `icon.svg`, `apple-touch-icon.png` | l'icona (la stessa nota del logo): schede del browser e schermata Home di iPhone |
| `lib/` | abcjs (spartito e lettura per l'ascolto), fflate (apre i `.mscz`), caratteri Geist, licenze |
| `Convertitore_ABC.html` | tutto in un file solo, da aprire anche senza internet |
| `strumenti/file-unico.js` | rigenera `Convertitore_ABC.html` da `index.html`: `npm run file-unico` |
| `test/` | prova automatica con uno spartito di prova |
| `LICENSE` | licenza MIT |

## Prova automatica

```
npm install
npm test
```

Converte `test/prova_funzioni.mscx` (terzine, quintina, abbellimento, legature, due voci, ritornello con 1ª e 2ª
volta, cambi di tonalità, tempo e chiave, testo su due strofe) e controlla che il risultato sia quello atteso e che
abcjs lo legga senza avvisi. Dopo una modifica voluta al convertitore: `node test/esegui.js --aggiorna`.

## Usare il convertitore nel proprio codice

`convert.js` non dipende dalla pagina. Nel browser (dopo `lib/fflate.js`) è `window.AbcConv`; in Node:

```js
var fs = require('fs');
var AbcConv = require('./convert.js');   // in Node servono fflate e @xmldom/xmldom (npm install)
var r = AbcConv.convert('brano.mscz', new Uint8Array(fs.readFileSync('brano.mscz')), { barsPerLine: 4 });
console.log(r.abc);        // il testo ABC
console.log(r.warnings);   // avvisi (per esempio note che passano da un rigo all'altro)
console.log(r.summary);    // titolo, battute, tempo, righi
```

Opzioni: `barsPerLine` (battute per riga); solo per `.myr`, `keyFifths` (alterazioni in chiave, da -7 a 7) e
`keyMode` (`'major'` o `'minor'`) per scegliere la tonalità invece di farla dedurre.

## Limiti noti

- L'ascolto usa un piccolo sintetizzatore interno (nessun suono da scaricare): serve per controllare le note, non per
  un ascolto realistico. Su iPhone non si sente nulla se il telefono è in silenzioso.
- Le note che passano da un rigo all'altro (pianoforte) restano nel rigo di origine.
- Strumenti traspositori: le note sono scritte in suono reale.
- Intavolature: saltate (le note sono già nel rigo normale).
- `.myr`: tonalità e chiavi sono dedotte (il tenore va in chiave di violino con l'8 sotto); il tempo in chiave (3/4,
  4/4...) si ricava dal numero di battute; le alterazioni di cortesia e gli accordi sopra il rigo non vengono riportati.

## Licenza

Il codice di questo progetto è libero, con licenza [MIT](LICENSE): puoi usarlo, modificarlo e ridistribuirlo,
anche dentro altri progetti, purché resti la nota di copyright. Le librerie in `lib/` hanno le loro licenze, tutte
libere: abcjs (MIT), fflate (MIT), caratteri Geist (SIL Open Font License 1.1).
