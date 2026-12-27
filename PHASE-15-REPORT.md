# Project Infinity: Bericht zu Phase 15 (Evidence-Based AI)

Stand: 27.12.2026. Ausgangsbasis ist das übergebene Phase-14-Archiv (57 Dateien). Das Phase-15-Archiv aus dem früheren Bericht lag nicht vor. Diese Phase wurde deshalb neu gebaut und stimmt nicht Zeile für Zeile mit dem Bericht überein.

| Zustand | Phase 15 |
| --- | --- |
| Implementiert | ja |
| Automatisiert getestet | ja, `npm run check` |
| Lokal im Browser getestet | ja, Microsoft Edge ohne sichtbares Fenster |
| Gegen OpenAI oder Supabase getestet | **nein**, nur simuliert |
| Auf einem echten Smartphone getestet | **nein** |
| Deployed | **nein** |

## 1. Prüfung von Phase 14

`npm run check` bestand auf dem unveränderten Original. Alle dokumentierten Funktionen sind vorhanden. Beim Nachmessen zeigten sich aber Fehler, die die Tests nicht erfassten:

| Fehler | Beispiel | Jetzt |
| --- | --- | --- |
| Suche nach Wortteilen | „vergessen“ wählte Ernährung, „einfach“ wählte Lernen, „Umsatz“ wählte Training | Vergleich ganzer Wörter |
| Unklare Fragen wählten alle Bereiche | „Hallo“ wählte alle 9 Bereiche | kein Bereich, keine Daten |
| Falscher Zeitraum | „4 Wochen“ ergab 7 Tage, „90 kg“ ergab 90 Tage | Zahl nur mit Zeiteinheit, Anpassung wird angezeigt |
| Belege aus dem falschen Zeitraum | Antwort über 90 Tage, Belege aus 28 Tagen | eine gemeinsame Quelle |
| Konfidenz zählte fremde Bereiche mit | 1 Mahlzeit und 40 Trainings ergaben „hoch“ | nur gewählte Bereiche, der schwächste zählt |
| Falsches Feld für das Schulfach | App speichert `subjectName`, KI las `subject`: immer „Ohne Fach“ | beide Felder, auch in Digital Twin und Command Center |

Die ersten beiden Fehler wären mit Phase 15 zum Datenschutzproblem geworden, weil die Bereichswahl jetzt über die Datenfreigabe entscheidet.

## 2. Was neu ist

- **Evidence Pack:** Kennzahlen nur für die gefragten Bereiche und den gefragten Zeitraum, mit Datum, Anzahl und Art (dokumentiert, berechnet, geschätzt, Planvorlage).
- **Datenqualität:** erkennt doppelte, ungültige, veraltete und widersprüchliche Einträge. Fehlende Einträge werden nie zu 0.
- **Antwort in drei Teilen:** Dokumentierte Fakten, Einordnung, Grenzen der Aussage. Jeder Fakt nennt seinen Beleg.
- **Panel „Datengrundlage“:** Zeitraum, Abdeckung, letzter Eintrag, Lücken und alle Belege zum Aufklappen.
- **Serverprüfung:** Bereich und Zeitraum werden aus der Frage neu bestimmt. In der Antwort müssen Belege existieren und Zahlen zu ihnen passen.
- **Datenschutz:** Bisher hätte jede Cloud-Anfrage alle Bereiche, Zieltitel und bis zu 40 Memory-Notizen enthalten. Jetzt geht nur das Evidence Pack hinaus.
- **Ausfall der KI:** Die App zeigt die lokale Auswertung mit einem Hinweis. Die Freigabe gilt genau einmal.
- **Navigation:** INFINITY AI steht jetzt in der Seitenleiste. Vorher war die Seite am Desktop nicht erreichbar.

Abweichungen vom früheren Bericht: Die Antwortprüfung liegt in einer eigenen Datei, weil nur der Server sie braucht. Statt Überschriften im Text zu suchen, verlangt der Server ein festes JSON-Schema. Neu sind auch die Zahlenprüfung, Zeitlimits und die Behandlung abgebrochener oder verweigerter Modellantworten.

