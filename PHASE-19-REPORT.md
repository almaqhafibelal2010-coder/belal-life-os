# Project Infinity: Bericht zu Phase 19 (Sicherer Datenkern)

Stand: 01.01.2027. Ausgangsbasis ist das Phase-18-Archiv, das unverändert bleibt.

| Zustand | Phase 19 |
| --- | --- |
| Implementiert | ja, Schritt 1 der Strategie „Personal Intelligence AI“ |
| Automatisiert getestet | ja, `npm run check` |
| Im Browser getestet | ja, Chromium mit Testdaten, alle 26 Seiten |
| Mit deinen echten Daten getestet | **nein** |
| Auf einem echten Smartphone getestet | **nein**, nur Handygröße simuliert |
| Sprachmodell, Anmeldung, Synchronisierung | **nicht enthalten** |

## 1. Was neu ist

- **Schutz:** Kann die App deine Daten nicht lesen, speichert sie nichts mehr. Sie zeigt eine Seite zur Wiederherstellung. Die unlesbaren Daten bleiben unverändert an ihrem Platz, dazu gibt es eine Kopie.
- **Beschädigte Einträge:** Ein einzelner kaputter Eintrag legt keine Seite mehr lahm. Er kommt in das Feld `quarantine` und wird nicht gelöscht.
- **Automatische Sicherungen:** Der letzte Stand deiner sieben letzten Nutzungstage, in einem getrennten Speicher (IndexedDB) auf demselben Gerät. Du findest sie unter Einstellungen, Datensicherung.
- **Aufbewahrte Stände:** vor diesem Update, vor jedem Import und vor jeder Wiederherstellung.
- **Verlauf:** Aufgaben merken sich, wann du sie erledigt hast (`doneAt`). Ziele merken sich ihren Fortschritt (`history`). Bei älteren Einträgen ist der Zeitpunkt unbekannt, es wird nichts geraten.
- **Acht lesende Abfragen** in `src/data/query.js`: `ueberblick`, `kennzahl`, `vergleich`, `zusammenhang`, `termine`, `aufgaben`, `ziele`, `datenlage`. Sie sind die Grundlage für die spätere KI und haben noch keine eigene Oberfläche.

## 2. Zahlen, die sich ändern können

Bisher rechneten mehrere Seiten dasselbe auf verschiedene Weise. Jetzt gibt es je Kennzahl einen Rechenweg.

| Kennzahl | Vorher | Jetzt |
| --- | --- | --- |
| Schlafdauer auf den Seiten Schlaf, Statistik, Digital Twin und in Berichten | teils die ganze Zeit im Bett | Einschlafzeit und Wachzeit werden abgezogen, wenn du sie eingetragen hast |
| Zusammenhänge in der Statistik | ab 7 gemeinsamen Tagen | ab 10 gemeinsamen Tagen. In der 7-Tage-Ansicht erscheint deshalb kein Wert mehr |
| Erledigte Aufgaben in INFINITY AI | zählten am geplanten Tag | zählen am Tag, an dem du sie erledigt hast. Ältere zählen weiter am geplanten Tag |
| Trainingsplan in der Planungshilfe | einen Tag versetzt | am richtigen Wochentag |

Bereits gespeicherte Tagesabschlüsse bleiben, wie sie sind.

## 3. Geprüfte Kriterien

| Nr. | Kriterium | Ergebnis |
| --- | --- | --- |
| 1 | Zehn Arten von Schäden, Rohdaten unverändert | erfüllt, 10 von 10 im Browser |
| 2 | `null` in jeder Liste, alle 26 Seiten ohne Skriptfehler | erfüllt, zusätzlich mit leerem Objekt, Text und unsinnigem Datum |
| 3 | Bestehende Einträge gleich in Anzahl und Inhalt | erfüllt mit Testdaten |
| 4 | Stand von gestern in höchstens drei Klicks | am Computer erfüllt (3). **Am Handy sind es 4**, weil die Einstellungen dort unter „Mehr“ liegen und eine Rückfrage folgt |
| 5 | Mindestens 40 von Hand gerechnete Fälle | erfüllt, 72 |
| 6 | Fehlende Daten ergeben „keine Daten“ | erfüllt. Eine echte 0 gibt es nur, wenn es Einträge gibt, zum Beispiel keine überfällige Aufgabe |
| 7 | 1, 7, 30, 90 Tage und freier Zeitraum | erfüllt |
| 8 | Jede Abfrage unter 200 ms bei drei Jahren Daten | erfüllt, höchstens rund 65 ms auf dem Testrechner |
| 9 | `npm run check` besteht | erfüllt. Zwei alte Prüfungen sind an die neue Grenze von zehn Tagen angepasst |
| 10 | Keine Anfrage nach außen | erfüllt |

## 4. Grenzen

- Die Sicherungen liegen auf demselben Gerät. Wer die Browserdaten löscht, löscht auch sie. Ein exportiertes Backup bleibt nötig.
- Im privaten Modus mancher Browser gibt es keine automatischen Sicherungen. Die Einstellungen sagen das dann.
- Die App bittet den Browser um dauerhaften Speicher. Ob er zustimmt, entscheidet der Browser.

## 5. Umstieg

1. In der jetzigen App unter Einstellungen „Backup exportieren“ wählen und die Datei aufheben.
2. Den Inhalt der neuen ZIP an **dieselbe Adresse** laden wie bisher. Die Daten hängen an der Adresse.
3. Die App einmal mit Internet öffnen, schließen und wieder öffnen. Unten steht dann „19.0“.
