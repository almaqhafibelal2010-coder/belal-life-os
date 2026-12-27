# Phase 16: technischer Plan für Interactive 3D Anatomy & Muscle Intelligence

Stand: umgesetzt am 27.12.2026. Ergebnis und Abweichungen (eigene WebGL-Anzeige statt Three.js, Teil von Athlete OS statt eigener Seite) stehen in `PHASE-16-REPORT.md`. Der folgende Text ist der ursprüngliche Plan.

## Was schon da ist

| Baustein | Ort | Zustand |
| --- | --- | --- |
| Muskelatlas in 2D, vorne und hinten, 11 Gruppen, per Tastatur bedienbar | `l8renderAthlete()` in `src/legacy-app.js`, Seite `athlete` | funktioniert, wird zur vereinfachten Darstellung |
| Zuordnung Übung zu Muskelgruppe | dreimal in `src/legacy-app.js`, einmal in `src/data/ai-core.js` | vier Kopien, nur eine Gruppe pro Übung |
| Sätze, Wiederholungen, Gewicht, RIR | `data.exerciseLogs` | vorhanden |
| Planvorlage nach Wochentag | `data.trainingPlans` | vorhanden, ohne Startdatum |
| Subjektive Erholung und Muskelkater | `data.workoutSessions[].recovery`, `data.daily[].wellbeing` | vorhanden, bisher kaum ausgewertet |

## Reihenfolge

**16.1 Übungskatalog.** Neues Modul `src/data/exercise-catalog.js` mit Übungen, Schreibweisen, primären und sekundären Muskeln. Es ersetzt alle vier Kopien. Vorher sichern Tests das heutige Ergebnis jeder Regel ab. Unbekannte Übungen bleiben „nicht zugeordnet“ und können einmalig zugeordnet werden (`data.settings.exerciseMuscles`, rein ergänzend).

**16.2 Berechnung.** Neues reines Modul `src/data/muscle-intelligence.js`:

- Direkte und indirekte Sätze werden getrennt gezählt und nie addiert. Anzeige: „12 direkt, 6 indirekt“.
- Zeitfenster 7, 28 und 90 Tage, jeweils mit gleich langem Vorzeitraum.
- Ohne Einträge gibt es keinen Wert, nicht 0.
- Leistungsentwicklung nur bei gleicher Übung und gleicher Wiederholungszahl.
- Plan-Ist-Vergleich pro Woche. Die Vorlage hat kein Startdatum, deshalb ist unbekannt, ab wann sie galt. Neue Planzeilen bekommen ein Feld `createdAt`, bei alten steht der Hinweis „Startdatum unbekannt“.

**16.3 Oberfläche.** Neue Seite mit Muskelübersicht, Verlauf, Plan-Ist-Vergleich und Datengrundlage aus Phase 15. Sie funktioniert zuerst vollständig mit dem 2D-Atlas.

**16.4 3D-Ansicht.** Kommt zuletzt und wird erst beim Öffnen geladen. Drehen, Zoomen, vier Ansichten, Auswahl per Antippen, Zurücksetzen. Bei fehlendem WebGL, wenig Speicher, reduzierter Bewegung oder auf Wunsch bleibt der 2D-Atlas.

**16.5 KI.** Neue Belege im Katalog von `evidence-ai.js` (direkte und indirekte Sätze, Tage seit letzter Belastung, Plan-Ist). Server und Panel übernehmen sie ohne eigene Änderung.

## Muskelgruppen

Die Vorgabe verlangt mehr Gruppen als die 11 vorhandenen. Aus „Rücken“ werden oberer und mittlerer Rücken, Latissimus und unterer Rücken; dazu kommen die Unterarme. Alte Einträge mit „Rücken“ bleiben unverändert gespeichert. Sie werden über den Übungsnamen verfeinert, wenn das eindeutig ist, sonst zählen sie für „Rücken allgemein“.

## Entscheidung zur 3D-Technik

| Weg | Vorteil | Nachteil |
| --- | --- | --- |
| **Three.js, lokal abgelegt und nachgeladen (Empfehlung)** | ausgereift, MIT-Lizenz, Auswahl und Steuerung vorhanden | groß: Version 0.188.0 hat 2,2 MB in zwei Dateien, unkomprimiert und nicht minimiert |
| Eigener WebGL-Renderer | sehr klein | viel eigener Code, schwer zu warten |
| Nur 2D ausbauen | kein Risiko | erfüllt die Vorgabe nicht |

Three.js gehört nicht in die Grundliste des Service Workers. Es wird beim ersten Öffnen geladen und danach zwischengespeichert. Vorher sollte ein einmaliger Schritt die Dateien minimieren, der Gewinn ist noch nicht gemessen.

**Offen ist das Körpermodell.** Three.js bringt keines mit. Möglich sind:

1. Ein selbst erzeugtes, stilisiertes Modell. Keine Lizenzfragen, klein, aber nicht anatomisch genau. Empfehlung für den Start.
2. Ein fertiges anatomisches Modell. Hochwertiger, aber Lizenz, Dateigröße und getrennte Muskeln müssen vorher geprüft werden.

Beide nutzen dieselbe Schnittstelle (Muskel-ID zu Fläche), ein späterer Wechsel ist also möglich.

## Abnahme

- Alle bisherigen Tests bleiben grün, der 2D-Atlas zählt dieselben direkten Sätze wie vorher.
- Tests für Katalog, direkte und indirekte Sätze, leere Protokolle und Plan-Ist.
- Startzeit der App unverändert, 3D wird nur auf der neuen Seite geladen.
- 360 px Breite, Touch, Tastatur und Offline-Betrieb geprüft, dazu ein echtes Smartphone.
