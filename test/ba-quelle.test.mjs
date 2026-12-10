import test from 'node:test';
import assert from 'node:assert/strict';
import { stelleAusRohdaten, ergebnisseAusAntwort, holeSeite, holeAlleSeiten } from '../src/ba-quelle.mjs';

test('liest die v6-Feldnamen', () => {
  const stelle = stelleAusRohdaten({
    beruf: 'Bäcker/in',
    titel: 'Ausbildung Bäcker/in',
    arbeitgeber: 'Bäckerei Müller GmbH',
    refnr: '10000-1234567890-S',
    arbeitsort: {
      plz: '71332',
      ort: 'Waiblingen',
      region: 'Baden-Württemberg',
      koordinaten: { lat: 48.83, lon: 9.32 },
    },
    aktuelleVeroeffentlichungsdatum: '2026-09-01',
    kundennummerHash: 'abc123',
  });

  assert.equal(stelle.arbeitgeber, 'Bäckerei Müller GmbH');
  assert.equal(stelle.ort, 'Waiblingen');
  assert.equal(stelle.plz, '71332');
  assert.equal(stelle.beruf, 'Bäcker/in');
  assert.deepEqual(stelle.koordinaten, { lat: 48.83, lon: 9.32 });
  assert.equal(stelle.veroeffentlicht, '2026-09-01');
});

test('liest auch die alten Feldnamen (firma/stellenlokationen)', () => {
  // Die BA hat diese Felder zwischen API-Versionen umbenannt. Ein Sammler,
  // der nur eine Schreibweise kennt, liefert nach so einer Umstellung
  // wochenlang leere Arbeitgebernamen, ohne dass etwas auffällt.
  const stelle = stelleAusRohdaten({
    hauptberuf: 'Bäcker/in',
    firma: 'Bäckerei Müller GmbH',
    referenznummer: '10000-1234567890-S',
    stellenlokationen: [{ adresse: { ort: 'Waiblingen', region: 'Baden-Württemberg' } }],
    datumErsteVeroeffentlichung: '2026-09-01',
  });

  assert.equal(stelle.arbeitgeber, 'Bäckerei Müller GmbH');
  assert.equal(stelle.ort, 'Waiblingen');
  assert.equal(stelle.beruf, 'Bäcker/in');
  assert.equal(stelle.refnr, '10000-1234567890-S');
});

test('liest Koordinaten und Kundennummer aus der aktuellen v6-Antwort', () => {
  // So liefert die BA es seit v6: Koordinaten als breite/laenge neben der
  // Adresse, die Kundennummer als arbeitgeberKundennummerHash.
  const stelle = stelleAusRohdaten({
    hauptberuf: 'Bäcker/in',
    firma: 'Bäckerei Müller GmbH',
    referenznummer: '10000-1234567890-S',
    stellenlokationen: [
      { adresse: { ort: 'Waiblingen, Rems', plz: '71332' }, breite: 48.86, laenge: 9.32 },
    ],
    arbeitgeberKundennummerHash: 'hash-v6',
  });

  assert.deepEqual(stelle.koordinaten, { lat: 48.86, lon: 9.32 });
  assert.equal(stelle.kundennummerHash, 'hash-v6');
});

test('meldet einen Ort, den die BA nicht erkennt', () => {
  assert.equal(ergebnisseAusAntwort({ woOutput: { suchmodus: 'UNGUELTIG' } }).suchmodus, 'UNGUELTIG');
  assert.equal(ergebnisseAusAntwort({}).suchmodus, null);
});

test('fehlende Felder ergeben leere Strings statt undefined', () => {
  const stelle = stelleAusRohdaten({});
  assert.equal(stelle.arbeitgeber, '');
  assert.equal(stelle.koordinaten, null);
  assert.equal(stelle.veroeffentlicht, null);
});

test('Ergebnisliste wird unter beiden Schlüsseln gefunden', () => {
  assert.equal(ergebnisseAusAntwort({ stellenangebote: [{ firma: 'A' }], maxErgebnisse: 7 }).gesamt, 7);
  assert.equal(ergebnisseAusAntwort({ ergebnisliste: [{ firma: 'A' }] }).stellen.length, 1);
  assert.equal(ergebnisseAusAntwort({}).stellen.length, 0);
});

