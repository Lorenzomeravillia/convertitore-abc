# Audio su iPhone: perché questa pagina non usa Web Audio

Nota per chi sviluppa. Racconta un difetto di iPhone che rende mute le web app, cosa era già stato provato, la
strada scelta qui e come riusarla in un'altra app.

## Il problema

Su iPhone una web app può restare **muta**: nel browser va, aperta dalla schermata Home molto spesso no, e una volta
muta resta muta anche dopo averla chiusa e riaperta. A volte torna solo riavviando il telefono.

Il suono, nelle web app, di solito passa da **Web Audio** (`AudioContext`): è lo strumento fatto apposta per
sintetizzatori, campioni e tempi precisi. Il difetto sta lì.

## Cosa era già stato scoperto

Il percorso è nei messaggi dei commit di
[HarmonyArchitect-Web](https://github.com/Lorenzomeravillia/HarmonyArchitect-Web), da luglio a ottobre 2026.
In breve:

| Quando | Cosa è emerso |
|---|---|
| 7 luglio | La firma del guasto: ogni `AudioContext` nasce `suspended` e non cambia più stato, nemmeno dentro un tocco. Nessun evento `statechange`. `navigator.audioSession` c'è ma è incompleta. **Un elemento `<audio>` invece suona.** Da JavaScript non si sblocca: serve riavviare il telefono. |
| 7 luglio | La causa che lo scatena: **chiudere a forza l'app mentre il suono è attivo**. Da quel momento è muto tutto Web Audio, su tutto il telefono. |
| 18-23 settembre | Rilasciare il suono quando l'app va in secondo piano (subito, dopo 2,5 secondi, a `pagehide`) non basta: riavvio, funziona, chiusura a forza, di nuovo muto. |
| 23 settembre | Ripiego su elementi `<audio>`: l'unica cosa che ha suonato **in tutte le registrazioni fatte sul telefono**, anche quando nessun `AudioContext` ripartiva. |
| 23 settembre | Strada alternativa avviata: app vera per iPhone (Capacitor, con il motore audio di sistema, fuori dal browser). Lasciata per la complessità: Mac, Xcode, account sviluppatore, pubblicazione. |
| 26 settembre | Dopo circa due minuti in secondo piano non riparte nemmeno creando un `AudioContext` nuovo dentro il tocco. |
| 29-31 ottobre | Nelle app con microfono (Sirena, Rullo, Canta con Lu) lo stesso guasto lascia la pagina "sorda e muta". |

Provati senza successo, in quel percorso: `navigator.audioSession.type = 'playback'`, un `<audio>` muto in ciclo
per tenere viva la sessione, il "rito" del buffer silenzioso nel primo tocco, un contesto nuovo dentro il tocco,
un tetto al numero di contesti, un guardiano che riprova, il rilascio della sessione in secondo piano.

## Cosa si trova in rete (dicembre 2026)

Il difetto è noto e, per quanto si trova, **non ha una correzione confermata su un telefono vero**.

- [ACE-Music, segnalazione 147](https://github.com/ACE-Music/ACE-Music-V1-Flash/issues/147): su iPhone, anche come
  app dalla schermata Home, un suono in un elemento `<audio>` si sente mentre i suoni di `AudioContext` tacciono.
  È la stessa cosa vista nelle nostre registrazioni.
- [moku-labs/game, modifica 169](https://github.com/moku-labs/game/pull/169): l'ipotesi è che iPhone tenga a memoria
  una sessione audio "attiva" che non lo è più. Rimedio proposto: mettere `navigator.audioSession.type` su `'auto'`,
  chiudere il vecchio contesto, rimettere il tipo, creare un contesto nuovo. Non risulta provato su larga scala.
- Altre segnalazioni dello stesso genere:
  [tc-mobile 106](https://github.com/unfoldingWord/tc-mobile/issues/106),
  [intempo 121](https://github.com/WilltheRanger/intempo/pull/121),
  [holo-desk 253](https://github.com/shooter-git/holo-desk/issues/253),
  [coffee-shop-tycoon-3d 90](https://github.com/quangphung218/coffee-shop-tycoon-3d/issues/90).
  Consigli ricorrenti: trattare come "da riprendere" ogni stato diverso da `running` (anche `interrupted`) e non
  fidarsi della promessa di `resume()`, che può non concludersi mai.
- Segnalazioni nel registro di WebKit citate da queste pagine (non lette direttamente: da qui il sito non è
  raggiungibile): [291892](https://bugs.webkit.org/show_bug.cgi?id=291892) Web Audio nelle app della schermata Home
  funziona solo al primo avvio; [273511](https://bugs.webkit.org/show_bug.cgi?id=273511) contesto fermo su
  `interrupted`; [281566](https://bugs.webkit.org/show_bug.cgi?id=281566) `resume()` che non risponde;
  [261554](https://bugs.webkit.org/show_bug.cgi?id=261554) (corretta intorno a iOS 17.5).
- Sul silenzioso e sugli elementi `<audio>`: [adactio.com](https://adactio.com/journal/19929),
  [nattog.dev](https://nattog.dev/blog/web-audio-ios-unmute).

## La scelta: "suono a file"

Invece di riparare Web Audio, **non lo si usa**. In questa pagina non viene mai creato un `AudioContext`.

1. La pagina **calcola il suono da sola**, in JavaScript: da un elenco di note produce un file WAV in memoria
   (16 bit, mono, 22050 Hz).
2. Il file viene dato a un normale elemento **`<audio>`**, lo stesso che suonerebbe una canzone.
3. Il file si prepara **in anticipo**, poco dopo ogni disegno dello spartito: al tocco su Ascolta, `play()` parte
   subito, dentro il tocco, come iPhone vuole.
4. Se al tocco il file non è ancora pronto, dentro il tocco parte un istante di **silenzio** sullo stesso elemento:
   iPhone ricorda che quell'elemento ha il permesso di suonare, e il file vero parte appena pronto. Se iPhone rifiuta
   lo stesso, la pagina dice "Tocca di nuovo Ascolta": a quel punto il file è pronto e parte nel tocco.
5. Quando la pagina va in secondo piano il suono si ferma e la sorgente viene tolta: il telefono non resta con una
   sessione audio aperta.

Tutto questo sta in [`lib/suono-file.js`](../lib/suono-file.js): un file solo, senza dipendenze, scritto per
funzionare anche sui telefoni vecchi.

In più, un elemento `<audio>` di norma **suona anche con il silenzioso inserito**, cosa che Web Audio non fa.

## Cosa è verificato e cosa no

Verificato qui, con le prove automatiche e su telefoni simulati (iPhone SE, iPhone 13, computer):

- il file è un WAV valido; le note sono all'altezza giusta (scarto massimo 0,9 centesimi di semitono su 6 note di
  prova); livello massimo 0,85, nessuna distorsione anche con quattro voci forti;
- con il file pronto c'è un solo `play()`, dentro il tocco; con il file non pronto parte il silenzio nel tocco e poi
  il file vero;
- le note si accendono sullo spartito nel loro tempo, entro 90 millesimi di secondo;
- fine del brano, Ferma, modifica del testo, app in secondo piano: il suono si ferma e la sorgente viene tolta;
- se l'indirizzo del file non funziona, la stessa musica parte per un'altra strada (indirizzo `data:`);
- non viene mai creato un `AudioContext`.

**Non verificato**: il comportamento su un iPhone vero, nel browser e come app dalla schermata Home, e in particolare
quando il telefono è già nello stato "muto". Qui c'è solo Chromium. La base è l'osservazione delle registrazioni
fatte sul telefono (l'elemento `<audio>` ha sempre suonato), non una prova diretta di questo codice.

## La prova sul telefono

[`prova-audio.html`](../prova-audio.html) (collegamento "Prova audio" in fondo alla pagina) fa sentire cinque suoni
brevi e chiede ogni volta se si sono sentiti:

1. file audio (il modo nuovo);
2. file audio passato come indirizzo `data:`;
3. file audio che parte quasi un secondo dopo il tocco (la strada del punto 4 qui sopra);
4. Web Audio (il modo vecchio);
5. Web Audio dopo aver "rinnovato" la sessione, come proposto in rete.

Alla fine c'è un testo da copiare, con gli stati di Web Audio letti durante le prove. Va fatta **due volte**: da
Safari e dall'icona sulla schermata Home (la pagina, aggiunta alla schermata Home, si apre come app). Il momento più
utile è quando un'altra app è appena rimasta muta.

## Riusarlo in un'altra app

Basta copiare `lib/suono-file.js`.

```html
<script src="suono-file.js"></script>
<script>
  var lettore = null, pronto = null;

  // appena si sa cosa suonare (non dentro il tocco): prepara il file
  var note = [
    { t: 0.0, d: 0.5, p: 60, v: 90, prog: 0 },    // t: inizio in secondi, d: durata, p: nota MIDI,
    { t: 0.5, d: 0.5, p: 64, v: 90, prog: 0 },    // v: volume 1-127, prog: strumento General MIDI
    { t: 1.0, d: 1.0, p: 67, v: 90, prog: 0 }
  ];
  SuonoFile.rendi(note, { tracce: 1 }, function (audio) { pronto = audio; });

  // nel tocco
  bottone.addEventListener('click', function () {
    if (!lettore) lettore = new SuonoFile.Lettore({ app: 'La mia app' });
    if (!pronto) { lettore.prepara(); return; }           // non ancora pronto: silenzio nel tocco, poi suona() appena c'è
    lettore.suona(pronto, {
      inizio: function () { /* è partito davvero */ },
      fine: function (esito) { /* 'finito', 'interrotto', 'gesto' (serve un altro tocco), 'errore' */ }
    });
  });

  // in secondo piano: fermare sempre
  document.addEventListener('visibilitychange', function () { if (document.hidden && lettore) lettore.ferma(); });
</script>
```

`lettore.tempo()` dà i secondi trascorsi nel file: serve per tenere a tempo ciò che si vede (nota evidenziata,
cursore). La prima nota è a `audio.attesa` secondi dall'inizio (0,15).

Per quali app va bene:

| Tipo di app | Va bene? |
|---|---|
| Ascolto di qualcosa di già noto: spartiti, esempi, accordi e intervalli da riconoscere, dettati, basi, tappeti armonici, metronomo | Sì. Il suono si calcola prima e si suona come file. È il caso di quasi tutte le nostre app. |
| Suono che risponde subito al dito: tastiere, pad di batteria | In parte. Un file per ogni suono, preparato prima, e un elemento `<audio>` per voce. Il ritardo è più alto che con Web Audio. |
| Microfono: riconoscere la nota cantata | No. Per leggere il microfono serve Web Audio. Lì restano le attenzioni già trovate (sessione impostata prima del contesto, un contesto solo per visita, rilascio in secondo piano) e, da provare, il rimedio della sessione rinnovata. |

## Limiti

- Il suono è sintetico (onda triangolare con un po' di ottava): serve a controllare le note, non a un ascolto
  realistico. Per un timbro vero si possono sommare campioni registrati al posto dell'onda, sempre in un file.
- Un minuto di musica occupa circa 2,6 MB di memoria. Oltre gli 8 minuti la qualità si dimezza da sola per non
  pesare sui telefoni vecchi.
- Il calcolo richiede tempo: sul computer di prova circa mezzo secondo, dal tocco al suono, per quasi 4 minuti di
  musica a più voci; su un telefono vecchio di più. Per questo si prepara in anticipo.
- Tra il tocco e la prima nota passano almeno 0,15 secondi (il silenzio all'inizio del file), più il tempo che il
  telefono impiega a far partire il file: va bene per ascoltare, non per suonare dal vivo.
