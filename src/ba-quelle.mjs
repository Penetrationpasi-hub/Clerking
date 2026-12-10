// Anbindung an die Jobsuche-API der Bundesagentur für Arbeit.
//
// Dieselbe Basis-URL und derselbe API-Key wie in der bereits laufenden
// Netlify-Funktion der Hauptanwendung. Einziger inhaltlicher Unterschied:
// angebotsart=4 (Ausbildung) statt 1 (Arbeit).
//
// angebotsart=4 liefert Ausbildungsplätze UND duale Studien zusammen.
// Deshalb kommt ein zweiter Parameter dazu: ausbildungsart=0 blendet die
// dualen Studien schon in der Suche aus (siehe src/ausbildungsarten.mjs).
// Für den Fall, dass die BA den Parameter nicht kennt, wird zusätzlich nach
// dem Abruf gefiltert.

import { AUSBILDUNGSART, markiereDualeStudien } from './ausbildungsarten.mjs';

export const BASIS = 'https://rest.arbeitsagentur.de/jobboerse/jobsuche-service';
export const API_KEY = 'jobboerse-jobsuche';

/** angebotsart-Codes der BA-Jobsuche. */
export const ANGEBOTSART = {
  ARBEIT: 1,
  SELBSTSTAENDIGKEIT: 2,
  AUSBILDUNG: 4,
  PRAKTIKUM: 34,
};

/**
 * Erster nicht-leerer Wert aus einer Kandidatenliste.
 *
 * Die BA hat die Feldnamen zwischen den API-Versionen mehrfach umbenannt
 * (arbeitgeber/firma, arbeitsort/stellenlokationen). Statt sich auf eine
 * Version festzulegen, werden alle bekannten Schreibweisen abgeklopft — eine
 * Umbenennung kostet dann keinen ausgefallenen Sammellauf.
 */
function ersterWert(...kandidaten) {
  for (const kandidat of kandidaten) {
    if (kandidat === undefined || kandidat === null) continue;
    const wert = String(kandidat).trim();
    if (wert !== '') return wert;
  }
  return '';
}

/**
 * Übersetzt einen Rohdatensatz der BA in die Felder, die der Bestand führt.
 * @param {Record<string, any>} roh
 * @returns {{arbeitgeber: string, ort: string, plz: string, region: string,
 *   beruf: string, titel: string, refnr: string, veroeffentlicht: string|null,
 *   eintritt: string|null, koordinaten: {lat: number, lon: number}|null,
 *   kundennummerHash: string|null, externeUrl: string|null,
 *   ausbildungsart: string|null, studienform: string|null}}
 */
export function stelleAusRohdaten(roh) {
  const lokation = roh?.stellenlokationen?.[0];
  const adresse = roh?.arbeitsort ?? lokation?.adresse ?? lokation ?? {};
  // v6 liefert die Koordinaten nicht in der Adresse, sondern daneben als
  // `breite`/`laenge` an der Stellenlokation.
  const koordinaten =
    adresse?.koordinaten ??
    roh?.koordinaten ??
    (lokation?.breite !== undefined ? { lat: lokation.breite, lon: lokation.laenge } : null);

  return {
    arbeitgeber: ersterWert(roh?.arbeitgeber, roh?.firma, roh?.arbeitgeberName),
    ort: ersterWert(adresse?.ort, adresse?.stadt),
    plz: ersterWert(adresse?.plz, adresse?.postleitzahl),
    region: ersterWert(adresse?.region, adresse?.bundesland),
    strasse: ersterWert(adresse?.strasse, adresse?.strasseHausnummer),
    beruf: ersterWert(roh?.beruf, roh?.hauptberuf, roh?.stellenangebotsTitel, roh?.titel),
    titel: ersterWert(roh?.titel, roh?.stellenangebotsTitel, roh?.beruf, roh?.hauptberuf),
    refnr: ersterWert(roh?.refnr, roh?.referenznummer, roh?.hashId),
    veroeffentlicht:
      ersterWert(
        roh?.aktuelleVeroeffentlichungsdatum,
        roh?.datumErsteVeroeffentlichung,
        roh?.veroeffentlichungszeitraum?.von,
        roh?.modifikationsTimestamp,
      ) || null,
    eintritt: eintrittAusRohdaten(roh),
    koordinaten:
      koordinaten && Number.isFinite(Number(koordinaten.lat)) && Number.isFinite(Number(koordinaten.lon))
        ? { lat: Number(koordinaten.lat), lon: Number(koordinaten.lon) }
        : null,
    kundennummerHash: ersterWert(roh?.kundennummerHash, roh?.arbeitgeberKundennummerHash) || null,
    externeUrl: ersterWert(roh?.externeUrl) || null,
    // Ausbildungsart und Studienform trennen duale Studien von echten
    // Ausbildungsplätzen — sie müssen deshalb bis zum Filter erhalten bleiben.
    ausbildungsart: ersterWert(roh?.ausbildungsart) || null,
    studienform: ersterWert(roh?.studienform) || null,
  };
}

