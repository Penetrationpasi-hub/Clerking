#!/usr/bin/env node
// Winziger statischer Server, damit web/index.html die Bestandsdatei per
// fetch() laden kann (aus file:// heraus blockiert der Browser das).
//
//   npm run web   →   http://localhost:4173

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, resolve, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const PROJEKT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const HOST = process.env.HOST ?? '127.0.0.1';
const PORT = Number(process.env.PORT ?? 4173);
const ERLAUBTE_ORDNER = [resolve(PROJEKT, 'web') + sep, resolve(PROJEKT, 'daten') + sep];

const TYPEN = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.svg': 'image/svg+xml',
};

const SICHERHEITS_HEADER = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
};

createServer(async (anfrage, antwort) => {
  let pfad;
  try {
    pfad = decodeURIComponent(new URL(anfrage.url ?? '/', 'http://127.0.0.1').pathname);
  } catch {
    antwort.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8', ...SICHERHEITS_HEADER });
    antwort.end('Ungültiger Pfad');
    return;
  }
  const ziel = pfad === '/' ? 'web/index.html' : normalize(pfad).replace(/^(\.\.[/\\])+/, '').replace(/^[/\\]/, '');
  const datei = resolve(join(PROJEKT, ziel));

  // Nur Dateien innerhalb von web/ und daten/ ausliefern (kein .git/, kein src/).
  if (!ERLAUBTE_ORDNER.some((ordner) => datei.startsWith(ordner))) {
    antwort.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8', ...SICHERHEITS_HEADER }).end('Verboten');
    return;
  }

  try {
    const inhalt = await readFile(datei);
    antwort.writeHead(200, {
      'Content-Type': TYPEN[extname(datei)] ?? 'application/octet-stream',
      ...SICHERHEITS_HEADER,
    });
    antwort.end(inhalt);
  } catch {
    antwort.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', ...SICHERHEITS_HEADER });
    antwort.end('Nicht gefunden');
  }
}).listen(PORT, HOST, () => {
  console.log(`Betriebsliste läuft auf http://${HOST}:${PORT}`);
});