## 3. Dateien

**Neu (6):** `src/data/evidence-ai.js`, `assets/css/evidence-ai.css`, `api/_evidence-guard.js`, `scripts/evidence-test.mjs`, `docs/PHASE-16-PLAN.md`, `PHASE-15-REPORT.md`

**Geändert (18):** `.env.example`, `README.md`, `api/ai.js`, `docs/AI-BACKEND-CONTRACT.md`, `docs/PHASE-12-OPENAI-SETUP.md`, `index.html`, `package.json`, `scripts/quality-audit.mjs`, `scripts/smoke-test.mjs`, `src/core/utils.js`, `src/data/ai-core.js`, `src/data/command-center.js`, `src/data/digital-twin.js`, `src/data/reasoning-engine.js`, `src/legacy-app.js`, `src/main.js`, `src/ui/icons.js`, `sw.js`

Gelöscht wurde nichts. Speicherschlüssel und Datenformat sind unverändert, eine Migration ist nicht nötig.

## 4. Tests

| Test | Art | Ergebnis |
| --- | --- | --- |
| `smoke-test.mjs`, Phasen 1 bis 14 | Unit und Integration, Anbieter simuliert | bestanden |
| `evidence-test.mjs`, 24 Gruppen | Unit und Integration, Anbieter und Service Worker simuliert | bestanden |
| `quality-audit.mjs` | statische Prüfung | bestanden |
| 13 absichtlich eingebaute Fehler | Gegenprobe der neuen Tests | alle erkannt |
| Update von v14 auf v15, Daten unverändert, Start ohne Server | echter Browser | bestanden |
| Offline-Analyse, alle Seiten, 360 px Breite, KI-Server nicht erreichbar | echter Browser | bestanden |

Ein alter Test wurde angepasst: Der Phase-12-Test schickte beliebigen Kontext an den Server. Genau das wird jetzt abgelehnt. Er prüft weiter dasselbe, aber mit gültigem Evidence Pack.

Die Browsertests und die Gegenprobe liefen mit eigenen Hilfsskripten und liegen nicht im Archiv.

## 5. Grenzen

- Eine gültige Referenz mit passender Zahl beweist nicht, dass der Satz richtig gedeutet ist. Ausgeschriebene Zahlen werden nicht geprüft.
- Der Server kann nicht prüfen, ob eine Kennzahl stimmt, denn die Originaldaten bleiben auf dem Gerät.
- Bereiche werden über Wortlisten erkannt. Ungewöhnliche Formulierungen führen zu einer Rückfrage statt zu einer Auswertung.
- Memory-Notizen der Kategorien Präferenz, Kontext und Sonstiges werden nicht mehr übertragen.
- Wie gut ein echtes Modell die strengen Regeln einhält, ist unbekannt. Möglich ist, dass anfangs zu viele Antworten abgelehnt werden.

## 6. Offen

Unverändert offen: echter OpenAI-Aufruf, produktiver Schlüssel, Supabase-Projekt, Anmeldung, Vercel-Deployment, Huawei-Health-Anbindung, Test auf echten Geräten, GitHub-Pages-Update, dauerhaftes Rate Limiting und Ausgabenlimit.

In Phase 14 vorhanden, gefunden und bewusst nicht geändert:

- Ab 1100 px Breite wird die Seitenleiste doppelt eingerechnet. Links bleiben 252 px leer.
- Die Zuordnung von Übungen zu Muskeln existiert in vier Kopien (Teil von Phase 16).
- `app.css` und `bergsee.css` sind zusammen 1,2 MB groß und bremsen den ersten Start.
- Viele Texte der KI-Seite sind nur 8 bis 10 px groß und schwer lesbar.

## 7. Empfehlung

Als Nächstes Phase 16 nach `docs/PHASE-16-PLAN.md`, beginnend mit Übungskatalog und Berechnung. Die 3D-Ansicht kommt zuletzt, denn ohne saubere Zuordnung zeigt sie falsche Werte.

Vor dem Hochladen: in der App unter Einstellungen ein Backup exportieren und privat aufbewahren.