/**
 * Sucht den Ausbildungsbeginn in einem BA-Datensatz (Liste oder Detail).
 *
 * Die v6-Trefferliste liefert das Feld nicht mehr mit, die Detailseite schon
 * — aber unter wechselnden Namen (`eintrittsdatum`, `eintrittszeitraum.von`,
 * …). Deshalb: jedes Feld, dessen Name „eintritt" enthält, rekursiv
 * abklopfen und das erste `JJJJ-MM-TT` nehmen.
 *
 * @returns {string|null}
 */
export function eintrittAusRohdaten(roh, tiefe = 0) {
  if (!roh || typeof roh !== 'object' || tiefe > 4) return null;
  for (const [schluessel, wert] of Object.entries(roh)) {
    if (!/eintritt/i.test(schluessel)) continue;
    const datum = datumIn(wert);
    if (datum) return datum;
  }
  for (const wert of Object.values(roh)) {
    if (wert && typeof wert === 'object' && !Array.isArray(wert)) {
      const datum = eintrittAusRohdaten(wert, tiefe + 1);
      if (datum) return datum;
    }
  }
  return null;
}

function datumIn(wert) {
  if (typeof wert === 'string') return /^\d{4}-\d{2}-\d{2}/.exec(wert)?.[0] ?? null;
  if (wert && typeof wert === 'object') {
    for (const kandidat of [wert.von, wert.ab, wert.datum, ...Object.values(wert)]) {
      const datum = typeof kandidat === 'string' ? /^\d{4}-\d{2}-\d{2}/.exec(kandidat)?.[0] : null;
      if (datum) return datum;
    }
  }
  return null;
}

/**
 * Liest die Ergebnisliste aus einer BA-Antwort — unabhängig davon, unter
 * welchem Schlüssel sie steckt.
 */
export function ergebnisseAusAntwort(antwort) {
  const liste = antwort?.stellenangebote ?? antwort?.ergebnisliste ?? antwort?.jobs ?? [];
  const gesamt = Number(
    antwort?.maxErgebnisse ?? antwort?.maxErgebnisAnzahl ?? antwort?.gesamtErgebnisse ?? liste.length,
  );
  return {
    stellen: Array.isArray(liste) ? liste.map(stelleAusRohdaten) : [],
    gesamt: Number.isFinite(gesamt) ? gesamt : liste.length,
    // Wie die BA den Ort verstanden hat. "UNGUELTIG" heißt: Ort nicht
    // erkannt, die Suche liefert still 0 Treffer (z. B. "Boeblingen" statt
    // "Böblingen").
    suchmodus: antwort?.woOutput?.suchmodus ?? null,
    bereinigterOrt: antwort?.woOutput?.bereinigterOrt ?? null,
  };
}

async function warte(ms) {
  await new Promise((aufloesen) => setTimeout(aufloesen, ms));
}

/**
 * Ruft eine einzelne Ergebnisseite ab.
 *
 * @param {object} optionen
 * @param {string} optionen.wo            Ort, z. B. "Waiblingen"
 * @param {number} [optionen.umkreis]     Radius in km
 * @param {string} [optionen.was]         Optionaler Suchbegriff/Beruf
 * @param {number} [optionen.angebotsart] Default: Ausbildung
 * @param {number} [optionen.ausbildungsart] Default: nur klassische Ausbildung
 * @param {number} [optionen.seite]
 * @param {number} [optionen.groesse]
 * @param {typeof fetch} [optionen.fetchImpl] Für Tests injizierbar
 * @param {number} [optionen.versuche]    Wiederholungen bei Netzfehlern
 */
