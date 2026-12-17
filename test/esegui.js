// Prova automatica del convertitore: `npm install` una volta, poi `npm test`.
// Converte uno spartito di prova (terzine, quintina, abbellimento, legature, due voci, ritornello con 1a e 2a volta,
// cambi di tonalità, tempo e chiave, testo su due strofe, chiave di violino "8 sotto") e confronta il risultato con
// quello atteso; poi controlla che abcjs lo legga senza avvisi.
// Poi crea da zero due piccoli file .myr (formato vecchio a 37 byte per nota e nuovo a 41) e controlla anche quelli.
// Per aggiornare il risultato atteso dopo una modifica voluta: `node test/esegui.js --aggiorna`.
var fs = require('fs'), path = require('path');
var C = require('../convert.js');
var ABCJS = require('../lib/abcjs-basic-min.js');
var dir = __dirname, errori = 0;
function controlla(ok, msg) { console.log((ok ? 'OK    ' : 'ERRORE ') + msg); if (!ok) errori++; }

var M = require('./myr_prova.js');
var src = path.join(dir, 'prova_funzioni.mscx'), atteso = path.join(dir, 'prova_funzioni.atteso.abc');
var r = C.convert('prova_funzioni.mscx', new Uint8Array(fs.readFileSync(src)), { barsPerLine: 4 });
var attesoMyr = path.join(dir, 'prova_myr.atteso.abc');
var rNuovo = C.convert('prova.myr', M.creaMyr({ rec: 41, tabella: true, tempo: true }), {});
var rVecchio = C.convert('prova.myr', M.creaMyr({ rec: 37, tabella: false, tempo: false }), {});
if (process.argv.indexOf('--aggiorna') >= 0) {
  fs.writeFileSync(atteso, r.abc); fs.writeFileSync(attesoMyr, rNuovo.abc);
  console.log('Risultati attesi aggiornati.'); process.exit(0);
}
controlla(r.abc === fs.readFileSync(atteso, 'utf8'), 'il testo ABC è uguale a quello atteso');
controlla(r.summary.bars === 7 && r.summary.meter === '4/4' && r.summary.staves.length === 3, 'riepilogo: ' + JSON.stringify(r.summary));
var t = ABCJS.parseOnly(r.abc)[0];
controlla(!(t.warnings && t.warnings.length), 'abcjs lo legge senza avvisi');
var note = 0; t.lines.forEach(function (l) { (l.staff || []).forEach(function (s) { s.voices.forEach(function (v) { v.forEach(function (e) { if (e.el_type === 'note' && e.pitches) note += e.pitches.length; }); }); }); });
controlla(note === 70, 'note lette da abcjs: ' + note + ' (attese 70)');

// .myr
controlla(rNuovo.abc === fs.readFileSync(attesoMyr, 'utf8'), '.myr nuovo (41 byte per nota): il testo ABC è uguale a quello atteso');
controlla(rNuovo.summary.meter === '3/4' && rNuovo.summary.bars === 4 && rNuovo.summary.tempo && rNuovo.summary.tempo.text === 'Adagio' && rNuovo.summary.tempo.bpm === 66,
  '.myr nuovo: 3/4 dalla tabella delle battute, 4 battute, Adagio 66');
controlla(/V:Tenore clef=treble-8/.test(rNuovo.abc), '.myr: il tenore è in chiave di violino con l\'8 sotto');
var corpo = function (abc) { return abc.split('\n').filter(function (l) { return /^[^A-Z%]|^z|^[A-G]/.test(l) && /\|/.test(l); }).join('\n'); };
controlla(corpo(rVecchio.abc) === corpo(rNuovo.abc), '.myr vecchio (37 byte per nota): stesse note del nuovo');
controlla(rVecchio.summary.meter === '3/4' && rVecchio.warnings.some(function (w) { return /dedotto dal ritmo/.test(w); }),
  '.myr senza tabella delle battute: 3/4 dedotto dal ritmo, con avviso');
[rNuovo, rVecchio].forEach(function (x, i) {
  var tm = ABCJS.parseOnly(x.abc)[0];
  controlla(!(tm.warnings && tm.warnings.length), '.myr ' + (i ? 'vecchio' : 'nuovo') + ': abcjs lo legge senza avvisi');
});

var bad = null;
try { C.convert('x.txt', new Uint8Array([1, 2, 3, 4, 5]), {}); } catch (e) { bad = e.message; }
controlla(!!bad && /Formato non riconosciuto/.test(bad), 'un file sbagliato dà un messaggio chiaro');
console.log(errori ? errori + ' controlli non superati' : 'Tutto a posto.');
process.exit(errori ? 1 : 0);
