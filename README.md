# HPT S.r.l. — Sito web

Sito one-page di HPT S.r.l., che si occupa di compravendita e noleggio auto a Teramo.
È statico: HTML, CSS e JavaScript, senza dipendenze esterne né passaggi di build.

## Sezioni (dall'alto verso il basso)

1. **Home**: animazione del video comandata dal movimento, che va solo in avanti e a fine corsa ricomincia con una dissolvenza. Lo scroll della pagina non la fa avanzare.
   - Su computer la fa avanzare qualsiasi movimento del mouse sopra di essa (su, giù, destra, sinistra).
   - Su telefono è a schermo intero e la fa avanzare solo lo scorrimento orizzontale del dito; quello verticale scorre la pagina.
   - Sulla Home c'è il pulsante "Visita il concessionario".
   - Su computer, passando il mouse sul testo compare una lente di vetro (effetto "glass") che lo ingrandisce.
2. **Servizi**: compravendita, noleggio a breve termine e noleggio a lungo termine.
3. **Chi siamo**: presentazione dell'azienda.
4. **Visita il concessionario**: per ora mostra "Arriverà presto".
5. **Contatti**: "Chiama ora" (`tel:`) e WhatsApp (`wa.me`) al numero 350 529 4677.
6. **Dove ci troviamo + Orari**: link diretto a Google Maps, mappa caricata solo su richiesta e orari con lo stato "aperto/chiuso" in tempo reale (ora di Roma).

## Struttura

```
index.html
assets/
  css/style.css
  js/main.js
  frames/      121 fotogrammi WebP estratti dal video (animazione della Home)
  img/         immagini (ai-*.webp = generate con AI, hpt-veicoli.webp = foto reale)
  fonts/       Archivo e Inter, ospitati in locale
```

## Vedere il sito in locale

```bash
python3 -m http.server 8000
# poi apri http://localhost:8000
```

## Pubblicazione

Basta un qualsiasi hosting statico, per esempio GitHub Pages, Netlify o Vercel.
Su GitHub Pages: *Settings → Pages → Deploy from a branch* e scegli il branch e la cartella root.

## Da completare

- **P.IVA e ragione sociale nel footer.** Per legge vanno indicate sul sito aziendale; inseriscile in `index.html`, nel `footer__bottom`.
- **Immagini AI.** Sono illustrative e nel sito sono segnalate con l'etichetta "Immagine AI". Puoi sostituirle con foto reali del concessionario.
