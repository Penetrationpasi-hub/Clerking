# Ausbildungsbetriebe

Sammelt ausbildende Betriebe der Region Stuttgart (alle 6 Landkreise: Stadt
Stuttgart, Böblingen, Esslingen, Göppingen, Ludwigsburg, Rems-Murr-Kreis) und
baut daraus einen Bestand, der über die Saison wächst.

**Der Kern in einem Satz:** Die BA-Jobsuche zeigt immer nur den aktuellen
Stand — wer sie täglich abfragt und jeden Arbeitgeber mit Beruf und Ort
wegschreibt, hat nach einer Saison die Liste, die es nirgends zu kaufen gibt:
alle Betriebe der Region, die ausbilden, auch die, bei denen heute nichts
offen ist.

Genau diese Betriebe sind für Initiativbewerbungen die interessanten. Eine
offene Anzeige hat 40 Mitbewerber. Ein Betrieb, der letztes Jahr ausgebildet
hat und dieses Jahr noch nichts ausgeschrieben hat, hat null.

## Schnellstart

Keine Abhängigkeiten, kein `npm install` — nur Node 20 oder neuer.

```bash
node src/sammeln.mjs --trocken   # Probelauf, schreibt nichts
node src/sammeln.mjs             # echter Sammellauf
npm run web                      # Liste im Browser ansehen
npm test                         # 63 Tests
```

Für die Auswertung (Grafiken, Kurzbericht) zusätzlich Python 3 mit
`matplotlib`:

```bash
pip install matplotlib openpyxl
python3 scripts/auswertung.py    # schreibt auswertung/ und daten/angebote.csv
```

## Die Übersicht ansehen

GitHub zeigt eine CSV mit über 2000 Zeilen nur noch als rohen Text an, nicht
mehr als hübsche Tabelle — das sieht auf dem Handy wie kaputte Daten aus, ist
aber nur die Vorschau-Grenze der Weboberfläche.

Die eigentliche Übersicht ist **`daten/Ausbildungsbetriebe.xlsx`**: fertig
formatiert, mit Autofilter, fixierter Kopfzeile und gelb markierten Betrieben
ohne aktuelle Anzeige (das ist die Gruppe für Initiativbewerbungen). Sie wird
bei jedem täglichen Sammellauf automatisch neu erzeugt.

So kommt sie aufs Handy:
1. Die Datei im Repository öffnen: `daten/Ausbildungsbetriebe.xlsx`
2. Oben rechts auf die drei Punkte (`⋯`) tippen → **„Download raw file"**
3. In Excel, Google Sheets oder Numbers öffnen

Oder direkt herunterladen über:
```
https://github.com/Penetrationpasi-hub/Clerking/raw/main/daten/Ausbildungsbetriebe.xlsx
```

Von Hand neu erzeugen (z. B. nach einem Kammer-Import):
```bash
pip install openpyxl
python3 scripts/export-xlsx.py
```

## Wie der Markt gerade läuft

Die Excel-Übersicht beantwortet „wen rufe ich an". Was sie nicht zeigt: ob
der Markt gerade zu- oder abnimmt, welche Berufe neu ausgeschrieben werden
und wie viele Plätze noch für dieses Jahr zu haben sind.

Dafür gibt es **[`auswertung/`](auswertung/)** — ein Kurzbericht mit sechs
Grafiken, der bei jedem täglichen Lauf neu entsteht:

| Grafik | Frage |
|---|---|
| `markt-verlauf.png` | Wächst der Markt oder schrumpft er? |
| `zu-und-abgaenge.png` | Wie viele Angebote kommen und gehen pro Woche? |
| `top-berufe.png` | In welchen Berufen bilden die meisten Betriebe aus? |
| `trend-berufe.png` | Wo wird gerade neu ausgeschrieben (letzte 28 Tage)? |
| `ausbildungsbeginn.png` | Wie viel ist noch für dieses Jahr zu haben, wie viel schon für nächstes? |
| `top-orte.png` | Wo im Kreis sitzen die ausbildenden Betriebe? |

Ein **Angebot** ist dabei ein Betrieb mit einem Beruf — nicht eine Anzeige.
Schreibt ein Betrieb dreimal dieselbe Stelle aus, bleibt es ein Angebot. Das
misst die Breite des Marktes statt die Werbeaktivität einzelner Ketten.

Zwei Dateien liefern die Zahlen:

- **`daten/laeufe.jsonl`** — eine Zeile je Sammellauf. `letzter-lauf.json`
  wird jeden Tag überschrieben, die Zeitreihe lag bisher nur in der
  Git-Historie. Pro Lauf stehen dort `aktiveBetriebe` und `aktiveAngebote`;
  `gefundeneStellen` taugt für Trends nicht, weil die Umkreise in
  `konfig.json` überlappen und dieselbe Anzeige mehrfach hereinkommt.
- **`daten/angebote.csv`** — eine Zeile je Betrieb × Beruf, flach, ohne
  verschachtelte Listen. Die Datei ist für Pivot-Tabellen und `pandas`
  gedacht; `betriebe.csv` bleibt die Liste zum Anrufen.

