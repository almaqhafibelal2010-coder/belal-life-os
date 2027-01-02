# Project Infinity: Bericht zu Phase 17 (Personal Health & Performance Intelligence)

Stand: 27.12.2026. Ausgangsbasis ist das Phase-16-Archiv (73 Dateien).

| Zustand | Phase 17 |
| --- | --- |
| Implementiert | ja, TEIL 6.1 bis 6.7 |
| Automatisiert getestet | ja, `npm run check` |
| Lokal im Browser getestet | ja, Microsoft Edge ohne sichtbares Fenster |
| Gegen OpenAI oder Supabase getestet | **nein**, nur simuliert |
| Auf einem echten Smartphone getestet | **nein**, nur Handygröße simuliert |
| Deployed | **nein** |

## 1. Was neu ist

Neue Seite **Health & Performance** (Navigation, Startseite und „Mehr“) mit sieben Bereichen und den Zeiträumen 7, 28, 90 und 365 Tage.

| Bereich | Was ausgewertet wird |
| --- | --- |
| Überblick (6.7) | Was ist dokumentiert, was hat sich verändert, worauf bei der Erholung achten, mögliche Zusammenhänge, was fehlt, wie sicher ist das |
| Training (6.1) | Tage, Sätze, bewegtes Gewicht, Aufteilung, Plan und Protokoll je Muskel, Reserve, Anstrengung, Dauer, Satzpausen, Entwicklung, Abstände, fehlende Angaben |
| Ernährung (6.2) | Regelmäßigkeit, Lebensmittelgruppen, Vielfalt, Eiweiß, Kohlenhydrate, Fett, Ballaststoffe, Herkunft der Werte |
| Schlaf (6.3) | Dauer, Einschlaf- und Aufwachzeit, Schwankung, Wochenende, eigene Bewertung, Vergleich mit Training und Energie |
| Trinken (6.4) | Eintragen mit Menge, Zeit und Getränk, Tag, Woche, Verlauf, Erinnerungen |
| Routinen (6.5) | Erledigt, bewusst ausgelassen oder ohne Eintrag, Wochentage, Notizen, 7 Tage nachtragen, Erinnerungen |
| Erholung (6.6) | Energie, Stress, Muskelkater, Erholungstage, Serien von Trainingstagen, Gefühl bei Einheiten |

**INFINITY AI** kennt den neuen Bereich „Erholung“ und die neuen Werte. Deine Beispielfrage aus TEIL 6.7 beantwortet sie lokal: gut dokumentierte Bereiche, sichtbare Veränderungen, Punkte zur Regeneration und Grenzen.

## 2. Repariert

- **Trinken und Supplement-Check-ins** ließen sich seit Phase 8 nicht mehr eintragen, weil die Knöpfe auf einer ersetzten Startseite lagen. Beides geht wieder. Alte Einträge erscheinen von selbst.
- **Voreinstellungen wurden wie Antworten gespeichert.** Das betraf den Check-in (überall 3), die Erholung einer Einheit („normal“), die Schlafqualität („Erholt“) und leere Schlaffelder (0). Jetzt bleibt leer, was du leer lässt.
- **Mahlzeiten ohne genaue Mengen** kannst du beschreiben. Nährwerte bleiben dann offen.

## 3. Was du anders siehst als vorher

- „Muskelgefühl“ heißt jetzt „Muskelkater“ (1 = keiner, 5 = stark). Bei alten Angaben ist unklar, was 5 bedeuten sollte. Sie bleiben gespeichert, werden aber nicht mehr ausgewertet oder in Diagrammen gezeigt.
- Ein altes „normal“ bei Einheiten zählt nicht als Angabe, weil es automatisch gesetzt wurde.
- Fragen nach Erholung oder Regeneration werten jetzt Check-ins, Schlaf und Training aus, vorher nur Schlaf.
- Das „Wasserziel“ heißt „Orientierungswert“ und lässt sich nur noch bis 4000 ml einstellen. Ein höherer gespeicherter Wert bleibt erhalten.

## 4. Regeln der Auswertung

1. Ohne Eintrag gibt es keinen Wert, auch keine 0. „Ohne Eintrag“ heißt nie „nicht gemacht“.
2. Durchschnitte ab 3 Einträgen, Regelmäßigkeit ab 5, Vergleiche zwischen Tagen ab 5 Tagen je Gruppe.
3. „Deutlich“ ist ein Unterschied ab der halben üblichen Schwankung deiner Werte. Das ist kein statistischer Beweis und nennt nie eine Ursache.
4. Fehlt bei einem Lebensmittel ein Wert, bleibt die Summe der Mahlzeit offen, statt zu niedrig zu sein.
5. Durchschnitte pro Tag nutzen nur Tage, an denen jede eingetragene Mahlzeit einen Wert hat.
6. Es gibt keinen Erholungswert, kein Kalorienziel, keine Trinkpflicht, keine Diagnose und keine Empfehlung zu Supplementen oder Dosierungen.
7. Life OS nimmt nie an, dass du bis zum Muskelversagen trainierst.

**Quellen:** Ballaststoffe aus USDA FoodData Central und den Dietary Guidelines for Americans, bei Haferflocken übliche Packungswerte, bei Walnüssen Wikipedia mit Verweis auf USDA. Hinweise zum Trinkbedarf nach der Deutschen Gesellschaft für Ernährung.

## 5. Dateien

