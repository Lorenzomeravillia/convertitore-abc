// Crea da zero un piccolo file .myr (Harmony Assistant) per la prova automatica, senza usare spartiti veri.
// Contiene solo ciò che il convertitore legge: titolo, nomi dei righi, note, tabella delle battute e tempo.
//   rec: 37 (formato delle versioni più vecchie) oppure 41 (più recenti: volume su 4 byte)
//   tabella: true per scrivere la tabella delle battute (da cui il convertitore ricava il 3/4)
//   tempo: true per scrivere "Adagio" a 66
'use strict';
var Q = 40320;   // tick per semiminima

// Rigo di prova in 3/4: [altezza MIDI o null per la pausa, durata in semiminime]
var SOPRANO = [[60, 1], [62, 1], [64, 1], [65, 2], [67, 1], [69, 1.5], [67, 0.5], [65, 1], [64, 3]];
var TENORE = [[null, 3], [48, 2], [55, 1], [57, 1], [55, 1], [53, 1], [52, 3]];

function creaMyr(opz) {
  var rec = opz.rec, out = [];
  function b() { for (var i = 0; i < arguments.length; i++) out.push(arguments[i]); }
  function testo(s) { b(s.length); for (var i = 0; i < s.length; i++) b(s.charCodeAt(i)); }
  function rigo(nome, note) {
    testo(nome); b(0xe1, 0x00); for (var i = 0; i < 24; i++) b(0);
    b(0x00, 0x01, (note.length >> 8) & 0xff, note.length & 0xff);   // numero di note
    note.forEach(function (n) {
      var r = new Array(rec).fill(0), dur = Math.round(n[1] * Q);
      r[0] = n[0] === null ? 0xff : n[0]; r[1] = 0x40; r[3] = 0x04; r[4] = 0x02;
      r[5] = (dur >>> 24) & 0xff; r[6] = (dur >>> 16) & 0xff; r[7] = (dur >>> 8) & 0xff; r[8] = dur & 0xff;
      var ff = rec === 37 ? 19 : 21; r[ff] = 0xff; r[ff + 1] = 0xff;
      r.forEach(function (x) { b(x); });
    });
    for (var j = 0; j < 16; j++) b(0);
  }
  b(0x02, 0x02, 0x00, 0x06); testo('Prova myr'); for (var k = 0; k < 20; k++) b(0);
  if (opz.tempo) {
    b(0x16); testo('Adagio'); b(0xe2, 0x00); testo('Arial'); for (var m = 0; m < 20; m++) b(0);
    b(0x9d, 0x80, 0x00, 0x01, 0x00, 0x00, 0x00, 66, 0x3f, 0xff, 0xff, 0xff); for (var m2 = 0; m2 < 8; m2++) b(0);
  }
  rigo('Soprano', SOPRANO);
  rigo('Tenore', TENORE);
  if (opz.tabella) {
    var accordi = ['...', 'Do', 'Sol7', 'Do'];   // una voce per battuta: 4 battute
    b(0x00, accordi.length);
    accordi.forEach(function (a) { b(0x01, 0, 0, 0, 0, 0, 0xff, 0x02, 0, 0x02, 0, 0x02, 0, 0x04); testo(a); });
  }
  for (var z = 0; z < 32; z++) b(0);
  var intestazione = [0x53, 0x4f, 0x4c, 0x46, rec === 37 ? 0x98 : 0x99, 0x40, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];  // "SOLF" + 13 byte
  return new Uint8Array(intestazione.concat(comprimi(out)));
}

// Compressione LZW come la legge il convertitore (codici da 9 a 12 bit, si riparte da capo a 4095 voci).
// Ogni byte è scritto come codice singolo: semplice e sempre valido; il dizionario cresce come in lettura.
function comprimi(dati) {
  var out = [], acc = 0, nb = 0, size = 256, w = 9, prev = false;
  dati.forEach(function (x) {
    acc = (acc << w) | x; nb += w;
    while (nb >= 8) { nb -= 8; out.push((acc >>> nb) & 0xff); }
    acc &= (1 << nb) - 1;
    if (prev && size < 4096) size++;
    prev = true;
    if (size + 1 >= (1 << w) && w < 12) w++;
    if (size >= 4095) { size = 256; w = 9; prev = false; }
  });
  if (nb > 0) out.push((acc << (8 - nb)) & 0xff);
  return out;
}

module.exports = { creaMyr: creaMyr, SOPRANO: SOPRANO, TENORE: TENORE, Q: Q };