```bash
python3 scripts/auswertung.py          # Grafiken und Bericht neu bauen
python3 scripts/laeufe-nachtragen.py   # laeufe.jsonl aus der Git-Historie
                                       # rekonstruieren (nur im Notfall nötig)
```

## Was wo liegt

```
konfig.json          Orte und Umkreise, die abgefragt werden
src/ba-quelle.mjs    BA-Jobsuche-API (angebotsart=4 = Ausbildung)
src/ausbildungsarten.mjs duale Studien aus den Treffern herausfiltern
src/bereinigen.mjs   bereits gesammelte duale Studien aus dem Bestand holen
src/normalisieren.mjs Schreibweisen zusammenführen
src/speicher.mjs     Bestand fortschreiben
src/sammeln.mjs      Sammellauf (CLI)
src/import-csv.mjs   Kammer-Listen einlesen
scripts/auswertung.py Grafiken und Kurzbericht in auswertung/
daten/betriebe.json           der Bestand — die eigentliche Sache
daten/betriebe.csv            dasselbe als Semikolon-CSV (BOM für Excel)
daten/angebote.csv            eine Zeile je Betrieb × Beruf (zum Auswerten)
daten/Ausbildungsbetriebe.xlsx fertig formatierte Excel-Übersicht, täglich neu erzeugt
daten/historie.jsonl           Protokoll: was wurde wann zum ersten Mal gesehen
daten/laeufe.jsonl             Zeitreihe: ein Sammellauf je Zeile
auswertung/README.md           Kurzbericht zur Marktlage mit Grafiken
web/index.html       Ansicht zum Filtern und Exportieren
```

## Wie der Bestand wächst

Jeder Lauf fragt die BA für jeden Ort in `konfig.json` ab und trägt jeden
Treffer ein. **Gelöscht wird nie.** Verschwindet eine Anzeige, bleibt der
Betrieb mit `zuletztGesehen` stehen — und wird damit erst richtig wertvoll.

`angebotsart=4` liefert Ausbildungsplätze und duale Studien zusammen. Der
Sammellauf setzt deshalb `ausbildungsart=0` und kennzeichnet duale Studien
zusätzlich anhand von Feld und Titel (`art: "duales_studium"` in
`src/ausbildungsarten.mjs`). Gelöscht wird nichts: der Kontakt bleibt für
Initiativbewerbungen im Bestand, CSV und Excel blenden die Studien aus. Was
schon im Bestand steht, markiert `node src/bereinigen.mjs` nach — zuerst mit
`--trocken` nur anzeigen.

Zwei Dinge, an denen so eine Sammlung sonst scheitert, sind hier gelöst:

**Schreibweisen.** Die BA liefert Arbeitgebernamen frei getippt. „Müller
GmbH", „Mueller GmbH & Co. KG" und „Müller e.K." in Waiblingen laufen auf
einen Datensatz zusammen; alle gesehenen Schreibweisen werden mitgeführt.
Der Abgleich läuft über Name + Ort, nicht über die `kundennummerHash` der
BA — sonst läge eine Kammer-Liste ohne diesen Hash am Ende neben den
BA-Treffern statt in ihnen.

**Zählung.** `anzahlAnzeigen` zählt Referenznummern, nicht Sichtungen. Eine
Stelle, die 60 Tage offen steht, bleibt eine Anzeige. Sonst stünde nach
einem halben Jahr bei jedem Betrieb eine Zahl, die nur sagt, wie oft der
Sammler gelaufen ist.

Eigene Ergänzungen am Datensatz (`notiz`, Ansprechpartner, Telefonnummer)
überleben jeden weiteren Sammellauf — der Abgleich fasst nur seine eigenen
Felder an.

## Täglich laufen lassen

`.github/workflows/sammeln.yml` macht das ohne Server und ohne Kosten:
täglich 04:17 UTC, Tests, Sammellauf, Ergebnis wird zurück ins Repository
committet.

**Wichtig:** GitHub startet `schedule`-Workflows nur vom Standard-Branch aus
(hier: `main`). Solange die Änderung auf einem anderen Branch liegt, läuft
nur der manuelle Start über *Actions → Ausbildungsbetriebe sammeln → Run
workflow*.

## Einen einzelnen Betrieb von Hand eintragen — ohne Terminal

Für einen Betrieb, der telefonisch gefunden wurde oder über seine eigene
Karriereseite: **Reiter „Actions" → „Betrieb manuell hinzufügen" →
„Run workflow"**. Es öffnet sich ein Formular (Arbeitgeber, Ort, Beruf,
Webseite, Notiz) — kein Terminal, kein Git, keine Datei anlegen. Der Lauf
prüft, trägt ein, baut CSV und Excel neu und committet das Ergebnis, genau
wie der tägliche Sammellauf.

Der Link landet als eigene Spalte `Webseite` in CSV und Excel (dort
klickbar) und in der Web-Ansicht direkt als Link auf den Firmennamen. Er
ersetzt nicht Name und Ort — die bleiben der Schlüssel, über den ein Betrieb
wiedererkannt wird, falls er später auch über die BA-Jobsuche auftaucht.