export async function holeSeite({
  wo,
  umkreis,
  was,
  angebotsart = ANGEBOTSART.AUSBILDUNG,
  ausbildungsart = AUSBILDUNGSART.AUSBILDUNG,
  seite = 1,
  groesse = 100,
  fetchImpl = fetch,
  versuche = 4,
}) {
  const query = new URLSearchParams();
  if (was) query.set('was', was);
  if (wo) query.set('wo', wo);
  if (umkreis) query.set('umkreis', String(umkreis));
  query.set('angebotsart', String(angebotsart));
  // Die 0 ist ein gültiger Wert (klassische Ausbildung) — deshalb wird hier
  // nicht auf truthy geprüft, sondern nur auf „gesetzt".
  if (ausbildungsart !== undefined && ausbildungsart !== null) {
    query.set('ausbildungsart', String(ausbildungsart));
  }
  query.set('size', String(groesse));
  query.set('page', String(seite));

  const url = `${BASIS}/pc/v6/jobs?${query.toString()}`;

  let letzterFehler;
  for (let versuch = 1; versuch <= versuche; versuch += 1) {
    try {
      const antwort = await fetchImpl(url, {
        headers: { 'X-API-Key': API_KEY, Accept: 'application/json' },
      });
      if (antwort.status === 429 || antwort.status >= 500) {
        throw new Error(`BA HTTP ${antwort.status}`);
      }
      if (!antwort.ok) {
        // 400er sind Anfragefehler — die werden durch Wiederholen nicht besser.
        throw Object.assign(new Error(`BA HTTP ${antwort.status}`), { endgueltig: true });
      }
      return ergebnisseAusAntwort(await antwort.json());
    } catch (fehler) {
      letzterFehler = fehler;
      if (fehler.endgueltig || versuch === versuche) break;
      await warte(2 ** versuch * 500);
    }
  }
  throw letzterFehler;
}

/**
 * Blättert eine Suche komplett durch und liefert alle Stellen.
 *
 * Die BA deckelt die Trefferausgabe. Wer an die Obergrenze stößt, schneidet
 * die Suche über `suchbegriffe` in der Konfiguration in kleinere Scheiben —
 * pro Berufsfeld eine Abfrage.
 *
 * Duale Studien werden zweimal gekennzeichnet: einmal schon von der BA über
 * den Parameter `ausbildungsart`, und danach noch einmal hier. Das ist
 * Absicht: sollte die BA den Parameter nicht kennen, blieben die Studien
 * sonst unmarkiert im Bestand. Gelöscht wird nichts — CSV und Excel blenden
 * die Kennzeichnung aus. Der zweite Durchgang läuft bewusst NACH der
 * Seiten-Schleife — würde schon pro Seite gefiltert, wäre eine Seite wegen
 * weniger Treffer unvollständig und die Suche würde zu früh enden.
 *
 * Bricht eine spätere Seite mit einem Fehler ab, bleiben die schon geholten
 * Seiten erhalten — sonst kostet ein Aussetzer auf Seite 41 alle 4000
 * Treffer davor. Nur ein Fehler auf Seite 1 wird weitergereicht.
 *
 * Kommt die Suche nicht bis zum Ende (Seitenlimit erreicht, Fehler, oder die
 * BA liefert vor der gemeldeten Gesamtzahl keine Treffer mehr), steht das als
 * Warnung im Protokoll und `vollstaendig` ist `false`.
 *
 * @returns {Promise<{stellen: any[], gesamt: number, abgeholt: number,
 *   vollstaendig: boolean, grund: string|null}>}
 */
