#!/usr/bin/env node
// Sammellauf: BA-Jobsuche abfragen und den Bestand fortschreiben.
//
//   node src/sammeln.mjs
//   node src/sammeln.mjs --wo Waiblingen --umkreis 25
//   node src/sammeln.mjs --trocken            (nichts schreiben, nur zeigen)
//   node src/sammeln.mjs --aus-datei roh.json (ohne Netz, aus Rohdaten)

import { readFile, writeFile, mkdir, appendFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ANGEBOTSART, holeAlleSeiten, ergebnisseAusAntwort, holeDetail, eintrittAusRohdaten } from './ba-quelle.mjs';
import { AUSBILDUNGSART, markiereDualeStudien } from './ausbildungsarten.mjs';
import { ladeBestand, fuegeStellenEin, speichereBestand, schreibeHistorie } from './speicher.mjs';
import { bestandAlsCsv } from './csv.mjs';

const PROJEKT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const PFADE = {
  konfig: join(PROJEKT, 'konfig.json'),
  bestand: join(PROJEKT, 'daten', 'betriebe.json'),
  csv: join(PROJEKT, 'daten', 'betriebe.csv'),
  historie: join(PROJEKT, 'daten', 'historie.jsonl'),
  laufLog: join(PROJEKT, 'daten', 'letzter-lauf.json'),
  laeufe: join(PROJEKT, 'daten', 'laeufe.jsonl'),
  eintritte: join(PROJEKT, 'daten', 'eintritte.json'),
};

/**
 * Kennzahlen zum Markt an diesem Tag - nicht zum Bestand.
 *
 * `gefundeneStellen` allein taugt dafür nicht: die Umkreise der Orte in
 * konfig.json überlappen, eine Anzeige in Fellbach kommt über Stuttgart UND
 * Waiblingen herein und wird doppelt gezählt. Deshalb zusätzlich die
 * eindeutigen Referenznummern, und wie viele Betriebe bzw. Betrieb+Beruf-
 * Kombinationen heute tatsächlich eine Anzeige draußen haben.
 */
export function marktKennzahlen(bestand, stellen, datum) {
  const refnrs = new Set(stellen.map((s) => String(s.refnr ?? '').trim()).filter(Boolean));
  let aktiveBetriebe = 0;
  let aktiveAngebote = 0;
  for (const betrieb of bestand.betriebe) {
    if (betrieb.zuletztGesehen === datum) aktiveBetriebe += 1;
    for (const beruf of betrieb.berufe ?? []) if (beruf.zuletztGesehen === datum) aktiveAngebote += 1;
  }
  return { eindeutigeStellen: refnrs.size, aktiveBetriebe, aktiveAngebote };
}

function argumenteLesen(argv) {
  const werte = {};
  for (let i = 0; i < argv.length; i += 1) {
    if (!argv[i].startsWith('--')) continue;
    const name = argv[i].slice(2);
    const naechstes = argv[i + 1];
    if (naechstes === undefined || naechstes.startsWith('--')) werte[name] = true;
    else {
      werte[name] = naechstes;
      i += 1;
    }
  }
  return werte;
}

function heute() {
  return new Date().toISOString().slice(0, 10);
}

async function ladeKonfig(pfad) {
  return JSON.parse(await readFile(pfad, 'utf8'));
}

/**
 * Ergänzt den Ausbildungsbeginn aus den Detailseiten. Jede Referenznummer
 * wird nur einmal abgefragt; das Ergebnis (auch „kein Datum") landet in
 * daten/eintritte.json. Pro Lauf höchstens `maxAbrufe` Abfragen — der
 * Altbestand wird so über ein paar Tage nachgeholt, statt die BA an einem
 * Tag mit Tausenden Anfragen zu belasten.
 */