**Neu (14):** `src/core/format.js`, `src/data/health-core.js`, `src/data/health-texts.js`, `src/data/health-review.js`, `src/data/training-intelligence.js`, `src/data/sleep-intelligence.js`, `src/data/food-catalog.js`, `src/data/nutrition-intelligence.js`, `src/data/hydration-intelligence.js`, `src/data/routine-intelligence.js`, `src/data/recovery-intelligence.js`, `src/ui/health-studio.js`, `assets/css/health-studio.css`, `scripts/health-test.mjs`

**Dazu dieser Bericht:** `PHASE-17-REPORT.md`

**Geändert (19):** `README.md`, `api/_evidence-guard.js`, `docs/AI-BACKEND-CONTRACT.md`, `index.html`, `package.json`, `scripts/evidence-test.mjs`, `scripts/muscle-test.mjs`, `scripts/quality-audit.mjs`, `src/data/ai-core.js`, `src/data/evidence-ai.js`, `src/data/intelligence.js`, `src/data/muscle-intelligence.js`, `src/data/reasoning-engine.js`, `src/data/sync.js`, `src/legacy-app.js`, `src/main.js`, `src/ui/intelligence-studio.js`, `src/ui/muscle-studio.js`, `sw.js`

Keine Datei wurde gelöscht. Lebensmitteltabelle und Lebensmittelgruppen sind aus `legacy-app.js` und `ai-core.js` nach `food-catalog.js` umgezogen.

**Daten:** Speicherschlüssel und vorhandene Felder sind unverändert, eine Migration ist nicht nötig. Neu und rein ergänzend: `drinkEntries`, `customFoods`, `routineLog`, `daily[Datum].restDay`, `wellbeing.scale`, bei Einheiten `effort`, `duration` und `recoveryStated`, bei Übungen `rest`, bei Mahlzeiten `time`, `fiber` und `valueSource`, bei Routinen `kind`, `days`, `remindAt` und `createdAt`, in den Einstellungen `drinkReminders` und `reminderSeen`. `waterByDate` bleibt die Tagessumme.

**Datenschutz:** Namen und Notizen deiner Routinen sowie Namen eigener Lebensmittel gehören nicht zu den Daten einer Cloud-Anfrage. Dort stehen nur Summen.

## 6. Tests

| Test | Art | Ergebnis |
| --- | --- | --- |
| `smoke-test.mjs`, Phasen 1 bis 14 | Unit und Integration, Anbieter simuliert | bestanden |
| `evidence-test.mjs`, 29 Gruppen | Unit und Integration, Anbieter und Service Worker simuliert, mit der Beispielfrage aus 6.7 | bestanden |
| `muscle-test.mjs`, 20 Gruppen | Katalog, Berechnung, Planvergleich, 3D-Modell | bestanden |
| `health-test.mjs`, 20 Gruppen | alle neuen Module, leere, lückenhafte und beschädigte Daten | bestanden |
| `quality-audit.mjs` | statische Prüfung | bestanden |
| 17 absichtlich eingebaute Fehler | Gegenprobe | 16 sofort erkannt, für den letzten wurde der Test ergänzt |
| Update von v16 auf v17, Daten unverändert, alle Bereiche und KI-Auswertung ohne Server (13 Prüfungen) | echter Browser | bestanden |
| Alle Eingaben: Getränke, Erinnerung, Routinen, Check-in, Erholungstag, Mahlzeiten, eigenes Lebensmittel, Schlaf, Training (33 Prüfungen) | echter Browser | bestanden |
| 360 px Breite, Bedienflächen ab 40 px, Tastatur, Zeiträume, beschädigte neue Felder (14 Prüfungen) | echter Browser | bestanden |
| Phase-16-Tests für 3D-Körper und Muskelseite (51 Prüfungen) | echter Browser | bestanden |

Browsertests und Gegenprobe liefen mit eigenen Hilfsskripten und liegen nicht im Archiv.

## 7. Grenzen

- Erinnerungen erscheinen nur, solange die App geöffnet ist. Zuverlässige Erinnerungen bei geschlossener App brauchen einen Server.
- Schlaf aus importierten Huawei-Dateien wird genutzt. Eine direkte Verbindung zu Huawei Health gibt es nicht.
- Lebensmittelgruppen werden teils aus dem Text erkannt und können danebenliegen.
- Der Trainingsplan speichert keine alten Fassungen. Verglichen wird mit dem heutigen Plan.
- Anstrengung und Dauer lassen sich nur bei neuen Einheiten angeben, nicht nachträglich.

## 8. Offen

Unverändert offen: echter OpenAI-Aufruf, produktiver Schlüssel, Supabase-Projekt, Anmeldung, Vercel-Deployment, Huawei-Health-Anbindung, Test auf echten Geräten, GitHub-Pages-Update, dauerhaftes Rate Limiting und Ausgabenlimit.

Bekannt und nicht geändert: Enthält ein von Hand bearbeitetes Backup `null` statt eines Eintrags in alten Listen wie Schlaf, startet die Startseite nicht. Das war schon vor Phase 17 so. Die App selbst schreibt solche Einträge nicht. Ebenfalls unverändert: 252 px Leerraum links ab 1100 px Breite, 1,2 MB Formatierungsdateien, eine zweite ältere Muskelkarte auf der Seite Fitness.

## 9. Vor dem Hochladen

In der App unter Einstellungen ein Backup exportieren und privat aufbewahren. App und Server (`api/`) gehören zusammen und müssen gemeinsam veröffentlicht werden, weil beide das Datenformat 17.0 erwarten.
