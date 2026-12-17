// Prova automatica del convertitore: `npm install` una volta, poi `npm test`.
// Converte uno spartito di prova (terzine, quintina, abbellimento, legature, due voci, ritornello con 1a e 2a volta,
// cambi di tonalità, tempo e chiave, testo su due strofe, chiave di violino "8 sotto") e confronta il risultato con
// quello atteso; poi controlla che abcjs lo legga senza avvisi.
// Per aggiornare il risultato atteso dopo una modifica voluta: `node test/esegui.js --aggiorna`.
var fs = require('fs'), path = require('path');
var C = require('../convert.js');
var ABCJS = require('../lib/abcjs-basic-min.js');
var dir = __dirname, errori = 0;
function controlla(ok, msg) { console.log((ok ? 'OK    ' : 'ERRORE ') + msg); if (!ok) errori++; }

var src = path.join(dir, 'prova_funzioni.mscx'), atteso = path.join(dir, 'prova_funzioni.atteso.abc');
var r = C.convert('prova_funzioni.mscx', new Uint8Array(fs.readFileSync(src)), { barsPerLine: 4 });
if (process.argv.indexOf('--aggiorna') >= 0) { fs.writeFileSync(atteso, r.abc); console.log('Risultato atteso aggiornato.'); process.exit(0); }
controlla(r.abc === fs.readFileSync(atteso, 'utf8'), 'il testo ABC è uguale a quello atteso');
controlla(r.summary.bars === 7 && r.summary.meter === '4/4' && r.summary.staves.length === 3, 'riepilogo: ' + JSON.stringify(r.summary));
var t = ABCJS.parseOnly(r.abc)[0];
controlla(!(t.warnings && t.warnings.length), 'abcjs lo legge senza avvisi');
var note = 0; t.lines.forEach(function (l) { (l.staff || []).forEach(function (s) { s.voices.forEach(function (v) { v.forEach(function (e) { if (e.el_type === 'note' && e.pitches) note += e.pitches.length; }); }); }); });
controlla(note === 70, 'note lette da abcjs: ' + note + ' (attese 70)');
var bad = null;
try { C.convert('x.txt', new Uint8Array([1, 2, 3, 4, 5]), {}); } catch (e) { bad = e.message; }
controlla(!!bad && /Formato non riconosciuto/.test(bad), 'un file sbagliato dà un messaggio chiaro');
console.log(errori ? errori + ' controlli non superati' : 'Tutto a posto.');
process.exit(errori ? 1 : 0);