**Für mehrere Betriebe auf einmal** (z. B. eine ganze Kammer-Liste) eignet
sich das Formular nicht — dafür der nächste Abschnitt.

## Kammer-Listen dazunehmen

Der schnellste Weg zu den kleinen Betrieben, die nie eine Anzeige schalten,
führt nicht über einen Crawler, sondern über ein Telefonat:

- **HWK Region Stuttgart** führt eine Betriebssuche, in der sich nach
  ausbildenden Betrieben filtern lässt.
- **IHK Region Stuttgart** führt nach § 34 BBiG ein Verzeichnis aller
  Ausbildungsverhältnisse. Das ist nicht öffentlich — aber die
  Ausbildungsberatung stellt auf Anfrage Kontakt zu Betrieben her, auch ohne
  ausgeschriebene Stelle.

Als Maßnahmeträger nach § 45 SGB III mit Vermittlungsauftrag anrufen und
sagen, wofür die Daten gebraucht werden. Was dabei herauskommt, braucht —
anders als ein einzelner Betrieb oben — ein Terminal mit Node, weil es eine
ganze Datei ist:

```bash
node src/import-csv.mjs hwk-liste.csv --quelle hwk-stuttgart
```

Erkannt werden `Arbeitgeber`/`Firma`/`Betrieb`, `Ort`/`Stadt`, `PLZ`,
`Strasse`, `Beruf`/`Ausbildungsberufe` (mehrere mit `|` oder `,` getrennt),
`Webseite`/`Website`/`Link`/`Homepage`/`URL`, Semikolon und Komma als
Trennzeichen. Was über Name + Ort auf einen vorhandenen Betrieb passt, wird
zusammengeführt statt doppelt angelegt; die Quelle steht danach am
Datensatz.

## Grenzen — ehrlich

- **Anonyme Ausschreibungen** haben kein Arbeitgeberfeld und werden verworfen.
  Sie sind für Initiativbewerbungen ohnehin unbrauchbar.
- **Ortsnamen müssen stimmen.** Die BA kennt nur die amtliche Schreibweise:
  `Boeblingen` liefert null Treffer, `Böblingen` 2800 — und zwar ohne
  Fehlermeldung, die Antwort ist einfach leer. Seit die Antwort auf
  `suchmodus: UNGUELTIG` geprüft wird, steht so ein Fall als Warnung im
  Actions-Log. Mehrdeutige Namen werden ebenfalls still aufgelöst:
  `Schorndorf` hat zeitweise die Oberpfalz statt des Rems-Murr-Kreises
  getroffen, deshalb steht in `konfig.json` jetzt `Schorndorf, Württemberg`.
  Welchen Ort die BA verstanden hat, protokolliert jeder Lauf mit.
- **Personaldienstleister** schreiben viele Ausbildungsstellen für Dritte aus.
  Die stehen dann als Betrieb im Bestand, obwohl sie nicht selbst ausbilden.
  Beim Durchgehen der Liste auffallen lassen und in `notiz` vermerken.
- **Trefferdeckel:** Pro Suche werden höchstens `maxSeiten` × `seitengroesse`
  Treffer abgeholt (derzeit 60 × 100). Stuttgart mit 25 km Umkreis meldet
  über 4.000 Treffer und lag damit über dem früheren Limit von 40 Seiten.
  Kommt eine Suche nicht bis zur gemeldeten Gesamtzahl — Seitenlimit
  erreicht, Fehler auf einer späteren Seite oder die BA liefert vorher nichts
  mehr —, steht `! UNVOLLSTÄNDIG: … von …` im Log und eine gelbe
  „Trefferdeckel"-Warnung in der Übersicht des Actions-Laufs. Die bis dahin
  geholten Seiten bleiben dabei immer erhalten. Taucht die Warnung auf: erst
  `maxSeiten` in `konfig.json` erhöhen; hilft das nicht (die BA liefert dann
  ab einer festen Grenze nichts mehr), die Suche über `suchbegriffe` in
  Berufsfelder zerlegen — dann läuft eine Abfrage je Begriff.
- **Die API ist nicht dokumentiert zugesichert.** Basis-URL und Key sind
  dieselben, die die BA-eigene App benutzt. Ändert die BA die Feldnamen, sind
  in `stelleAusRohdaten()` schon beide bekannten Schreibweisen hinterlegt;
  bei einer größeren Umstellung kann trotzdem ein Lauf leer bleiben. Der
  `letzter-lauf.json` zeigt, ob noch etwas ankommt.
- **Die Sammlung ersetzt keine Beratung.** Dass ein Betrieb 2026 ausgebildet
  hat, heißt nicht, dass er 2027 einen Platz hat. Es heißt nur: Anrufen
  lohnt sich.

## Datenschutz

Gesammelt werden ausschließlich Betriebsdaten aus öffentlich abrufbaren
Stellenanzeigen — Firmenname, Ort, Ausbildungsberuf. Keine Namen von
Ansprechpartnern, keine Bewerberdaten. Wer später Ansprechpartner in `notiz`
ergänzt, sollte das Repository nicht öffentlich stellen.
