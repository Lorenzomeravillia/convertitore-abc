# Convertitore ABC

Una pagina che trasforma gli spartiti in **notazione ABC**, direttamente nel browser:

- **MuseScore**: file `.mscz` e `.mscx` (versioni 3 e 4; le 2 dovrebbero andare, non provate)
- **Harmony Assistant / Melody Assistant**: file `.myr` (formato ricostruito da un file di prova)

Il file non viene inviato a nessuno: la conversione avviene sul dispositivo.

<p>
<img src="docs/telefono.png" alt="La pagina sul telefono, con l'esempio Fra Martino" width="260">
<img src="docs/computer.png" alt="La pagina sul computer, stile Neutro scuro: testo ABC e spartito affiancati" width="560">
</p>

## Come si usa

1. Apri `index.html` (oppure il file unico `Convertitore_ABC.html`, che contiene tutto).
2. Tocca **Scegli un file** (sul computer puoi anche trascinarlo sulla pagina).
3. Guarda lo **Spartito**, ascoltalo con **Ascolta**, poi **Copia** o **Scarica** il testo ABC.

Nella scheda **Testo ABC** puoi modificare il testo: lo spartito si aggiorna da solo e, se qualcosa non va,
sotto compare l'elenco dei punti da sistemare (toccandone uno il cursore va lì). Sul computer, un clic su una nota
seleziona il suo pezzo di testo.

**Opzioni**: battute per riga; per i file `.myr` anche la tonalità (il formato non la scrive, viene dedotta dalle note).
Se un nuovo file o un'opzione sostituisce un testo, per 5 secondi c'è **Annulla**.

Due stili: **Strumento** e **Neutro**; entrambi seguono chiaro/scuro del dispositivo.

Nella pagina online su claude.ai, **Scarica** salva il file come `Nome.abc.txt` (lì `.abc` non è tra i tipi
ammessi): è lo stesso testo, basta togliere `.txt` dal nome. Con il file unico o con `index.html` il file è già `.abc`.

## File

| File | Cosa contiene |
|---|---|
| `index.html` | la pagina (aspetto e comandi) |
| `convert.js` | il convertitore (funziona anche in Node: `require('./convert.js').convert(nome, bytes, opzioni)`) |
| `lib/` | abcjs (spartito e lettura per l'ascolto), fflate (apre i `.mscz`), caratteri Geist, licenze |
| `Convertitore_ABC.html` | tutto in un file solo, da aprire anche senza internet (si rigenera da `index.html`) |
| `test/` | prova automatica con uno spartito di prova |

## Prova automatica

```
npm install
npm test
```

Converte `test/prova_funzioni.mscx` (terzine, quintina, abbellimento, legature, due voci, ritornello con 1ª e 2ª
volta, cambi di tonalità, tempo e chiave, testo su due strofe) e controlla che il risultato sia quello atteso e che
abcjs lo legga senza avvisi. Dopo una modifica voluta al convertitore: `node test/esegui.js --aggiorna`.

## Limiti noti

- L'ascolto usa un piccolo sintetizzatore interno (nessun suono da scaricare): serve per controllare le note, non per
  un ascolto realistico. Su iPhone non si sente nulla se il telefono è in silenzioso.
- Le note che passano da un rigo all'altro (pianoforte) restano nel rigo di origine.
- Strumenti traspositori: le note sono scritte in suono reale.
- Intavolature: saltate (le note sono già nel rigo normale).
- `.myr`: tonalità, chiavi e tempo sono dedotti; le alterazioni di cortesia non vengono riportate.
