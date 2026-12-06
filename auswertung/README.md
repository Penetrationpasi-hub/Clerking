# Ausbildungsmarkt Region Stuttgart - Auswertung

Stand: **2026-12-06** · automatisch erzeugt von `scripts/auswertung.py` aus `daten/betriebe.json`
und `daten/laeufe.jsonl`. Nur Betriebe in Baden-Württemberg (Region Stuttgart).

## Auf einen Blick

| Kennzahl | Wert |
|---|---:|
| Betriebe im Bestand | 4.209 |
| davon mit aktueller Anzeige | 3.443 |
| davon **ohne aktuelle Anzeige** (Initiativbewerbung) | 766 |
| aktive Angebote (Betrieb × Beruf) | 5.505 |
| verschiedene Berufe mit aktiver Anzeige | 325 |
| Angebote mit Beginn schon erreicht (sofort/Restplätze) | 484 |
| Angebote für Beginn 2027 | 5.000 |
| Betriebe mit Anzeige: 2026-09-28 → 2026-12-06 | 2.771 → 3.443 (+672) |

## Zu- und Abgänge der letzten vollen Wochen

| Woche ab | neu ausgeschrieben | verschwunden | Saldo |
|---|---:|---:|---:|
| 02.11.2026 (KW 45) | 259 | 120 | +139 |
| 09.11.2026 (KW 46) | 161 | 110 | +51 |
| 16.11.2026 (KW 47) | 948 | 724 | +224 |
| 23.11.2026 (KW 48) | 123 | 135 | -12 |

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
