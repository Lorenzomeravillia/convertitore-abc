// Prova del suono: calcola note note con lib/suono-file.js e misura dentro il file WAV altezza, attacco e livello.
// Uso: node test/suono.js   (parte anche con: npm test)
'use strict';
var path = require('path');
var S = require(path.join(__dirname, '..', 'lib', 'suono-file.js'));
var errori = 0;
function controlla(ok, cosa) { console.log((ok ? 'OK   ' : 'NO   ') + cosa); if (!ok) errori++; }
function byteDi(audio) { return audio.blob.arrayBuffer().then(function (b) { return Buffer.from(b); }); }

var NOTE = [
  { t: 0.0, d: 0.5, p: 60, v: 90, prog: 73 }, { t: 0.5, d: 0.5, p: 69, v: 90, prog: 73 },
  { t: 1.0, d: 0.5, p: 81, v: 90, prog: 73 }, { t: 1.5, d: 0.5, p: 40, v: 90, prog: 52 },
  { t: 2.0, d: 0.25, p: 96, v: 90, prog: 0 }, { t: 2.5, d: 1.0, p: 64, v: 90, prog: 24 }
];

function misura(buf) {
  var sr = buf.readUInt32LE(24), n = buf.readUInt32LE(40) / 2, x = new Float32Array(n), picco = 0, pieni = 0, i;
  for (i = 0; i < n; i++) { x[i] = buf.readInt16LE(44 + 2 * i) / 32767; var a = Math.abs(x[i]); if (a > picco) picco = a; if (a >= 0.999) pieni++; }
  return { sr: sr, n: n, x: x, picco: picco, pieni: pieni };
}
// altezza con l'autocorrelazione, sulla parte ferma della nota
function altezza(m, ev) {
  var f = 440 * Math.pow(2, (ev.p - 69) / 12), x = m.x, sr = m.sr;
  var s0 = Math.round((S.ATTESA + ev.t + Math.min(0.08, ev.d / 3)) * sr), len = Math.round(Math.min(0.15, ev.d * 0.5) * sr);
  function cor(l) { var c = 0; for (var i = 0; i < len; i++) c += x[s0 + i] * x[s0 + i + l]; return c; }
  var meglio = 0, bl = 0, lmin = Math.floor(sr / (f * 1.6)), lmax = Math.ceil(sr / (f / 1.6));
  for (var lag = lmin; lag <= lmax; lag++) { var c = cor(lag); if (c > meglio) { meglio = c; bl = lag; } }
  var y1 = cor(bl - 1), y2 = cor(bl), y3 = cor(bl + 1), sposta = (y1 - y3) / (2 * (y1 - 2 * y2 + y3));
  var np = 0; for (var i = s0; i < s0 + len; i++) np = Math.max(np, Math.abs(x[i]));
  var inizio = -1, w0 = Math.round((S.ATTESA + ev.t - 0.02) * sr);
  for (i = w0; i < w0 + sr * 0.1; i++) if (Math.abs(x[i]) > 0.25 * np) { inizio = i / sr - S.ATTESA; break; }
  return { cent: 1200 * Math.log(sr / (bl + sposta) / f) / Math.LN2, inizio: inizio };
}

var uno = S.rendi(NOTE, { tracce: 1, subito: true });
byteDi(uno).then(function (buf) {
  controlla(buf.slice(0, 4).toString() === 'RIFF' && buf.slice(8, 12).toString() === 'WAVE' && buf.readUInt16LE(20) === 1 && buf.readUInt16LE(22) === 1 && buf.readUInt32LE(24) === 22050 && buf.readUInt16LE(34) === 16,
    'file WAV: PCM, 1 canale, 22050 Hz, 16 bit');
  controlla(buf.readUInt32LE(40) === buf.length - 44 && buf.readUInt32LE(4) === buf.length - 8 && Math.abs((buf.length - 44) / 2 / 22050 - uno.durata) < 0.001, 'file WAV: lunghezze coerenti (' + uno.durata.toFixed(2) + ' s)');
  var m = misura(buf);
  controlla(Math.abs(m.picco - 0.85) < 0.005 && m.pieni === 0, 'livello: picco ' + m.picco.toFixed(3) + ' (atteso 0.850), campioni a fondo scala ' + m.pieni);
  var giuste = 0, peggio = 0, tardi = 0;
  NOTE.forEach(function (ev) { var r = altezza(m, ev); peggio = Math.max(peggio, Math.abs(r.cent)); tardi = Math.max(tardi, Math.abs(r.inizio - ev.t)); if (Math.abs(r.cent) < 6 && Math.abs(r.inizio - ev.t) < 0.06) giuste++; });
  controlla(giuste === NOTE.length, 'note: ' + giuste + ' su ' + NOTE.length + ' all\'altezza e al tempo giusti (scarto massimo ' + peggio.toFixed(1) + ' centesimi di semitono, ' + Math.round(tardi * 1000) + ' ms)');
  var prima = 0, dopo = 0, i;
  for (i = 0; i < S.ATTESA * m.sr * 0.9; i++) prima = Math.max(prima, Math.abs(m.x[i]));
  for (i = m.n - Math.round(0.05 * m.sr); i < m.n; i++) dopo = Math.max(dopo, Math.abs(m.x[i]));
  controlla(prima === 0 && dopo < 0.001, 'silenzio prima della prima nota (' + S.ATTESA + ' s) e in coda');

  // il calcolo a pezzi (quello usato nella pagina) deve dare lo stesso file del calcolo in un colpo
  return new Promise(function (fatto) { S.rendi(NOTE, { tracce: 1 }, fatto); }).then(byteDi).then(function (b2) {
    controlla(Buffer.compare(buf, b2) === 0, 'calcolo a pezzi: file identico a quello calcolato in un colpo');
  });
}).then(function () {
  // quattro voci in accordo, forte: non deve mai andare oltre il livello massimo
  var accordo = [];
  for (var k = 0; k < 16; k++) [48, 55, 64, 72].forEach(function (p) { accordo.push({ t: k * 0.5, d: 0.5, p: p, v: 127, prog: 52 }); });
  return byteDi(S.rendi(accordo, { tracce: 4, subito: true })).then(function (b) {
    var m = misura(b);
    controlla(Math.abs(m.picco - 0.85) < 0.005 && m.pieni === 0, 'quattro voci forti insieme: picco ' + m.picco.toFixed(3) + ', nessuna distorsione');
  });
}).then(function () {
  // brano molto lungo: metà qualità per usare metà memoria
  var lungo = S.rendi([{ t: 0, d: 1, p: 60, v: 90, prog: 73 }, { t: 500, d: 1, p: 62, v: 90, prog: 73 }], { subito: true });
  controlla(lungo.freq === 11025 && Math.abs(lungo.durata - 501.59) < 0.05, 'brano di oltre 8 minuti: ' + lungo.freq + ' Hz, ' + lungo.durata.toFixed(1) + ' s');
  // un lavoro annullato non deve chiamare nessuno
  var chiamato = false, lavoro = S.rendi(NOTE, {}, function () { chiamato = true; });
  lavoro.annullato = true;
  return new Promise(function (f) { setTimeout(f, 120); }).then(function () { controlla(!chiamato, 'calcolo annullato: non consegna nulla'); });
}).then(function () {
  console.log(errori ? errori + ' controlli non superati' : 'Suono: tutto a posto.');
  process.exit(errori ? 1 : 0);
}, function (e) { console.log('NO   errore: ' + (e && e.stack || e)); process.exit(1); });
