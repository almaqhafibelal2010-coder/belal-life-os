# Project Infinity: Bericht zu Phase 16 (Interactive 3D Anatomy & Muscle Intelligence)

Stand: 27.12.2026. Ausgangsbasis ist das Phase-15-Archiv (63 Dateien).

| Zustand | Phase 16 |
| --- | --- |
| Implementiert | ja |
| Automatisiert getestet | ja, `npm run check` |
| Lokal im Browser getestet | ja, Microsoft Edge ohne sichtbares Fenster, 3D auf der Grafikkarte eines Windows-Laptops (Intel UHD 620) |
| Gegen OpenAI oder Supabase getestet | **nein**, nur simuliert |
| Auf einem echten Smartphone getestet | **nein**, nur Handygröße und Touch-Eingaben simuliert |
| Deployed | **nein** |

## 1. Was neu ist

Alles liegt auf der vorhandenen Seite **Athlete OS** und ersetzt dort den alten Muskelatlas.

- **3D-Körper:** drehen, zoomen, vier feste Ansichten, zurücksetzen, 17 Muskelgruppen antippen. Bedienbar mit Maus, Finger und Tastatur. Die Seite lässt sich mit dem Finger auch über dem Körper scrollen.
- **2D-Karte:** gleiche Muskeln, gleiche Farben. Sie erscheint, wenn 3D fehlt, abbricht oder das Gerät schwach ist, und lässt sich selbst wählen. Die Wahl wird gespeichert.
- **Details je Muskel:** direkte und indirekte Sätze, Wiederholungen, Trainingstage, Häufigkeit, letzter Eintrag, Vergleich über 7, 28 und 90 Tage, 13 Wochen Verlauf, Entwicklung je Übung, Erholungsangaben. Getrennt davon: allgemeine Anatomie.
- **Plan und Training:** vier Wochen im Vergleich. „Kein Eintrag“ beschreibt nur das Protokoll, nie das Verhalten.
- **Übungskatalog:** 49 Übungen mit Haupt- und Hilfsmuskeln. Er ersetzt die vier verschiedenen Namensregeln. Unbekannte Übungen kannst du selbst zuordnen, jede Zuordnung zeigt ihre Herkunft.
- **INFINITY AI:** kennt jetzt direkte und indirekte Sätze je Muskel, Tage seit dem letzten Eintrag und den Planvergleich. Fragen wie „Wann habe ich zuletzt Waden trainiert?“ werden direkt beantwortet.

## 2. Zählregeln

1. Direkt zählt ein Satz für jeden Hauptmuskel, indirekt für jeden Hilfsmuskel. Beide werden nie addiert.
2. Eine Übung kann für mehrere Muskeln zählen. Muskelwerte ergeben zusammen deshalb nicht die Zahl der Sätze.
3. Ohne Eintrag gibt es keinen Wert, auch keine 0.
4. Ein Vergleich erscheint nur, wenn schon zu Beginn des Vorzeitraums Training eingetragen war.
5. Wiederholungen zählen nur, wenn sie eindeutig sind. „8-12“ ist ein Ziel und wird nicht gezählt.
6. Entwicklung vergleicht nur dieselbe Übung mit gleicher Wiederholungszahl.
7. Nennt ein Eintrag nur „Rücken“, wird er keiner genauen Region zugerechnet.

Die Farben des Körpers vergleichen Muskeln untereinander. Sie bewerten nicht, ob das Training ausreicht.

## 3. Geänderte Zuordnungen

Durch den Katalog ändern sich angezeigte Werte bei diesen Übungen. Gespeicherte Einträge bleiben unverändert. Selbst gewählte Muskelgruppen haben weiter Vorrang.

| Übung | Bis Phase 15 | Jetzt |
| --- | --- | --- |
| Liegestütze | nicht zugeordnet | Brust |
| Dips | nicht zugeordnet | Trizeps |
| Kreuzheben | nicht zugeordnet | Rücken |
| Rückenstrecker, Hyperextensions | nicht zugeordnet | Unterer Rücken |
| Beinheben | nicht zugeordnet | Bauch |
| Adduktoren | nicht zugeordnet | Adduktoren |
| Reverse Butterfly | Brust | Schultern |
| Enges Bankdrücken | Brust | Trizeps |
| Wrist Curls | Bizeps | Unterarme |
| Wörter wie „Absenken“ | Bauch | nicht zugeordnet |

## 4. Abweichungen vom Plan

- **Eigene 3D-Anzeige statt Three.js.** Es gibt nur ein Modell und wenige Funktionen. Die eigene Anzeige hat 18 KB, das Modell 305 KB. Es kommt keine fremde Bibliothek dazu.
- **Eigenes Körpermodell.** `scripts/build-body-model.mjs` erzeugt es vollständig, daher gibt es keine fremden Lizenzen. Es ist eine vereinfachte Trainingsfigur, keine medizinische Abbildung.
- **Keine eigene Seite,** sondern Teil von Athlete OS, damit es keine zwei Muskelansichten gibt.
- **Das Modell liegt im Offline-Speicher.** Der erste Start lädt dadurch 305 KB mehr. Die App selbst startet ohne 3D-Code, er wird erst auf der Muskelseite geöffnet.
- **Reduzierte Bewegung** schaltet die Animation ab, nicht das 3D.