export async function holeAlleSeiten(optionen) {
  const { maxSeiten = 40, pauseMs = 400, groesse = 100, protokoll = () => {} } = optionen;
  const alle = [];
  let gesamt = 0;
  /** Warum die Suche vor der gemeldeten Gesamtzahl endete — oder null. */
  let grund = null;
  let letzteSeite = 0;

  for (let seite = 1; seite <= maxSeiten; seite += 1) {
    let antwort;
    try {
      antwort = await holeSeite({ ...optionen, seite, groesse });
    } catch (fehler) {
      if (seite === 1) throw fehler;
      protokoll(`    ! Seite ${seite} fehlgeschlagen (${fehler.message}) - die ${alle.length} Stellen davor bleiben erhalten`);
      grund = `Fehler auf Seite ${seite}`;
      break;
    }
    const { stellen, gesamt: summe, suchmodus, bereinigterOrt } = antwort;
    letzteSeite = seite;
    gesamt = summe;
    if (seite === 1 && suchmodus === 'UNGUELTIG') {
      protokoll(`    ! Ort "${optionen.wo}" wird von der BA nicht erkannt - Schreibweise in konfig.json prüfen (Umlaute statt ae/oe/ue)`);
    } else if (seite === 1 && bereinigterOrt) {
      // Mehrdeutige Ortsnamen löst die BA nicht immer gleich auf - so landet
      // "Schorndorf" an manchen Tagen in der Oberpfalz statt im Rems-Murr-Kreis.
      protokoll(`    BA versteht: ${bereinigterOrt}`);
    }
    alle.push(...stellen);
    protokoll(
      `    Seite ${seite}: ${stellen.length} Stellen (insgesamt gemeldet: ${summe})`,
    );

    if (stellen.length < groesse) break;
    if (alle.length >= summe) break;
    if (seite < maxSeiten) await warte(pauseMs);
  }

  const abgeholt = alle.length;
  if (!grund && abgeholt < gesamt) {
    if (letzteSeite === maxSeiten && abgeholt === maxSeiten * groesse) {
      grund = `Seitenlimit maxSeiten=${maxSeiten} erreicht`;
    } else if (gesamt - abgeholt >= groesse) {
      // Eine fast volle letzte Seite ist normal (die Gesamtzahl der BA ist
      // nicht immer exakt). Fehlt mehr als eine ganze Seite, liefert die BA
      // ab hier nichts mehr - vermutlich ihr eigener Trefferdeckel.
      grund = `BA liefert nach Seite ${letzteSeite} keine weiteren Treffer`;
    }
  }
  if (grund) {
    protokoll(
      `    ! UNVOLLSTÄNDIG: ${abgeholt} von ${gesamt} Stellen abgeholt (${grund}) - ` +
        'maxSeiten in konfig.json erhöhen oder die Suche über suchbegriffe aufteilen',
    );
  }

  const stellen = markiereDualeStudien(alle);
  const markiert = stellen.filter((stelle) => stelle?.art === 'duales_studium').length;
  if (markiert > 0) {
    protokoll(`    ${markiert} duale Studien markiert (bleiben im Bestand, nicht in CSV/Excel)`);
  }

  return { stellen, gesamt, abgeholt, vollstaendig: !grund, grund };
}

/**
 * Holt die Detailseite einer Anzeige (dort steht der Ausbildungsbeginn).
 * Liefert die Rohdaten oder `null`, wenn die Anzeige nicht (mehr) existiert.
 */
export async function holeDetail(refnr, { fetchImpl = fetch, versuche = 3 } = {}) {
  const kodiert = Buffer.from(refnr, 'utf-8').toString('base64');
  const url = `${BASIS}/pc/v4/jobdetails/${encodeURIComponent(kodiert)}`;
  let letzterFehler;
  for (let versuch = 1; versuch <= versuche; versuch += 1) {
    try {
      const antwort = await fetchImpl(url, { headers: { 'X-API-Key': API_KEY, Accept: 'application/json' } });
      if (antwort.status === 404) return null;
      if (antwort.status === 429 || antwort.status >= 500) throw new Error(`BA HTTP ${antwort.status}`);
      if (!antwort.ok) return null;
      return await antwort.json();
    } catch (fehler) {
      letzterFehler = fehler;
      if (versuch < versuche) await warte(2 ** versuch * 500);
    }
  }
  throw letzterFehler;
}