async function ergaenzeEintritte(stellen, { maxAbrufe, pauseMs, trocken, protokoll }) {
  let cache = {};
  try {
    cache = JSON.parse(await readFile(PFADE.eintritte, 'utf8'));
  } catch (fehler) {
    if (fehler.code !== 'ENOENT') throw fehler;
  }

  const offen = [...new Set(stellen.filter((s) => !s.eintritt && s.refnr && !(s.refnr in cache)).map((s) => s.refnr))];
  let abgerufen = 0;
  let gefunden = 0;
  for (const refnr of offen.slice(0, maxAbrufe)) {
    try {
      const detail = await holeDetail(refnr);
      const datum = eintrittAusRohdaten(detail);
      if (abgerufen === 0 && detail) {
        // Einmal pro Lauf zeigen, welche Felder die BA liefert — falls sich
        // der Feldname ändert, sieht man es hier im Actions-Log.
        const felder = Object.keys(detail).filter((k) => /eintritt|beginn/i.test(k));
        protokoll(`  Detail-Felder mit Eintritt/Beginn: ${felder.join(', ') || '(keine)'}`);
      }
      cache[refnr] = datum;
      abgerufen += 1;
      if (datum) gefunden += 1;
    } catch (fehler) {
      protokoll(`    ! Detail ${refnr}: ${fehler.message}`);
    }
    await new Promise((r) => setTimeout(r, pauseMs));
  }
  protokoll(`Ausbildungsbeginn : ${abgerufen} Details abgefragt, ${gefunden} mit Datum, ${Math.max(0, offen.length - maxAbrufe)} noch offen`);

  for (const stelle of stellen) {
    if (!stelle.eintritt && cache[stelle.refnr]) stelle.eintritt = cache[stelle.refnr];
  }
  if (!trocken) await writeFile(PFADE.eintritte, `${JSON.stringify(cache)}\n`, 'utf8');
}