## 5. Dateien

**Neu (9):** `src/data/exercise-catalog.js`, `src/data/muscle-intelligence.js`, `src/ui/muscle-studio.js`, `src/ui/body-3d.js`, `src/ui/muscle-map-2d.js`, `assets/css/muscle-studio.css`, `assets/models/body.bin`, `scripts/build-body-model.mjs`, `scripts/muscle-test.mjs`

**Dazu dieser Bericht:** `PHASE-16-REPORT.md`

**Geändert (14):** `README.md`, `api/_evidence-guard.js`, `docs/AI-BACKEND-CONTRACT.md`, `docs/PHASE-16-PLAN.md`, `index.html`, `package.json`, `scripts/evidence-test.mjs`, `scripts/quality-audit.mjs`, `src/data/ai-core.js`, `src/data/evidence-ai.js`, `src/data/reasoning-engine.js`, `src/legacy-app.js`, `src/main.js`, `sw.js`

Keine Datei wurde gelöscht. Im Code entfernt sind der alte Muskelatlas samt Formatierung und die alten Namensregeln.

**Daten:** Speicherschlüssel und vorhandene Felder sind unverändert, eine Migration ist nicht nötig. Neu und rein ergänzend sind `settings.exerciseMuscles` (eigene Zuordnungen), `settings.muscleView` (3D oder 2D), `muscleGroupSource` bei neuen Übungseinträgen und `createdAt` bei neuen Planübungen.

**Nebenbei behoben:** Die Fußzeile zeigte seit Phase 12 immer „12.0“.

## 6. Tests

| Test | Art | Ergebnis |
| --- | --- | --- |
| `smoke-test.mjs`, Phasen 1 bis 14 | Unit und Integration, Anbieter simuliert | bestanden |
| `evidence-test.mjs`, 27 Gruppen | Unit und Integration, Anbieter und Service Worker simuliert | bestanden |
| `muscle-test.mjs`, 20 Gruppen | Katalog, Berechnung, Planvergleich, 3D-Modell, Treffer beim Antippen, 2D-Karte | bestanden |
| `quality-audit.mjs` | statische Prüfung | bestanden |
| 11 absichtlich eingebaute Fehler | Gegenprobe | 10 sofort erkannt, für den elften wurde der Test ergänzt |
| Modell neu erzeugt | Vergleich der Prüfsumme | identisch |
| Update von v15 auf v16, Daten unverändert, 3D und KI-Auswertung ohne Server | echter Browser | bestanden |
| 3D: Antippen, Ziehen, Zoomen, Tasten, Mausrad, Touch, Grafikabbruch | echter Browser | bestanden |
| 2D, Zuordnung, neuer Eintrag, leeres Protokoll, fehlendes Modell, Gerät ohne WebGL, alle Seiten, 360 px | echter Browser | bestanden |

Auf dem Testlaptop öffnete sich der 3D-Körper in 0,1 bis 0,2 Sekunden. Im Ruhezustand wird nichts gezeichnet. Browsertests und Gegenprobe liefen mit eigenen Hilfsskripten und liegen nicht im Archiv.

## 7. Grenzen

- Die Einteilung in Haupt- und Hilfsmuskeln ist vereinfacht. Sie misst nicht, wie stark ein Muskel gearbeitet hat.
- Der Plan speichert keine alten Fassungen. Verglichen wird immer mit dem heutigen Plan, gelöschte Planübungen fehlen.
- Bei Planübungen ohne bekanntes Startdatum wird nur die laufende Woche verglichen.
- Erholungsangaben gelten für den ganzen Körper, nicht für einzelne Muskeln.
- Wie flüssig 3D auf einfachen Smartphones läuft, ist unbekannt. Bei wenig Speicher oder zwei Prozessorkernen startet die 2D-Karte.

## 8. Offen

Unverändert offen: echter OpenAI-Aufruf, produktiver Schlüssel, Supabase-Projekt, Anmeldung, Vercel-Deployment, Huawei-Health-Anbindung, Test auf echten Geräten, GitHub-Pages-Update, dauerhaftes Rate Limiting und Ausgabenlimit.

Bekannt und bewusst nicht geändert: 252 px Leerraum links ab 1100 px Breite, 1,2 MB Formatierungsdateien, sehr kleine Texte auf der KI-Seite, eine zweite ältere Muskelkarte auf der Seite Fitness.

## 9. Empfehlung

Als Nächstes Phase 17 (Personal Health & Performance Intelligence), beginnend mit der Trainingsauswertung. Sie kann direkt auf Katalog, Muskelberechnung und Planvergleich aufbauen.

Vor dem Hochladen: in der App unter Einstellungen ein Backup exportieren und privat aufbewahren. App und Server (`api/`) gehören zusammen und müssen gemeinsam veröffentlicht werden, weil beide das Datenformat 16.0 erwarten.
