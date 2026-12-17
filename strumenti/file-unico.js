// Crea Convertitore_ABC.html: la pagina con script, fogli di stile e icone messi dentro, da aprire anche senza internet.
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

// icone (<link rel="icon"> e <link rel="apple-touch-icon">)  ->  dentro il file come data URI
var TIPI = { '.png': 'image/png', '.ico': 'image/x-icon', '.svg': 'image/svg+xml' };
html = html.replace(/(<link\s+rel="(?:icon|apple-touch-icon)"[^>]*?\shref=")([^":]+)(")/g, function (tutto, prima, href, dopo) {
  var p = path.join(radice, href), tipo = TIPI[path.extname(href).toLowerCase()];
  if (!tipo) return tutto;
  if (!fs.existsSync(p)) { mancanti.push(href); return tutto; }
  return prima + 'data:' + tipo + ';base64,' + fs.readFileSync(p).toString('base64') + dopo;
});

// la pagina "Prova audio" non sta dentro il file unico: il collegamento punta a quella in rete
var sito = JSON.parse(fs.readFileSync(path.join(radice, 'package.json'), 'utf8')).homepage || '';
if (sito) html = html.replace(/href="(prova-audio\.html)"/g, function (tutto, pagina) { return 'href="' + sito.replace(/\/?$/, '/') + pagina + '"'; });

if (mancanti.length) { console.error('File non trovati: ' + mancanti.join(', ')); process.exit(1); }
var uscita = path.join(radice, 'Convertitore_ABC.html');
fs.writeFileSync(uscita, html);
console.log('Creato ' + path.relative(process.cwd(), uscita) + ' (' + Math.round(Buffer.byteLength(html) / 1024) + ' KB)');