test('setzt angebotsart=4, ausbildungsart=0 und die Suchparameter', async () => {
  let gerufeneUrl = '';
  await holeSeite({
    wo: 'Waiblingen',
    umkreis: 25,
    seite: 2,
    groesse: 50,
    fetchImpl: async (url) => {
      gerufeneUrl = url;
      return { ok: true, status: 200, json: async () => ({ stellenangebote: [] }) };
    },
  });

  const parameter = new URL(gerufeneUrl).searchParams;
  assert.equal(parameter.get('angebotsart'), '4');
  // angebotsart=4 liefert Ausbildung UND duales Studium. ausbildungsart=0
  // blendet die dualen Studien schon in der Suche aus.
  assert.equal(parameter.get('ausbildungsart'), '0');
  assert.equal(parameter.get('wo'), 'Waiblingen');
  assert.equal(parameter.get('umkreis'), '25');
  assert.equal(parameter.get('page'), '2');
  assert.equal(parameter.get('size'), '50');
});

test('markiert duale Studien auch dann, wenn die BA den Parameter ignoriert', async () => {
  // Sicherheitsnetz: die Kennzeichnung in holeAlleSeiten greift auch dann,
  // wenn die BA den Parameter ausbildungsart nicht auswertet.
  const treffer = [
    {
      ausbildungsart: 'AUSBILDUNG',
      stellenangebotsTitel: 'Ausbildung Bäcker/in',
      hauptberuf: 'Bäcker/in',
      firma: 'Bäckerei Müller GmbH',
      referenznummer: '10000-1-S',
    },
    {
      ausbildungsart: 'DUALES_STUDIUM',
      stellenangebotsTitel: 'Duales Studium BWL (m/w/d)',
      hauptberuf: 'Finanzassistent/in',
      firma: 'DHBW Stuttgart',
      referenznummer: '10000-2-S',
    },
    {
      ausbildungsart: 'AUSBILDUNG',
      stellenangebotsTitel: 'Ausbildung Konditor/-in',
      hauptberuf: 'Konditor/in',
      firma: 'Bäckerei Müller GmbH',
      referenznummer: '10000-3-S',
    },
  ];

  const { stellen } = await holeAlleSeiten({
    wo: 'Waiblingen',
    groesse: 3,
    pauseMs: 0,
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      json: async () => ({ stellenangebote: treffer, maxErgebnisse: 3 }),
    }),
  });

  assert.equal(stellen.length, 3);
  assert.deepEqual(
    stellen.map((stelle) => stelle.art ?? 'ausbildung'),
    ['ausbildung', 'duales_studium', 'ausbildung'],
  );
});

test('wiederholt bei Serverfehlern, nicht bei 400', async () => {
  let aufrufe = 0;
  await assert.rejects(
    holeSeite({
      wo: 'Waiblingen',
      versuche: 3,
      fetchImpl: async () => {
        aufrufe += 1;
        return { ok: false, status: 400, json: async () => ({}) };
      },
    }),
  );
  assert.equal(aufrufe, 1, 'ein 400 wird durch Wiederholen nicht besser');
});

test('blättert, bis die letzte Seite unvollständig ist', async () => {
  const seiten = {
    1: Array.from({ length: 2 }, (_, i) => ({ firma: `A${i}` })),
    2: [{ firma: 'B0' }],
  };
  const { stellen } = await holeAlleSeiten({
    wo: 'Waiblingen',
    groesse: 2,
    pauseMs: 0,
    fetchImpl: async (url) => {
      const seite = new URL(url).searchParams.get('page');
      return {
        ok: true,
        status: 200,
        json: async () => ({ stellenangebote: seiten[seite] ?? [], maxErgebnisse: 3 }),
      };
    },
  });

  assert.equal(stellen.length, 3);
});

test('eintrittAusRohdaten findet den Beginn unter verschiedenen Feldnamen', async () => {
  const { eintrittAusRohdaten } = await import('../src/ba-quelle.mjs');
  assert.equal(eintrittAusRohdaten({ eintrittsdatum: '2027-09-01' }), '2027-09-01');
  assert.equal(eintrittAusRohdaten({ eintrittszeitraum: { von: '2027-08-01T00:00:00' } }), '2027-08-01');
  assert.equal(eintrittAusRohdaten({ stellenangebot: { eintrittsdatum: '2026-09-01' } }), '2026-09-01');
  assert.equal(eintrittAusRohdaten({ titel: 'x', aktuelleVeroeffentlichungsdatum: '2026-10-01' }), null);
  assert.equal(eintrittAusRohdaten(null), null);
});