export async function sammle({ argv = [], protokoll = console.log } = {}) {
  const argumente = argumenteLesen(argv);
  const konfig = await ladeKonfig(argumente.konfig ? resolve(argumente.konfig) : PFADE.konfig);
  const datum = typeof argumente.datum === 'string' ? argumente.datum : heute();
  const trocken = Boolean(argumente.trocken);

  const orte = argumente.wo
    ? [{ wo: String(argumente.wo), umkreis: Number(argumente.umkreis ?? konfig.standardUmkreis ?? 25) }]
    : konfig.orte ?? [];
  const suchbegriffe = konfig.suchbegriffe?.length ? konfig.suchbegriffe : [undefined];
  const maxSeiten = Number(argumente['max-seiten'] ?? konfig.maxSeiten ?? 40);

  /** @type {any[]} */
  const stellen = [];
  /** Suchen, die nicht alle gemeldeten Treffer geliefert haben. */
  const unvollstaendig = [];

  if (typeof argumente['aus-datei'] === 'string') {
    // Offline-Modus: eine gespeicherte BA-Antwort einlesen. Nützlich zum
    // Testen und um einen fehlgeschlagenen Lauf nachzuholen, ohne die API
    // noch einmal zu belasten. Auch hier werden duale Studien markiert —
    // die gespeicherte Antwort kann noch welche enthalten.
    const roh = JSON.parse(await readFile(resolve(argumente['aus-datei']), 'utf8'));
    const antworten = Array.isArray(roh) ? roh : [roh];
    let gelesen = 0;
    let dual = 0;
    for (const antwort of antworten) {
      const gefunden = markiereDualeStudien(ergebnisseAusAntwort(antwort).stellen);
      gelesen += gefunden.length;
      dual += gefunden.filter((stelle) => stelle?.art === 'duales_studium').length;
      stellen.push(...gefunden);
    }
    protokoll(`Aus Datei gelesen: ${gelesen} Stellen, davon ${dual} duale Studien (markiert, nicht verworfen)`);
  } else {
    for (const ort of orte) {
      for (const was of suchbegriffe) {
        protokoll(`  ${ort.wo} (+${ort.umkreis ?? konfig.standardUmkreis ?? 25} km)${was ? ` – „${was}“` : ''}`);
        try {
          const { stellen: gefunden, gesamt, abgeholt, vollstaendig, grund } = await holeAlleSeiten({
            wo: ort.wo,
            umkreis: ort.umkreis ?? konfig.standardUmkreis ?? 25,
            was,
            angebotsart: konfig.angebotsart ?? ANGEBOTSART.AUSBILDUNG,
            ausbildungsart: konfig.ausbildungsart ?? AUSBILDUNGSART.AUSBILDUNG,
            groesse: konfig.seitengroesse ?? 100,
            maxSeiten,
            pauseMs: konfig.pauseMs ?? 400,
            protokoll,
          });
          stellen.push(...gefunden);
          if (!vollstaendig) {
            unvollstaendig.push(`${ort.wo}${was ? ` – „${was}“` : ''}: ${abgeholt} von ${gesamt} (${grund})`);
          }
        } catch (fehler) {
          // Ein ausgefallener Ort darf den gesamten Lauf nicht kippen — der
          // Rest ist trotzdem wertvoll, und morgen läuft es wieder.
          protokoll(`    ! Fehlgeschlagen: ${fehler.message}`);
        }
      }
    }
  }

  if (!argumente['aus-datei'] && !argumente['ohne-details']) {
    await ergaenzeEintritte(stellen, {
      maxAbrufe: Number(argumente['max-details'] ?? konfig.maxDetailabrufe ?? 2500),
      pauseMs: konfig.detailPauseMs ?? 150,
      trocken,
      protokoll,
    });
  }

  const bestandVorher = await ladeBestand(PFADE.bestand);
  const betriebeVorher = bestandVorher.betriebe.length;

  const { bestand, ereignisse } = fuegeStellenEin(bestandVorher, stellen, {
    datum,
    quelle: typeof argumente.quelle === 'string' ? argumente.quelle : 'ba-jobsuche',
  });

  const bericht = {
    datum,
    gefundeneStellen: stellen.length,
    ...marktKennzahlen(bestand, stellen, datum),
    betriebeVorher,
    betriebeNachher: bestand.betriebe.length,
    neueBetriebe: ereignisse.filter((e) => e.ereignis === 'neuer_betrieb').length,
    neueBerufe: ereignisse.filter((e) => e.ereignis === 'neuer_beruf').length,
    neueAnzeigen: ereignisse.filter((e) => e.neueAnzeige).length,
  };

  if (!trocken) {
    await speichereBestand(PFADE.bestand, bestand);
    await mkdir(dirname(PFADE.csv), { recursive: true });
    await writeFile(PFADE.csv, bestandAlsCsv(bestand), 'utf8');
    await schreibeHistorie(PFADE.historie, ereignisse);
    await writeFile(PFADE.laufLog, `${JSON.stringify(bericht, null, 2)}\n`, 'utf8');
    // letzter-lauf.json wird jeden Tag überschrieben - laeufe.jsonl behält
    // jeden Lauf als eigene Zeile. Das ist die Zeitreihe für die Auswertung.
    await appendFile(PFADE.laeufe, `${JSON.stringify(bericht)}\n`, 'utf8');
  }

  protokoll('');
  protokoll(`Stellen abgerufen : ${bericht.gefundeneStellen}`);
  protokoll(`Betriebe gesamt   : ${bericht.betriebeNachher} (vorher ${bericht.betriebeVorher})`);
  protokoll(`Neu dazugekommen  : ${bericht.neueBetriebe} Betriebe, ${bericht.neueBerufe} Berufe, ${bericht.neueAnzeigen} Anzeigen`);
  for (const eintrag of unvollstaendig) {
    protokoll(`! Unvollständig    : ${eintrag}`);
    // Als Annotation erscheint die Warnung in GitHub Actions direkt in der
    // Übersicht des Laufs, nicht nur versteckt im Log.
    if (process.env.GITHUB_ACTIONS) protokoll(`::warning title=Trefferdeckel::${eintrag}`);
  }
  if (trocken) protokoll('(Trockenlauf – es wurde nichts geschrieben)');

  return { bestand, ereignisse, bericht };
}

const direktAufgerufen = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (direktAufgerufen) {
  sammle({ argv: process.argv.slice(2) }).catch((fehler) => {
    console.error('Sammellauf fehlgeschlagen:', fehler);
    process.exit(1);
  });
}
