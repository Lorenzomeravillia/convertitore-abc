/* Convertitore ABC: MuseScore (.mscz/.mscx) e Harmony Assistant (.myr) -> ABC.
   Funziona nel browser (window.AbcConv) e in Node (module.exports).
   Scritto senza ?. ?? replaceAll ecc. per i browser vecchi. */
(function (root) {
  'use strict';

  var Q = 40320;          // tick per semiminima (divisibile per 2..10)
  var L8 = Q / 2;         // L:1/8

  /* ---------------- utilita' ---------------- */
  function gcd(a, b) { a = Math.abs(a); b = Math.abs(b); while (b) { var t = a % b; a = b; b = t; } return a || 1; }
  function lenStr(ticks) {
    var n = Math.round(ticks), d = L8, g = gcd(n, d); n /= g; d /= g;
    if (n === d) return '';
    if (d === 1) return String(n);
    if (n === 1) return '/' + d;
    return n + '/' + d;
  }
  function quoteSafe(s) { return String(s).replace(/"/g, "'").replace(/[\r\n]+/g, ' ').trim(); }
  var STEPS = 'CDEFGAB';
  var KEY_MAJ = { '-7': 'Cb', '-6': 'Gb', '-5': 'Db', '-4': 'Ab', '-3': 'Eb', '-2': 'Bb', '-1': 'F', '0': 'C', '1': 'G', '2': 'D', '3': 'A', '4': 'E', '5': 'B', '6': 'F#', '7': 'C#' };
  var KEY_MIN = { '-7': 'Abm', '-6': 'Ebm', '-5': 'Bbm', '-4': 'Fm', '-3': 'Cm', '-2': 'Gm', '-1': 'Dm', '0': 'Am', '1': 'Em', '2': 'Bm', '3': 'F#m', '4': 'C#m', '5': 'G#m', '6': 'D#m', '7': 'A#m' };
  function keyName(fifths, mode) { var f = String(Math.max(-7, Math.min(7, fifths | 0))); return mode === 'minor' ? KEY_MIN[f] : KEY_MAJ[f]; }
  function keyAlters(fifths) {
    var a = { C: 0, D: 0, E: 0, F: 0, G: 0, A: 0, B: 0 }, i;
    if (fifths > 0) for (i = 0; i < fifths; i++) a['FCGDAEB'[i]] = 1;
    if (fifths < 0) for (i = 0; i < -fifths; i++) a['BEADGCF'[i]] = -1;
    return a;
  }
  function tpcToStep(tpc) { return { step: 'FCGDAEB'[((tpc + 1) % 7 + 7) % 7], alter: Math.floor((tpc + 1) / 7) - 2 }; }
  function midiSpell(midi, pref) {
    // pref: 1 diesis, -1 bemolle
    var pc = ((midi % 12) + 12) % 12;
    var sharp = [['C', 0], ['C', 1], ['D', 0], ['D', 1], ['E', 0], ['F', 0], ['F', 1], ['G', 0], ['G', 1], ['A', 0], ['A', 1], ['B', 0]];
    var flat = [['C', 0], ['D', -1], ['D', 0], ['E', -1], ['E', 0], ['F', 0], ['G', -1], ['G', 0], ['A', -1], ['A', 0], ['B', -1], ['B', 0]];
    var s = (pref < 0 ? flat : sharp)[pc];
    return { step: s[0], alter: s[1], octave: Math.floor((midi - s[1]) / 12) - 1 };
  }
  function noteName(step, octave) {
    if (octave >= 5) return step.toLowerCase() + new Array(octave - 4).join("'");
    return step + new Array(5 - octave).join(',');
  }
  function clefSpec(c) {
    // ritorna [nome clef ABC, spostamento in semitoni da applicare per la scrittura]
    switch (c) {
      case 'G8vb': return ['treble-8', 12];
      case 'G8va': return ['treble+8', -12];
      case 'G15mb': return ['treble-8', 24];
      case 'F': return ['bass', 0];
      case 'F8vb': return ['bass-8', 12];
      case 'F15mb': return ['bass-8', 24];
      case 'F3': return ['baritone', 0];
      case 'C1': return ['soprano', 0];
      case 'C2': return ['mezzosoprano', 0];
      case 'C3': return ['alto', 0];
      case 'C4': return ['tenor', 0];
      case 'C5': return ['baritone', 0];
      case 'PERC': case 'PERC2': return ['perc', 0];
      default: return ['treble', 0];
    }
  }

  /* ---------------- scrittura ABC (comune) ----------------
     score = { title, subtitles[], composers[], notes[], meter:{num,den}, key:{fifths,mode},
               tempo:{text,bpm}|null, barInfo:[{startRepeat,endRepeat,volta,barline,meter,key,tempo,len}],
               staves:[{name,snm,clef,shift,program,group, bars:[{voices:[[ev]], clef}] }] }
     ev = { rest, invisible, full, notes:[{step,alter,octave,tie}], wticks, ticks, tup:{p,q,r}|null,
            grace:[ev], lyr:{no:[syl,text]}, harm, decos:[], annots:[], beamNext } */
  function writeAbc(score, opts) {
    opts = opts || {};
    var per = opts.barsPerLine || 4;
    var out = [];
    out.push('X:1');
    out.push('T:' + (score.title || 'Senza titolo'));
    (score.subtitles || []).forEach(function (s) { out.push('T:' + s); });
    (score.composers || []).forEach(function (s) { out.push('C:' + s); });
    (score.notes || []).forEach(function (s) { out.push('N:' + s); });
    out.push('M:' + score.meter.num + '/' + score.meter.den);
    out.push('L:1/8');
    if (score.tempo) out.push('Q:' + tempoStr(score.tempo));
    var ids = [], used = {};
    score.staves.forEach(function (st, i) {
      var id = (st.name || st.idHint || 'V').replace(/[^A-Za-z0-9]/g, '').slice(0, 12) || ('V' + (i + 1));
      if (/^[0-9]/.test(id)) id = 'V' + id;
      var base = id, k = 2; while (used[id]) id = base + (k++);
      used[id] = 1; ids.push(id);
    });
    // %%score con le parentesi
    var parts = [], i = 0;
    while (i < score.staves.length) {
      var g = score.staves[i].group, j = i;
      if (g) { while (j + 1 < score.staves.length && score.staves[j + 1].group === g) j++; }
      var grp = ids.slice(i, j + 1);
      if (grp.length > 1) parts.push((/^brace/.test(g) ? '{' : '[') + grp.join(' ') + (/^brace/.test(g) ? '}' : ']'));
      else parts.push(grp[0]);
      i = j + 1;
    }
    if (score.staves.length > 1) out.push('%%score ' + parts.join(' '));
    score.staves.forEach(function (st, k) {
      out.push('V:' + ids[k] + ' clef=' + st.clef + (st.name ? ' name="' + quoteSafe(st.name) + '"' : '') + (st.snm ? ' snm="' + quoteSafe(st.snm) + '"' : ''));
    });
    out.push('K:' + keyName(score.key.fifths, score.key.mode));
    var nb = score.barInfo.length;
    score.staves.forEach(function (st, k) {
      out.push('V:' + ids[k]);
      if (st.program !== null && st.program !== undefined) out.push('%%MIDI program ' + st.program);
      var fifths = score.key.fifths;
      var lyrState = {};
      for (var b0 = 0; b0 < nb; b0 += per) {
        var line = '', verses = {}, lineCount = 0, b;
        for (b = b0; b < Math.min(nb, b0 + per); b++) {
          var bi = score.barInfo[b], bar = st.bars[b] || { voices: [[]] };
          var pre = '';
          if (bi.startRepeat) pre += '|:';
          if (bi.volta) pre += (pre ? ' ' : '') + '[' + bi.volta + ' ';
          var inl = '';
          if (b > 0 && bi.meter) inl += '[M:' + bi.meter.num + '/' + bi.meter.den + ']';
          if (b > 0 && bi.key) { fifths = bi.key.fifths; inl += '[K:' + keyName(bi.key.fifths, bi.key.mode) + (bar.clef ? ' clef=' + bar.clef : '') + ']'; }
          else if (bar.clef) inl += '[K:clef=' + bar.clef + ']';
          if (b > 0 && bi.tempo && k === 0) inl += '[Q:' + tempoStr(bi.tempo) + ']';
          var body = barBody(bar, bi, fifths, k === 0);
          var post = bi.endRepeat ? ':|' : (b === nb - 1 ? '|]' : (bi.barline === 'double' ? '||' : (bi.barline === 'end' ? '|]' : '|')));
          if (pre.indexOf('|:') === 0 && /:\|$/.test(line.trim())) { line = line.trim().replace(/:\|$/, ':|:'); pre = pre.slice(2); }
          else if (pre.indexOf('|:') === 0 && /\|$/.test(line.trim())) { line = line.trim().replace(/\|$/, ''); }
          line += (line ? ' ' : '') + pre + inl + body.text + ' ' + post;
          Object.keys(body.lyr).forEach(function (no) { if (!verses[no]) verses[no] = nulls(lineCount); });
          Object.keys(verses).forEach(function (no) { verses[no] = verses[no].concat(body.lyr[no] || nulls(body.count)); });
          lineCount += body.count;
        }
        out.push(line.replace(/\s+/g, ' ').trim() + '  % ' + (b0 + 1));
        Object.keys(verses).sort(function (a, c) { return a - c; }).forEach(function (no) {
          var toks = verses[no];
          if (!toks.some(function (t) { return t; })) return;
          out.push('w:' + lyricLine(toks, lyrState, no));
        });
      }
    });
    return out.join('\n') + '\n';
  }
  function nulls(n) { var a = []; for (var i = 0; i < n; i++) a.push(null); return a; }
  function tempoStr(t) {
    var s = '';
    if (t.text) s += '"' + quoteSafe(t.text) + '"';
    if (t.bpm) s += (s ? ' ' : '') + (t.unit || '1/4') + '=' + Math.round(t.bpm);
    return s || '1/4=100';
  }
  function lyricLine(toks, state, no) {
    var s = '', inWord = !!state['w' + no];
    toks.forEach(function (t) {
      if (!t) { s += inWord ? (/-$/.test(s) ? '_' : '_ ') : '* '; return; }
      var txt = String(t[1] || '').replace(/\\/g, '').replace(/-/g, '\\-').replace(/\s+/g, '~').replace(/[|*_]/g, '');
      if (!txt) txt = '*';
      if (t[0] === 'begin' || t[0] === 'middle') { s += txt + '-'; inWord = true; }
      else { s += txt + ' '; inWord = false; }
    });
    state['w' + no] = inWord;
    return s.trim();
  }

  function barBody(bar, bi, fifths, first) {
    var keyA = keyAlters(fifths);
    var voices = (bar.voices || [[]]).filter(function (v, i) { return i === 0 || v.length; });
    var texts = [], lyr = {}, count = 0;
    var barLen = bi.len;
    voices.forEach(function (evs, vi) {
      var stLetter = {}, stOct = {};
      var toks = [], t = 0;
      var onlyRest = evs.length === 1 && evs[0].rest && !evs[0].invisible && bi.full && (evs[0].full || evs[0].ticks === barLen);
      if (!evs.length || onlyRest && voices.length === 1) {
        var r = evs.length ? (evs[0].decos || []).join('') + annot(evs[0]) : '';
        var u32 = barLen / (Q / 8), oneFig = [1, 2, 3, 4, 6, 7, 8, 12, 14, 16, 24, 28, 32, 48, 56, 64, 96, 112, 128].indexOf(u32) >= 0;
        // pausa di battuta intera: z con la sua durata (abcjs disegna Z come pausa multipla con un "1")
        toks.push(r + (bi.full && voices.length === 1 && !oneFig ? 'Z' : (evs.length || bi.full ? 'z' : 'x') + lenStr(barLen)));
        texts.push(toks.join(' '));
        return;
      }
      var inTup = 0;
      evs.forEach(function (ev, ei) {
        var s = '';
        if (ev.tup && ev.tup.first) s += '(' + ev.tup.p + ':' + ev.tup.q + ':' + ev.tup.r;
        if (ev.slurStart) s += new Array(ev.slurStart + 1).join('(');
        if (ev.grace && ev.grace.length) {
          s += '{' + ev.grace.map(function (g) { return chordText(g, keyA, stLetter, stOct, true); }).join('') + '}';
        }
        if (vi === 0 && ev.harm) s += '"' + quoteSafe(ev.harm) + '"';
        s += annot(ev);
        s += (ev.decos || []).join('');
        if (ev.rest) s += (ev.invisible ? 'x' : 'z') + lenStr(ev.wticks);
        else s += chordText(ev, keyA, stLetter, stOct, false);
        if (ev.slurEnd) s += new Array(ev.slurEnd + 1).join(')');
        t += ev.ticks;
        // travi: unisci note brevi nello stesso movimento
        var next = evs[ei + 1], join = false;
        if (next && !next.tup) {
          if (ev.beamNext !== undefined) join = ev.beamNext && ev.wticks < Q && next.wticks < Q && !ev.rest && !next.rest;
          else join = beamJoin(ev, next, t, bi);
        } else if (next && next.tup && ev.tup && !next.tup.first) join = ev.wticks < Q && next.wticks < Q && !ev.rest && !next.rest;
        toks.push(s + (join ? '' : ' '));
        if (vi === 0 && !ev.rest) {
          var nos = ev.lyr ? Object.keys(ev.lyr) : [];
          nos.forEach(function (no) { if (!lyr[no]) lyr[no] = []; while (lyr[no].length < count) lyr[no].push(null); lyr[no].push(ev.lyr[no]); });
          count++;
        }
      });
      if (t < barLen && voices.length > 1) toks.push(' x' + lenStr(barLen - t));
      texts.push(toks.join('').trim());
    });
    Object.keys(lyr).forEach(function (no) { while (lyr[no].length < count) lyr[no].push(null); });
    return { text: texts.join(' & '), lyr: lyr, count: count };
  }
  function annot(ev) { return (ev.annots || []).map(function (a) { return '"^' + quoteSafe(a) + '"'; }).join(''); }
  function beamJoin(ev, next, tEnd, bi) {
    if (ev.rest || next.rest || ev.wticks >= Q || next.wticks >= Q || ev.grace && 0) return false;
    var beat = (bi.meter0 && bi.meter0.den === 8 && bi.meter0.num % 3 === 0) ? Q * 3 / 2 : Q;
    if (bi.meter0 && bi.meter0.den === 2) beat = Q * 2;
    return tEnd % beat !== 0;
  }
  function chordText(ev, keyA, stLetter, stOct, grace) {
    var ns = ev.notes.map(function (n) {
      var cur1 = stLetter[n.step] !== undefined ? stLetter[n.step] : keyA[n.step];
      var ko = n.step + n.octave;
      var cur2 = stOct[ko] !== undefined ? stOct[ko] : keyA[n.step];
      var acc = '';
      if (n.alter !== cur1 || n.alter !== cur2) {
        acc = { '-2': '__', '-1': '_', '0': '=', '1': '^', '2': '^^' }[String(n.alter)] || '';
        stLetter[n.step] = n.alter; stOct[ko] = n.alter;
      }
      return acc + noteName(n.step, n.octave) + (grace ? '' : (ev.notes.length > 1 ? '' : lenStr(ev.wticks))) + (n.tie && !grace ? '-' : '');
    });
    if (ns.length === 1) return ns[0];
    return '[' + ns.join('') + ']' + (grace ? '' : lenStr(ev.wticks));
  }

  /* ---------------- Harmony Assistant .myr ---------------- */
  function lzwUnpack(buf, start) {
    var prefix = new Int32Array(4096), suffix = new Uint8Array(4096), len = new Int32Array(4096), first = new Uint8Array(4096);
    var i;
    function reset() { for (i = 0; i < 256; i++) { prefix[i] = -1; suffix[i] = i; len[i] = 1; first[i] = i; } }
    reset();
    var size = 256, w = 9, prev = -1, acc = 0, nb = 0, pos = start;
    var out = new Uint8Array(Math.max(1024, buf.length * 4)), o = 0;
    function grow(need) { if (o + need <= out.length) return; var n = new Uint8Array(Math.max(out.length * 2, o + need + 1024)); n.set(out.subarray(0, o)); out = n; }
    while (true) {
      while (nb < w) {
        if (pos >= buf.length) return out.subarray(0, o);
        acc = ((acc << 8) | buf[pos++]) & 0xffffff; nb += 8;
      }
      nb -= w;
      var c = (acc >>> nb) & ((1 << w) - 1);
      var code, extra = -1;
      if (c < size) code = c;
      else if (c === size && prev >= 0) { code = prev; extra = first[prev]; }
      else throw new Error('Dati compressi non validi (codice ' + c + ')');
      var l = len[code] + (extra >= 0 ? 1 : 0);
      grow(l);
      var p = o + len[code] - 1, x = code;
      while (x >= 0) { out[p--] = suffix[x]; x = prefix[x]; }
      if (extra >= 0) out[o + len[code]] = extra;
      var fb = first[code];
      o += l;
      if (prev >= 0 && size < 4096) {
        prefix[size] = prev; suffix[size] = fb; len[size] = len[prev] + 1; first[size] = first[prev]; size++;
      }
      prev = (extra >= 0) ? size - 1 : code;
      if (size + 1 >= (1 << w) && w < 12) w++;
      if (size >= 4095) { reset(); size = 256; w = 9; prev = -1; }
    }
  }
  function u32(d, p) { return ((d[p] << 24) >>> 0) + (d[p + 1] << 16) + (d[p + 2] << 8) + d[p + 3]; }
  function decodeStr(bytes) {
    try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
    catch (e) { try { return new TextDecoder('windows-1252').decode(bytes); } catch (e2) { return String.fromCharCode.apply(null, bytes); } }
  }
  function findBytes(d, pat, from, to) {
    to = Math.min(to === undefined ? d.length : to, d.length) - pat.length;
    outer: for (var i = from || 0; i <= to; i++) {
      for (var j = 0; j < pat.length; j++) if (pat[j] >= 0 && d[i + j] !== pat[j]) continue outer;
      return i;
    }
    return -1;
  }
  var CHOIR = /soprano|alto|contralto|mezzo|tenor|basso|bass|baritono|baritone|coro|choir|voce|voice/i;
  function programFor(name) {
    var n = (name || '').toLowerCase();
    if (CHOIR.test(n)) return 52;
    if (/violoncell|cello/.test(n)) return 42;
    if (/viola/.test(n)) return 41;
    if (/violin/.test(n)) return 40;
    if (/contrabb|double bass/.test(n)) return 43;
    if (/chitarr|guitar/.test(n)) return 24;
    if (/flaut|flute/.test(n)) return 73;
    if (/clarin/.test(n)) return 71;
    if (/oboe/.test(n)) return 68;
    if (/tromb/.test(n)) return 57;
    if (/trumpet|trombetta|tromba/.test(n)) return 56;
    if (/sax/.test(n)) return 65;
    if (/organ|organo/.test(n)) return 19;
    if (/fisarmonic|accordion/.test(n)) return 21;
    if (/piano|pianoforte|melodia/.test(n)) return 0;
    return null;
  }
  var TEMPO_WORDS = /^(Grave|Largo|Larghetto|Lento|Adagio|Adagietto|Andante|Andantino|Moderato|Allegretto|Allegro|Vivace|Vivo|Presto|Prestissimo)/i;

  function inferKey(events) {
    // events: [{midi, ticks}] -> {fifths, mode}
    var hist = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    events.forEach(function (e) { hist[((e.midi % 12) + 12) % 12] += e.ticks; });
    var best = null;
    for (var f = -6; f <= 6; f++) {
      var tonic = ((f * 7) % 12 + 12) % 12, scale = [0, 2, 4, 5, 7, 9, 11].map(function (x) { return (x + tonic) % 12; });
      var out = 0; for (var pc = 0; pc < 12; pc++) if (scale.indexOf(pc) < 0) out += hist[pc];
      var score = out + Math.abs(f) * 1e-6;
      if (!best || score < best.score) best = { score: score, f: f, tonic: tonic };
    }
    // maggiore o relativa minore (Krumhansl)
    var maj = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
    var min = [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
    function corr(prof, t) {
      var mx = 0, my = 0, k; for (k = 0; k < 12; k++) { mx += hist[(k + t) % 12]; my += prof[k]; } mx /= 12; my /= 12;
      var sxy = 0, sxx = 0, syy = 0; for (k = 0; k < 12; k++) { var a = hist[(k + t) % 12] - mx, b = prof[k] - my; sxy += a * b; sxx += a * a; syy += b * b; }
      return sxy / Math.sqrt((sxx || 1) * (syy || 1));
    }
    var cMaj = corr(maj, best.tonic), cMin = corr(min, (best.tonic + 9) % 12);
    return { fifths: best.f, mode: cMin > cMaj ? 'minor' : 'major' };
  }

  // durata di una battuta (in tick) -> tempo in chiave: semiminime /4, altrimenti crome /8, altrimenti semicrome /16
  function meterFromLength(len) {
    if (!(len > 0)) return null;
    var units = [[Q, 4], [Q / 2, 8], [Q / 4, 16]];
    for (var u = 0; u < units.length; u++) {
      var n = len / units[u][0];
      if (n === Math.floor(n) && n >= 1 && n <= 16) return { num: n, den: units[u][1] };
    }
    return null;
  }
  // senza numero di battute: il tempo con meno note a cavallo delle stanghette
  function guessMeter(staves, total) {
    var cands = [{ num: 4, den: 4 }, { num: 3, den: 4 }, { num: 2, den: 4 }, { num: 6, den: 8 }], best = null;
    cands.forEach(function (m, ci) {
      var blen = m.num * Q * 4 / m.den, cross = 0;
      staves.forEach(function (s) {
        var t = 0;
        s.ev.forEach(function (e) { if (e.midi !== null && Math.floor(t / blen) !== Math.floor((t + e.ticks - 1) / blen)) cross++; t += e.ticks; });
      });
      var score = cross * 10 + (total % blen ? 5 : 0) + ci;
      if (!best || score < best.score) best = { score: score, m: m };
    });
    return best.m;
  }

  function convertMyr(bytes, opts) {
    opts = opts || {};
    var warn = [];
    if (String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]) !== 'SOLF') throw new Error('Non è un file .myr di Harmony Assistant (manca la firma SOLF).');
    var d;
    try { d = lzwUnpack(bytes, 17); } catch (e) { throw new Error('Non riesco a decomprimere il file .myr: ' + e.message); }
    // ogni nota occupa 37 byte (versioni più vecchie) o 41 byte (più recenti: il volume è scritto con 4 byte invece di 2)
    var FORMATI = [{ rec: 37, ff: 19 }, { rec: 41, ff: 21 }];
    var REC, FF, blocks;
    function isRec(p) { return p + REC <= d.length && d[p + 1] === 0x40 && d[p + FF] === 0xff && d[p + FF + 1] === 0xff; }
    for (var fi = 0; fi < FORMATI.length; fi++) {
      REC = FORMATI[fi].rec; FF = FORMATI[fi].ff; blocks = [];
      for (var p = 4; p < d.length - REC;) {
        if (isRec(p) && isRec(p + REC)) {
          var cnt = (d[p - 2] << 8) | d[p - 1];   // numero di note del rigo, nei 2 byte subito prima
          if (cnt > 0 && cnt < 20000 && p + cnt * REC <= d.length) { blocks.push([p, cnt]); p += cnt * REC; continue; }
        }
        p++;
      }
      if (blocks.length) break;
    }
    if (!blocks.length) throw new Error('Non ho trovato note nel file .myr: forse è salvato in un formato diverso.');
    // tabella degli accordi: una voce per battuta (nome dell'accordo, oppure "..."), con il numero di voci davanti.
    // Ogni voce: 01 00 00 00 00 00, 7 byte, 1 byte, lunghezza del nome, nome.
    var nBars = 0;
    for (var t0 = 2; t0 < d.length - 15 && !nBars; t0++) {
      if (d[t0] !== 1 || d[t0 + 1] || d[t0 + 2] || d[t0 + 3] || d[t0 + 4] || d[t0 + 5]) continue;
      var nt = (d[t0 - 2] << 8) | d[t0 - 1];
      if (nt < 2 || nt > 5000) continue;
      var q = t0, k = 0;
      for (; k < nt; k++) {
        if (q + 15 > d.length || d[q] !== 1 || d[q + 1] || d[q + 2] || d[q + 3] || d[q + 4] || d[q + 5]) break;
        var Ln = d[q + 14];
        if (Ln < 1 || Ln > 40 || q + 15 + Ln > d.length) break;
        q += 15 + Ln;
      }
      if (k === nt) nBars = nt;
    }
    var title = decodeStr(d.subarray(5, 5 + d[4])) || '';
    var copy = findBytes(d, [0xc2, 0xa9, 0x20, 0x24, 0x59, 0x20]), copyright = null;
    if (copy >= 0) { var e0 = copy + 6; while (e0 < d.length && d[e0] >= 0x20 && e0 - copy < 200) e0++; copyright = decodeStr(d.subarray(copy + 6, e0)); }

    var staves = [], prevEnd = 0, allNotes = [];
    blocks.forEach(function (bl, bi) {
      var start = bl[0], cnt = bl[1];
      // nome del rigo: stringa con lunghezza davanti, seguita da un font (e?/00/len)
      var nm = null, snm = null;
      for (var x = Math.max(prevEnd, start - 4000); x < start - 4; x++) {
        var L = d[x];
        if (L >= 1 && L <= 40 && x + 1 + L + 2 < start && (d[x + 1 + L] & 0xf0) === 0xe0 && d[x + 2 + L] === 0) {
          var ok = true; for (var y = x + 1; y <= x + L; y++) if (d[y] < 0x20 || d[y] === 0x7f) { ok = false; break; }
          if (ok && d[x + 1] >= 0x41) nm = decodeStr(d.subarray(x + 1, x + 1 + L));
        }
        if (L >= 1 && L <= 20 && d[x - 1] === 0 && d[x - 2] === 0 && d[x + 1 + L] === 0xff && d[x + 2 + L] === 0xfa) {
          snm = decodeStr(d.subarray(x + 1, x + 1 + L));
        }
      }
      var ev = [];
      for (var k = 0; k < cnt; k++) {
        var r = start + REC * k;
        if (d[r + 1] !== 0x40) continue;
        var dur = u32(d, r + 5);
        if (!dur) continue;
        var pitch = d[r] >= 0xfe ? null : d[r];
        ev.push({ midi: pitch, ticks: dur, beam: !!(d[r + 3] & 2), acc: d[r + 4] });
        if (pitch !== null) allNotes.push({ midi: pitch, ticks: dur });
      }
      staves.push({ name: nm || ('Rigo ' + (bi + 1)), snm: snm, ev: ev });
      prevEnd = start + cnt * REC;
    });

    var key = inferKey(allNotes);
    var autoKey = { fifths: key.fifths, mode: key.mode };
    if (opts.keyFifths !== undefined && opts.keyFifths !== null && opts.keyFifths !== 'auto') key = { fifths: +opts.keyFifths, mode: opts.keyMode === 'minor' || opts.keyMode === 'major' ? opts.keyMode : key.mode };

    // battute: il tempo (3/4, 4/4...) si ricava dalla durata del brano divisa per il numero di battute
    var total = 0; staves.forEach(function (s) { var t = 0; s.ev.forEach(function (e) { t += e.ticks; }); total = Math.max(total, t); });
    var meter = null;
    if (nBars) {   // accetto solo se il numero di battute torna con la durata (al massimo 1/32 di scarto per battuta)
      var esatta = total / nBars, lung = Math.round(esatta / (Q / 4)) * (Q / 4);
      if (Math.abs(esatta - lung) <= Q / 8) meter = meterFromLength(lung);
    }
    if (!meter) {
      meter = guessMeter(staves, total);
      warn.push('Numero di battute non trovato nel file: il tempo ' + meter.num + '/' + meter.den + ' è dedotto dal ritmo.');
    }
    var meters = [meter];
    var blen = meter.num * Q * 4 / meter.den;
    var nb = Math.max(nBars, Math.ceil(total / blen - 1e-9), 1);
    var barInfo = [];
    for (var bi0 = 0; bi0 < nb && bi0 < 5000; bi0++) barInfo.push({ len: blen, full: true, meter0: meter, meter: null, start: bi0 * blen });

    // tempo: "9d 80 00 01 00 00 00 <bpm> 3f ff ff ff" (semiminima = bpm); la parola (Andante...) è poco prima, se c'è
    var tempo = null;
    var tq0 = findBytes(d, [0x9d, 0x80, 0x00, 0x01, 0x00, 0x00, 0x00, -1, 0x3f, 0xff, 0xff, 0xff]);
    if (tq0 >= 0 && d[tq0 + 7] >= 20 && d[tq0 + 7] <= 300) {
      tempo = { text: null, bpm: d[tq0 + 7] };
      for (var z0 = Math.max(1, tq0 - 160); z0 < tq0; z0++) {
        var L0 = d[z0];
        if (d[z0 - 1] === 0x16 && L0 >= 1 && L0 <= 30 && z0 + 1 + L0 < tq0 && (d[z0 + 1 + L0] & 0xf0) === 0xe0) {
          var w0 = decodeStr(d.subarray(z0 + 1, z0 + 1 + L0));
          if (TEMPO_WORDS.test(w0)) tempo.text = w0;
        }
      }
    }
    for (var z = 0; z < d.length - 12 && !tempo; z++) {
      var Lz = d[z];
      if (Lz >= 4 && Lz <= 30 && d[z - 1] === 0x16 && (d[z + 1 + Lz] & 0xf0) === 0xe0) {
        var s = decodeStr(d.subarray(z + 1, z + 1 + Lz));
        if (TEMPO_WORDS.test(s)) {
          tempo = { text: s, bpm: null };
          var tq = findBytes(d, [0x00, 0x00, 0x9d, 0x80, 0x00, 0x01, 0x00, 0x00, 0x00, -1], z, z + 140);
          if (tq >= 0) tempo.bpm = d[tq + 9];
        }
      }
    }

    var pref = key.fifths < 0 ? -1 : 1;
    var outStaves = staves.map(function (s) {
      var ps = s.ev.filter(function (e) { return e.midi !== null; }).map(function (e) { return e.midi; }).sort(function (a, b) { return a - b; });
      var med = ps.length ? ps[Math.floor(ps.length / 2)] : 64;
      var clef = med < 57 ? 'bass' : 'treble';
      var tenore = /tenor/i.test(s.name) && med >= 45 && med <= 67;   // coro: tenore in chiave di violino con l'8 sotto
      if (tenore) clef = 'treble-8';
      var bars = []; for (var b = 0; b < nb; b++) bars.push({ voices: [[]] });
      var t = 0, bidx = 0;
      s.ev.forEach(function (e) {
        var rem = e.ticks;
        while (rem > 0) {
          while (bidx < nb - 1 && t >= barInfo[bidx].start + barInfo[bidx].len) bidx++;
          var room = barInfo[bidx].start + barInfo[bidx].len - t;
          var seg = Math.min(rem, room > 0 ? room : rem);
          rem -= seg;
          var ev;
          if (e.midi === null) ev = { rest: true, ticks: seg, wticks: seg, full: seg === barInfo[bidx].len };
          else {
            var sp = e.acc === 1 ? midiSpell(e.midi, 1) : (e.acc === 3 ? midiSpell(e.midi, -1) : midiSpell(e.midi, pref));
            ev = { rest: false, ticks: seg, wticks: seg, notes: [{ step: sp.step, alter: sp.alter, octave: sp.octave + (tenore ? 1 : 0), tie: rem > 0 }], beamNext: e.beam && rem === 0 };
          }
          splitWritable(ev).forEach(function (x) { bars[bidx].voices[0].push(x); });
          t += seg;
        }
      });
      return { name: s.name, snm: s.snm, clef: clef, shift: tenore ? 12 : 0, program: programFor(s.name), group: CHOIR.test(s.name) ? 'choir' : null, bars: bars };
    });
    var notes = [];
    if (copyright) notes.push('\u00a9 ' + copyright);
    warn.push('Formato .myr ricostruito da zero: tonalità, chiavi e tempo sono dedotti. Controlla la partitura.');
    var score = { title: title, subtitles: [], composers: [], notes: notes, meter: meters[0], key: key, tempo: tempo, barInfo: barInfo, staves: outStaves };
    return {
      score: score, abc: writeAbc(score, opts), warnings: warn, format: 'myr', autoKey: autoKey,
      summary: { title: title, staves: outStaves.map(function (s) { return s.name; }), bars: nb, meter: meters[0].num + '/' + meters[0].den, key: keyName(key.fifths, key.mode), tempo: tempo },
      debugEvents: staves
    };
  }
  // durate non scrivibili con una sola figura (es. 5 crome) -> note legate
  function splitWritable(ev) {
    var units = ev.ticks / (Q / 8); // trentaduesimi
    if (units !== Math.round(units)) return [ev];
    var ok = [1, 2, 3, 4, 6, 7, 8, 12, 14, 16, 24, 28, 32, 48, 56, 64, 96, 112, 128];
    if (ok.indexOf(units) >= 0) return [ev];
    var res = [], rem = units, sizes = [128, 96, 64, 48, 32, 24, 16, 12, 8, 6, 4, 3, 2, 1];
    while (rem > 0) {
      var sz = 0; for (var i = 0; i < sizes.length; i++) if (sizes[i] <= rem) { sz = sizes[i]; break; }
      rem -= sz;
      var c = JSON.parse(JSON.stringify(ev));
      c.ticks = c.wticks = sz * Q / 8; c.full = false;
      if (!c.rest) { c.notes.forEach(function (n, k) { n.tie = rem > 0 ? true : ev.notes[k].tie; }); c.beamNext = rem > 0 ? false : ev.beamNext; c.lyr = res.length ? null : ev.lyr; c.harm = res.length ? null : ev.harm; }
      res.push(c);
    }
    return res;
  }

  /* ---------------- MuseScore .mscz / .mscx ---------------- */
  function kids(el, tag) { var r = []; if (!el) return r; for (var n = el.firstChild; n; n = n.nextSibling) if (n.nodeType === 1 && (!tag || n.nodeName === tag)) r.push(n); return r; }
  function kid(el, tag) { if (!el) return null; for (var n = el.firstChild; n; n = n.nextSibling) if (n.nodeType === 1 && n.nodeName === tag) return n; return null; }
  function txt(el, tag) { var k = tag ? kid(el, tag) : el; return k ? (k.textContent || '').trim() : null; }
  function desc(el, tag) { return el ? Array.prototype.slice.call(el.getElementsByTagName(tag)) : []; }
  function frac(s) { if (!s) return null; var m = /^\s*(-?\d+)\s*\/\s*(\d+)\s*$/.exec(s); return m ? +m[1] * Q * 4 / +m[2] : null; }
  var DUR = { 'longa': 16, 'breve': 8, 'whole': 4, 'half': 2, 'quarter': 1, 'eighth': 0.5, '16th': 0.25, '32nd': 0.125, '64th': 0.0625, '128th': 0.03125 };
  function plainText(el) {
    if (!el) return '';
    var s = '';
    (function walk(n) {
      for (var c = n.firstChild; c; c = c.nextSibling) {
        if (c.nodeType === 3) s += c.nodeValue;
        else if (c.nodeType === 1) {
          if (c.nodeName === 'sym') { var v = c.textContent; s += /metNoteQuarter/.test(v) ? '♩' : /metNoteHalf/.test(v) ? '𝅗𝅥' : /metNote8th/.test(v) ? '♪' : /metAugmentationDot/.test(v) ? '.' : ''; }
          else walk(c);
        }
      }
    })(el);
    return s.replace(/\s+/g, ' ').trim();
  }
  function harmName(h) {
    var r = desc(h, 'root')[0], nm = desc(h, 'name')[0], base = desc(h, 'base')[0];
    if (!r) return nm ? nm.textContent.trim() : null;
    function nmOf(tpc) { var s = tpcToStep(+tpc); return s.step + (s.alter > 0 ? new Array(s.alter + 1).join('#') : s.alter < 0 ? new Array(-s.alter + 1).join('b') : ''); }
    return nmOf(r.textContent) + (nm ? nm.textContent.trim() : '') + (base ? '/' + nmOf(base.textContent) : '');
  }
  function decoFor(sub) {
    var s = (sub || '').toLowerCase();
    if (/staccatissimo|wedge/.test(s)) return '!wedge!';
    if (/staccato/.test(s)) return '.';
    if (/tenuto/.test(s)) return '!tenuto!';
    if (/marcato/.test(s)) return '!marcato!';
    if (/accent/.test(s)) return '!>!';
    if (/fermata/.test(s)) return '!fermata!';
    if (/trill/.test(s)) return '!trill!';
    if (/turn/.test(s)) return '!turn!';
    if (/mordent/.test(s)) return /inverted|prall/.test(s) ? '!uppermordent!' : '!lowermordent!';
    if (/upbow/.test(s)) return '!upbow!';
    if (/downbow/.test(s)) return '!downbow!';
    return null;
  }
  var DYN = { pppp: 1, ppp: 1, pp: 1, p: 1, mp: 1, mf: 1, f: 1, ff: 1, fff: 1, ffff: 1, sfz: 1, sf: 1, fp: 1, sfp: 1, rfz: 1 };

  function convertMscx(xmlText, opts) {
    opts = opts || {};
    var warn = [];
    var Parser = root.DOMParser || (typeof require === 'function' ? require('@xmldom/xmldom').DOMParser : null);
    var doc = new Parser().parseFromString(xmlText, 'text/xml');
    var ms = doc.documentElement;
    if (!ms || ms.nodeName !== 'museScore') throw new Error('Non è un file MuseScore valido.');
    var version = ms.getAttribute('version') || '';
    if (parseFloat(version) < 2) warn.push('File di MuseScore ' + version + ': versione molto vecchia, la conversione può essere incompleta.');
    var sc = kid(ms, 'Score');
    if (!sc) throw new Error('Il file MuseScore non contiene una partitura.');
    var meta = {};
    kids(sc, 'metaTag').forEach(function (m) { meta[m.getAttribute('name')] = (m.textContent || '').trim(); });

    // parti e righi
    var partStaves = [], idMap = {};
    kids(sc, 'Part').forEach(function (part, pi) {
      var inst = kid(part, 'Instrument');
      var pname = txt(part, 'trackName') || txt(inst, 'longName') || ('Parte ' + (pi + 1));
      var sname = txt(inst, 'shortName') || '';
      var instId = txt(inst, 'instrumentId') || '';
      var ch = inst ? kid(inst, 'Channel') : null, prog = null;
      if (ch) { var pr = kid(ch, 'program'); if (pr) prog = +pr.getAttribute('value'); }
      var sts = kids(part, 'Staff');
      sts.forEach(function (st, si) {
        var grp = st.getElementsByTagName('StaffType')[0];
        var group = grp ? grp.getAttribute('group') : 'pitched';
        var dc = txt(st, 'defaultClef') || (group === 'percussion' ? 'PERC' : null);
        var info = { id: st.getAttribute('id'), part: pi, name: si === 0 ? pname : '', idHint: pname + (si + 1),
          snm: si === 0 ? sname : '', program: prog, voice: /^voice\./.test(instId) || CHOIR.test(pname), group: group, defaultClef: dc,
          linked: !!kid(st, 'linkedTo'), nstaves: sts.length, si: si };
        idMap[info.id] = info; partStaves.push(info);
      });
    });

    // titoli dai VBox del primo rigo
    var title = meta.workTitle || '', subtitles = [], composers = [];
    var staffEls = kids(sc, 'Staff');
    if (!staffEls.length) throw new Error('Nessun rigo trovato nel file MuseScore.');
    kids(staffEls[0], 'VBox').forEach(function (vb) {
      desc(vb, 'Text').forEach(function (t) {
        var st = (txt(t, 'style') || '').toLowerCase(), v = plainText(kid(t, 'text'));
        if (!v) return;
        if (st === 'title') title = v;
        else if (st === 'subtitle') subtitles.push(v);
        else if (st === 'composer') composers.push(v);
        else if (st === 'lyricist' || st === 'poet') composers.push('Testo: ' + v);
      });
    });
    if (!composers.length && meta.composer) composers.push(meta.composer);
    if (meta.lyricist && !composers.some(function (c) { return /^Testo/.test(c); })) composers.push('Testo: ' + meta.lyricist);
    if (meta.arranger) composers.push('Arr.: ' + meta.arranger);

    // lettura delle battute per ogni rigo
    var parsed = [];
    var skipped = 0;
    staffEls.forEach(function (stEl, sIdx) {
      var info = idMap[stEl.getAttribute('id')] || { name: 'Rigo ' + (sIdx + 1), group: 'pitched' };
      if (info.group === 'tablature') { skipped++; parsed.push(null); return; }
      var measures = kids(stEl, 'Measure');
      parsed.push({ info: info, measures: measures.map(function (m) { return readMeasure(m, warn); }) });
    });
    if (skipped) warn.push(skipped + (skipped > 1 ? ' righi di intavolatura saltati' : ' rigo di intavolatura saltato') + ' (le note sono già nel rigo normale).');
    var good = parsed.filter(function (p) { return p; });
    if (!good.length) throw new Error('Nessun rigo con note da convertire.');

    // informazioni globali per battuta (dal primo rigo)
    var nb = 0; good.forEach(function (p) { nb = Math.max(nb, p.measures.length); });
    var barInfo = [], curMeter = null, curKey = null, firstKey = null, firstMeter = null, firstTempo = null;
    for (var b = 0; b < nb; b++) {
      var m0 = good[0].measures[b] || {};
      var bi = { startRepeat: false, endRepeat: 0, volta: null, barline: null, meter: null, key: null, tempo: null };
      good.forEach(function (p) {
        var m = p.measures[b]; if (!m) return;
        if (m.startRepeat) bi.startRepeat = true;
        if (m.endRepeat) bi.endRepeat = m.endRepeat;
        if (m.volta && !bi.volta) bi.volta = m.volta;
        if (m.barline && !bi.barline) bi.barline = m.barline;
        if (m.tempo && !bi.tempo) bi.tempo = m.tempo;
      });
      if (m0.meter) { if (!firstMeter) firstMeter = m0.meter; else if (!curMeter || curMeter.num !== m0.meter.num || curMeter.den !== m0.meter.den) bi.meter = m0.meter; curMeter = m0.meter; }
      if (!curMeter) { curMeter = { num: 4, den: 4 }; firstMeter = curMeter; }
      if (m0.key) { if (firstKey === null) firstKey = m0.key; else if (!curKey || curKey.fifths !== m0.key.fifths) bi.key = m0.key; curKey = m0.key; }
      if (b === 0 && bi.tempo) { firstTempo = bi.tempo; bi.tempo = null; }
      var nominal = curMeter.num * Q * 4 / curMeter.den;
      bi.meter0 = curMeter;
      bi.len = m0.len || nominal;
      bi.full = bi.len === nominal;
      barInfo.push(bi);
    }
    if (firstKey === null) firstKey = { fifths: 0, mode: 'major' };

    // righi in uscita
    var outStaves = [];
    parsed.forEach(function (p) {
      if (!p) return;
      var info = p.info;
      var clef0 = info.defaultClef || 'G';
      if (p.measures[0] && p.measures[0].clefFirst) clef0 = p.measures[0].clefFirst;
      var cs = clefSpec(clef0);
      var shift = cs[1];
      var bars = p.measures.map(function (m, b) {
        var voices = m.voices.map(function (v) { return v.map(function (ev) { return applyShift(ev, shift); }); });
        var bar = { voices: voices };
        var prevM = b > 0 ? p.measures[b - 1] : null;
        var cc = (m.clefChange && b > 0) ? m.clefChange : (prevM && prevM.clefNext ? prevM.clefNext : null);
        if (cc) bar.clef = clefSpec(cc)[0];
        return bar;
      });
      while (bars.length < nb) bars.push({ voices: [[]] });
      balanceSlurs(bars);
      var group = info.voice ? 'choir' : (info.nstaves > 1 ? 'brace' + info.part : null);
      outStaves.push({ name: info.name, idHint: info.idHint, snm: info.snm, clef: cs[0], shift: shift, program: info.program, group: group, bars: bars });
    });
    if (outStaves.filter(function (s) { return s.group === 'choir'; }).length < 2) outStaves.forEach(function (s) { if (s.group === 'choir') s.group = null; });

    var score = { title: title, subtitles: subtitles, composers: composers, notes: [], meter: firstMeter, key: firstKey, tempo: firstTempo, barInfo: barInfo, staves: outStaves };
    var hasTrans = desc(sc, 'transposeChromatic').some(function (t) { return +t.textContent !== 0; });
    if (hasTrans) warn.push('C\'è almeno uno strumento traspositore: le note sono scritte in suono reale.');
    return {
      score: score, abc: writeAbc(score, opts), warnings: warn, format: 'mscz',
      summary: { title: title, staves: outStaves.map(function (s) { return s.name; }).filter(function (n) { return n; }), bars: nb, meter: firstMeter.num + '/' + firstMeter.den, key: keyName(firstKey.fifths, firstKey.mode), tempo: firstTempo }
    };
  }
  function applyShift(ev, shift) {
    if (!shift) return ev;
    if (ev.notes) ev.notes.forEach(function (n) { n.octave += shift / 12; });
    if (ev.grace) ev.grace.forEach(function (g) { applyShift(g, shift); });
    return ev;
  }
  function readMeasure(m, warn) {
    var res = { len: frac(m.getAttribute('len')), startRepeat: !!kid(m, 'startRepeat'), endRepeat: 0, voices: [], volta: null, barline: null, meter: null, key: null, tempo: null, clefFirst: null, clefChange: null };
    var er = kid(m, 'endRepeat'); if (er) res.endRepeat = +(er.textContent || 2) || 2;
    var vEls = kids(m, 'voice');
    if (!vEls.length) {
      // MuseScore 2: eventi diretti nella battuta, voce da <track>
      var byV = {};
      kids(m).forEach(function (e) { var tr = +(txt(e, 'track') || 0); var v = tr % 4; (byV[v] = byV[v] || []).push(e); });
      vEls = Object.keys(byV).sort().map(function (k) { return { ms2: byV[k] }; });
    }
    vEls.forEach(function (v, vi) { res.voices.push(readVoice(v.ms2 || kids(v), res, vi, warn)); });
    if (!res.voices.length) res.voices.push([]);
    return res;
  }
  function readVoice(els, res, vi, warn) {
    var evs = [], t = 0, tupStack = [], tupDefs = {}, pendingDeco = [], pendingAnnot = [], pendingHarm = null, pendingGrace = [], slurStart = 0, slurEndPending = 0;
    var groups = {};
    var gid = 0;
    els.forEach(function (e) {
      var tag = e.nodeName;
      if (tag === 'TimeSig') { res.meter = { num: +txt(e, 'sigN') || 4, den: +txt(e, 'sigD') || 4 }; }
      else if (tag === 'KeySig') {
        var acc = txt(e, 'concertKey'); if (acc === null) acc = txt(e, 'accidental'); if (acc === null) acc = txt(e, 'key');
        var mode = txt(e, 'mode');
        if (vi === 0 || !res.key) res.key = { fifths: +(acc || 0), mode: mode === 'minor' ? 'minor' : 'major' };
      }
      else if (tag === 'Clef') {
        var ct = txt(e, 'concertClefType') || txt(e, 'subtype') || txt(e, 'clefType');
        if (ct) {
          if (!evs.length) { if (!res.clefFirst) res.clefFirst = ct; res.clefChange = ct; }
          else if (res.len === null || t >= (res.len || 0) || res.lenNominalEnd) res.clefNext = ct;
          else res.clefChange = ct;
        }
      }
      else if (tag === 'Tempo') {
        var tv = parseFloat(txt(e, 'tempo')); var tx = plainText(kid(e, 'text'));
        var word = tx.replace(/[♩♪𝅗𝅥.]?\s*=\s*\d+.*$/, '').replace(/[♩♪𝅗𝅥]/g, '').trim();
        if (!res.tempo) res.tempo = { text: word || null, bpm: tv ? Math.round(tv * 60 * 100) / 100 : null };
      }
      else if (tag === 'Dynamic') { var sub = txt(e, 'subtype'); if (sub && DYN[sub]) pendingDeco.push('!' + sub + '!'); }
      else if (tag === 'Fermata') { pendingDeco.push('!fermata!'); }
      else if (tag === 'StaffText' || tag === 'SystemText' || tag === 'Expression' || tag === 'RehearsalMark') { var st = plainText(kid(e, 'text')); if (st) pendingAnnot.push(st); }
      else if (tag === 'Marker') {
        var lab = (txt(e, 'label') || txt(e, 'subtype') || '').toLowerCase();
        if (/segno/.test(lab)) pendingDeco.push('!segno!'); else if (/coda/.test(lab) && !/to/.test(lab)) pendingDeco.push('!coda!');
        else { var mt = plainText(kid(e, 'text')) || txt(e, 'subtype'); if (mt) pendingAnnot.push(mt.replace(/^fine$/i, 'Fine')); }
      }
      else if (tag === 'Jump') { var jt = plainText(kid(e, 'text')) || 'D.C.'; pendingAnnot.push(jt); }
      else if (tag === 'Harmony') { pendingHarm = harmName(e); }
      else if (tag === 'BarLine') {
        var bt = txt(e, 'subtype') || '';
        if (/double/.test(bt)) res.barline = 'double'; else if (/end/.test(bt) && !/repeat/.test(bt)) res.barline = 'end';
      }
      else if (tag === 'Spanner') {
        var type = e.getAttribute('type');
        if (type === 'Volta' && kid(e, 'Volta')) {
          var vo = kid(e, 'Volta');
          var lbl = plainText(kid(vo, 'beginText')) || txt(vo, 'endings') || '1';
          lbl = lbl.replace(/[^0-9,\-]/g, '').replace(/^,|,$/g, '') || '1';
          res.volta = lbl;
        }
        if (type === 'Slur') { if (kid(e, 'Slur') && kid(e, 'next')) slurStart++; else if (kid(e, 'prev')) slurEndPending++; }
      }
      else if (tag === 'Tuplet') {
        var tid = e.getAttribute('id');
        var def = { p: +txt(e, 'actualNotes') || 3, q: +txt(e, 'normalNotes') || 2, id: 'g' + (gid++) };
        if (tid !== null && tid !== '' && txt(e, 'actualNotes') && !kid(e, 'endTuplet')) tupDefs[tid] = def;
        tupStack.push(def);
      }
      else if (tag === 'endTuplet') { tupStack.pop(); }
      else if (tag === 'location') {
        var fr = frac(txt(kid(e, 'fractions')) || txt(e, 'fractions'));
        if (fr && fr > 0) { evs.push({ rest: true, invisible: true, ticks: fr, wticks: fr }); t += fr; }
        else if (fr && fr < 0) warn.push('Spostamenti all\'indietro dentro una battuta non sono supportati: controlla le voci multiple.');
      }
      else if (tag === 'Chord' || tag === 'Rest') {
        var dt = txt(e, 'durationType') || 'quarter';
        var w;
        if (dt === 'measure') w = frac(txt(e, 'duration')) || res.len || null;
        else w = (DUR[dt] || 1) * Q;
        var dots = +(txt(e, 'dots') || 0), add = w || 0;
        for (var k = 0; k < dots; k++) { add /= 2; w += add; }
        // terzine: MuseScore 3/4 (fra Tuplet e endTuplet) o 2 (riferimento per id)
        var tref = txt(e, 'Tuplet'), tups = tupStack.slice();
        if (tref !== null && tupDefs[tref]) tups = [tupDefs[tref]];
        var ratio = 1; tups.forEach(function (tp) { ratio *= tp.q / tp.p; });
        var isGrace = false;
        if (tag === 'Chord') kids(e).forEach(function (c) { if (/^(acciaccatura|appoggiatura|grace4|grace8after|grace16|grace16after|grace32|grace32after)$/.test(c.nodeName)) isGrace = true; });
        var ev = { rest: tag === 'Rest', ticks: w === null ? null : Math.round(w * ratio), wticks: w, full: dt === 'measure', decos: [], annots: [] };
        if (txt(e, 'visible') === '0') ev.invisible = true;
        if (tag === 'Chord') {
          ev.notes = kids(e, 'Note').map(function (n) {
            var pitch = +txt(n, 'pitch'), tpc = txt(n, 'tpc');
            var sp = tpc !== null ? tpcToStep(+tpc) : midiSpell(pitch, 1);
            var tie = false;
            kids(n, 'Spanner').forEach(function (s) { if (s.getAttribute('type') === 'Tie' && kid(s, 'next')) tie = true; });
            if (kid(n, 'Tie')) tie = true;
            return { step: sp.step, alter: sp.alter, octave: Math.floor((pitch - sp.alter) / 12) - 1, tie: tie, midi: pitch };
          }).sort(function (a, b) { return a.midi - b.midi; });
          kids(e, 'Spanner').forEach(function (sp) {
            if (sp.getAttribute('type') !== 'Slur') return;
            if (kid(sp, 'next')) ev.slurStart = (ev.slurStart || 0) + 1;
            else if (kid(sp, 'prev')) ev.slurEnd = (ev.slurEnd || 0) + 1;
          });
          if (kid(e, 'staffMove') && +txt(e, 'staffMove') !== 0 && !res.crossWarned) { res.crossWarned = true; warn.push('Alcune note sono scritte su un altro rigo (passaggio fra le due mani): nell\'ABC restano nel loro rigo di origine.'); }
          kids(e, 'Articulation').forEach(function (a) { var dd = decoFor(txt(a, 'subtype')); if (dd) ev.decos.push(dd); });
          kids(e, 'Ornament').forEach(function (a) { var dd = decoFor(txt(a, 'subtype')); if (dd) ev.decos.push(dd); });
          var lyr = {};
          kids(e, 'Lyrics').forEach(function (l) { var no = +(txt(l, 'no') || 0); lyr[no] = [txt(l, 'syllabic') || 'single', plainText(kid(l, 'text'))]; });
          if (Object.keys(lyr).length) ev.lyr = lyr;
        }
        if (isGrace) { ev.ticks = 0; pendingGrace.push(ev); return; }
        if (ev.ticks === null) { ev.ticks = res.len || Q * 4; ev.wticks = ev.ticks; }
        if (tups.length) {
          var top = tups[0];
          if (!groups[top.id]) { groups[top.id] = { p: top.p, q: top.q, r: 0, first: ev }; }
          groups[top.id].r++;
          ev.tup = { id: top.id };
          if (tups.length > 1) warn.push('Terzine annidate: semplificate.');
        }
        if (pendingDeco.length) { ev.decos = pendingDeco.concat(ev.decos); pendingDeco = []; }
        if (pendingAnnot.length) { ev.annots = pendingAnnot; pendingAnnot = []; }
        if (pendingHarm) { ev.harm = pendingHarm; pendingHarm = null; }
        if (pendingGrace.length && !ev.rest) { ev.grace = pendingGrace; pendingGrace = []; }
        if (slurStart && !ev.rest) { ev.slurStart = (ev.slurStart || 0) + slurStart; slurStart = 0; }
        if (slurEndPending && !ev.rest) { ev.slurEnd = (ev.slurEnd || 0) + slurEndPending; slurEndPending = 0; }
        evs.push(ev); t += ev.ticks;
      }
    });
    if (slurStart && evs.length) { /* legatura che parte dopo l'ultima nota: ignorata */ }
    evs.forEach(function (ev) {
      if (ev.tup) { var g = groups[ev.tup.id]; ev.tup = { p: g.p, q: g.q, r: g.r, first: g.first === ev }; }
    });
    return evs;
  }

  // bilancia le legature di portamento lungo tutto il rigo, voce per voce (evita parentesi spaiate)
  function balanceSlurs(bars) {
    var nv = 0; bars.forEach(function (b) { nv = Math.max(nv, b.voices.length); });
    for (var v = 0; v < nv; v++) {
      var evs = [];
      bars.forEach(function (b) { (b.voices[v] || []).forEach(function (ev) { evs.push(ev); }); });
      var open = 0;
      evs.forEach(function (ev) { if (ev.slurStart) open += ev.slurStart; if (ev.slurEnd) { if (ev.slurEnd > open) ev.slurEnd = open; open -= ev.slurEnd; } });
      for (var i = evs.length - 1; i >= 0 && open > 0; i--) if (evs[i].slurStart) { var r = Math.min(open, evs[i].slurStart); evs[i].slurStart -= r; open -= r; }
    }
  }

  function unzipMscz(bytes) {
    var ff = root.fflate || (typeof require === 'function' ? require('fflate') : null);
    if (!ff) throw new Error('Libreria per i file compressi non disponibile.');
    var files = ff.unzipSync(bytes);
    var names = Object.keys(files);
    var cont = files['META-INF/container.xml'], target = null;
    if (cont) { var m = /full-path="([^"]+\.mscx)"/.exec(ff.strFromU8(cont)); if (m && files[m[1]]) target = m[1]; }
    if (!target) target = names.filter(function (n) { return /\.mscx$/i.test(n) && !/\//.test(n); })[0] || names.filter(function (n) { return /\.mscx$/i.test(n); })[0];
    if (!target) throw new Error('Nel file .mscz non c\'è una partitura .mscx.');
    return ff.strFromU8(files[target]);
  }

  function convert(name, bytes, opts) {
    var ext = (/\.([a-z0-9]+)$/i.exec(name || '') || [])[1];
    ext = ext ? ext.toLowerCase() : '';
    var head = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
    if (head === 'SOLF' || ext === 'myr') return convertMyr(bytes, opts);
    if (head.slice(0, 2) === 'PK' || ext === 'mscz') return convertMscx(unzipMscz(bytes), opts);
    if (ext === 'mscx' || /^\s*<\?xml|^\s*<museScore/.test(utf8(bytes.subarray(0, 200)))) return convertMscx(utf8(bytes), opts);
    throw new Error('Formato non riconosciuto: uso .mscz, .mscx (MuseScore) oppure .myr (Harmony Assistant).');
  }
  function utf8(b) {
    if (typeof TextDecoder !== 'undefined') return new TextDecoder('utf-8').decode(b);
    if (root.fflate && root.fflate.strFromU8) return root.fflate.strFromU8(b);
    return Buffer.from(b).toString('utf8');
  }

  var api = { convert: convert, convertMyr: convertMyr, convertMscx: convertMscx, writeAbc: writeAbc, lzwUnpack: lzwUnpack, inferKey: inferKey, keyName: keyName };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.AbcConv = api;
})(typeof window !== 'undefined' ? window : this);
