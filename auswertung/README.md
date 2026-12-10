# Ausbildungsmarkt Region Stuttgart - Auswertung

Stand: **2026-12-10** · automatisch erzeugt von `scripts/auswertung.py` aus `daten/betriebe.json`
und `daten/laeufe.jsonl`. Nur Betriebe in Baden-Württemberg (Region Stuttgart).

## Auf einen Blick

| Kennzahl | Wert |
|---|---:|
| Betriebe im Bestand | 4.282 |
| davon mit aktueller Anzeige | 3.481 |
| davon **ohne aktuelle Anzeige** (Initiativbewerbung) | 801 |
| aktive Angebote (Betrieb × Beruf) | 5.563 |
| verschiedene Berufe mit aktiver Anzeige | 327 |
| Angebote mit Beginn schon erreicht (sofort/Restplätze) | 468 |
| Angebote für Beginn 2027 | 5.076 |
| Betriebe mit Anzeige: 2026-09-28 → 2026-12-10 | 2.771 → 3.481 (+710) |

## Zu- und Abgänge der letzten vollen Wochen

| Woche ab | neu ausgeschrieben | verschwunden | Saldo |
|---|---:|---:|---:|
| 09.11.2026 (KW 46) | 161 | 108 | +53 |
| 16.11.2026 (KW 47) | 948 | 720 | +228 |
| 23.11.2026 (KW 48) | 123 | 129 | -6 |
| 30.11.2026 (KW 49) | 136 | 107 | +29 |

## Grafiken

![Verlauf](markt-verlauf.png)

![Zu- und Abgänge](zu-und-abgaenge.png)

![Top-Berufe](top-berufe.png)

![Trend](trend-berufe.png)

![Ausbildungsbeginn](ausbildungsbeginn.png)

![Orte](top-orte.png)

## Lesehilfe

- **Angebot** = ein Betrieb mit einem Ausbildungsberuf. Mehrere Anzeigen desselben Betriebs
  für denselben Beruf zählen einmal - das misst die Breite des Marktes, nicht die Zahl der Plätze.
- **Aktiv** = beim letzten Sammellauf noch in der BA-Jobsuche zu finden.
- **Verschwunden** heißt: seit dem Tag nicht mehr gesehen. Meist besetzt oder zurückgezogen -
  die BA sagt nicht, welches von beiden.
- Wochenwerte beginnen am 28.09.2026; davor hat sich der Bestand erst aufgebaut.
- `gefundeneStellen` in `laeufe.jsonl` zählt Treffer je Ort - die Umkreise überlappen, eine
  Anzeige kann also mehrfach darin stecken. Für Trends `aktiveBetriebe`/`aktiveAngebote` nehmen.
