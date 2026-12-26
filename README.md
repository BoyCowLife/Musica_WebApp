# Musica WebApp

Scale, intervalli, accordi II-V-I, metronomo e giochi in una sola app. HTML, CSS e JavaScript puro: nessuna installazione.

| Sezione | Contenuto |
|---|---|
| Suona | Gradi della scala con microfono (PC e iPhone) o MIDI (PC, e iPhone con un browser che supporta il MIDI) |
| Metronomo | Scale casuali, manuale o automatico |
| Accordi | II-V-I maggiore, minore, misto; trova il V o il I |
| Intervalli | Nella scala, tra due note, alterati |
| Scale | Gradi, alterazioni in chiave, riconoscimento sul piano |
| Giochi | Scale Spider e Scale Master |

## Pubblicare su GitHub Pages
1. Carica tutti i file nella radice di un repository.
2. Settings > Pages > Deploy from a branch > `main` / root.
3. Apri l'indirizzo **https** indicato: il microfono richiede https.

Su iPhone: apri in Safari, Condividi > Aggiungi alla schermata Home.
Per usare una tastiera MIDI su iPhone apri l'app in un browser con il Web MIDI, per esempio MIDIWeb Browser: Safari non lo supporta.
Sul PC usa Chrome o Edge. Per provarla in locale: `python -m http.server 8000`, poi http://localhost:8000

## File
- `music.js` teoria musicale (scale, intervalli, accordi, nomi delle note)
- `core.js` preferenze, piano, motore dei quiz
- `trainer.js` microfono, MIDI, voce, calibrazione
- `sections.js` metronomo, accordi, intervalli, scale
- `games.js` giochi
- `sw.js` uso offline
