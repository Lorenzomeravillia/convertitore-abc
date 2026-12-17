// Crea Convertitore_ABC.html: la pagina con script e fogli di stile messi dentro, da aprire anche senza internet.
// Uso: node strumenti/file-unico.js   (oppure: npm run file-unico)
'use strict';
var fs = require('fs');
var path = require('path');

var radice = path.join(__dirname, '..');
var html = fs.readFileSync(path.join(radice, 'index.html'), 'utf8');
var mancanti = [];

function leggi(rel) {
  var p = path.join(radice, rel);
  if (!fs.existsSync(p)) { mancanti.push(rel); return null; }
  return fs.readFileSync(p, 'utf8');
}

// <script src="locale.js"></script>  ->  script in linea
html = html.replace(/<script([^>]*?)\s+src="([^":]+)"([^>]*)><\/script>/g, function (tutto, prima, src, dopo) {
  var js = leggi(src);
  if (js === null) return tutto;
  return '<script' + prima + dopo + '>' + js.replace(/<\/script/gi, '<\\/script') + '</script>';
});

// <link rel="stylesheet" href="locale.css">  ->  <style> in linea
html = html.replace(/<link\s+rel="stylesheet"\s+href="([^":]+)"\s*\/?>/g, function (tutto, href) {
  var css = leggi(href);
  if (css === null) return tutto;
  return '<style>' + css + '</style>';
});

if (mancanti.length) { console.error('File non trovati: ' + mancanti.join(', ')); process.exit(1); }
var uscita = path.join(radice, 'Convertitore_ABC.html');
fs.writeFileSync(uscita, html);
console.log('Creato ' + path.relative(process.cwd(), uscita) + ' (' + Math.round(Buffer.byteLength(html) / 1024) + ' KB)');