/** Simuliert die BA: `seiten[n]` ist die Trefferliste von Seite n, `fehlerAb` lässt ab dieser Seite jede Anfrage scheitern. */
function baMitSeiten({ seiten, gesamt, fehlerAb = Infinity, status = 400 }) {
  return async (url) => {
    const seite = Number(new URL(url).searchParams.get('page'));
    if (seite >= fehlerAb) return { ok: false, status, json: async () => ({}) };
    return {
      ok: true,
      status: 200,
      json: async () => ({ stellenangebote: seiten[seite] ?? [], maxErgebnisse: gesamt }),
    };
  };
}

const vollSeite = (praefix, n = 2) => Array.from({ length: n }, (_, i) => ({ firma: `${praefix}${i}` }));

test('ein Fehler auf einer späteren Seite behält die Seiten davor', async () => {
  const meldungen = [];
  const ergebnis = await holeAlleSeiten({
    wo: 'Stuttgart',
    groesse: 2,
    pauseMs: 0,
    maxSeiten: 10,
    protokoll: (zeile) => meldungen.push(zeile),
    fetchImpl: baMitSeiten({ seiten: { 1: vollSeite('A'), 2: vollSeite('B') }, gesamt: 9, fehlerAb: 3 }),
  });

  assert.equal(ergebnis.stellen.length, 4, 'die 4 Stellen von Seite 1 und 2 gehen nicht verloren');
  assert.equal(ergebnis.vollstaendig, false);
  assert.match(ergebnis.grund, /Fehler auf Seite 3/);
  assert.ok(meldungen.some((z) => z.includes('UNVOLLSTÄNDIG: 4 von 9')));
});

test('ein Fehler auf Seite 1 wird weitergereicht', async () => {
  await assert.rejects(
    holeAlleSeiten({
      wo: 'Stuttgart',
      pauseMs: 0,
      fetchImpl: baMitSeiten({ seiten: {}, gesamt: 0, fehlerAb: 1 }),
    }),
  );
});

test('warnt, wenn das Seitenlimit vor der gemeldeten Gesamtzahl erreicht ist', async () => {
  const meldungen = [];
  const ergebnis = await holeAlleSeiten({
    wo: 'Stuttgart',
    groesse: 2,
    pauseMs: 0,
    maxSeiten: 2,
    protokoll: (zeile) => meldungen.push(zeile),
    fetchImpl: baMitSeiten({ seiten: { 1: vollSeite('A'), 2: vollSeite('B'), 3: vollSeite('C') }, gesamt: 6 }),
  });

  assert.equal(ergebnis.stellen.length, 4);
  assert.equal(ergebnis.vollstaendig, false);
  assert.match(ergebnis.grund, /Seitenlimit maxSeiten=2/);
  assert.ok(meldungen.some((z) => z.includes('UNVOLLSTÄNDIG: 4 von 6')));
});

test('warnt, wenn die BA vor der Gesamtzahl keine Treffer mehr liefert', async () => {
  const ergebnis = await holeAlleSeiten({
    wo: 'Stuttgart',
    groesse: 2,
    pauseMs: 0,
    maxSeiten: 10,
    fetchImpl: baMitSeiten({ seiten: { 1: vollSeite('A'), 2: vollSeite('B') }, gesamt: 9 }),
  });

  assert.equal(ergebnis.stellen.length, 4);
  assert.equal(ergebnis.vollstaendig, false);
  assert.match(ergebnis.grund, /keine weiteren Treffer/);
});

test('eine vollständige Suche meldet keine Warnung', async () => {
  const meldungen = [];
  const ergebnis = await holeAlleSeiten({
    wo: 'Göppingen',
    groesse: 2,
    pauseMs: 0,
    maxSeiten: 2,
    protokoll: (zeile) => meldungen.push(zeile),
    fetchImpl: baMitSeiten({ seiten: { 1: vollSeite('A'), 2: vollSeite('B') }, gesamt: 4 }),
  });

  assert.equal(ergebnis.vollstaendig, true);
  assert.equal(ergebnis.grund, null);
  assert.ok(!meldungen.some((z) => z.includes('UNVOLLSTÄNDIG')));
});
