# Phase 22: Fragen besser verstehen, Bereiche verbinden

Stand: 1. Januar 2027. Grundlage ist Phase 21. Laufende Kosten: 0 €. Die KI liest weiterhin nur und ändert nichts.

## Was neu ist

- **Zehn neue Auswertungen aus mehreren Bereichen.** Sie werden gerechnet und laufen auch ohne Sprachmodell: freie Zeit, Reihenfolge der Aufgaben, Lernplan, Trainingsplan mit Lücken, Belastung und Erholung, Prognose, Wochentage, Veränderungen, Einordnung eigener Werte und die Gesamtlage.
- **Fragen werden seltener falsch verstanden.** Wissensfragen, Rechenaufgaben und Bitten um einen Text landen nicht mehr bei deinen Einträgen.
- **Ratschläge mit deinen Daten.** Bei Fragen wie „Soll ich heute lieber trainieren oder früh schlafen?“ bekommt das Modell Termine, Aufgaben, Erholung und Ziele. Ohne „Stark“ zeigt die App die Übersicht mit einem einfachen Hinweis.
- **Bessere Erklärungen.** Das Modell beantwortet die Frage selbst und nutzt Wikipedia zum Nachprüfen, statt nur Auszüge zu zeigen.
- **Strengere Prüfung.** Werte aus dem falschen Zeitraum und Termine am falschen Wochentag werden abgelehnt. Bei Selbsteinschätzungen von 1 bis 5 griff diese Prüfung im ersten Entwurf nicht, das ist behoben.
- „Kniebeuge“ und „Kniebeugen“ gelten als dieselbe Übung.

## Wie gut ist es jetzt?

Bewertet von 1 bis 10, von derselben KI, die die App gebaut hat, mit erfundenen Testdaten. Die Modelle liefen auf einem Testcomputer in einer ähnlich verkleinerten Fassung, nicht im Browser und nicht auf einem Handy.

| Test | Phase 21 | Phase 22 |
|---|---|---|
| 12 neue Fragen, beim ersten Versuch, Stark | 3,8 | **5,9** |
| dieselben 12 Fragen, Kompakt | nicht gemessen | 4,3 |
| dieselben 12 Fragen, ohne Modell | nicht gemessen | 2,9 |
| 26 Fragen aus dem Leistungstest, Stark | 3,1 | 7,8 |

Ehrlich ist vor allem die erste Zeile. An den 26 Fragen wurde die App verbessert, deshalb fällt dieser Wert zu gut aus. Drei der zwölf neuen Fragen verstand die App beim ersten Versuch falsch. Auch das wurde danach behoben und ist in den 5,9 nicht enthalten.

## Was weiter schwach ist

- Ungewohnt formulierte Fragen werden weiterhin manchmal falsch verstanden.
- „Stark“ erklärt Sachthemen manchmal ungenau. Die Kettenregel war im Test falsch aufgeschrieben, Ebbe und Flut nur halb richtig.
- Bei Nachfragen zu einem Rat wiederholt es sich oft.
- „Kompakt“ verrechnet sich oft und weist jetzt selbst darauf hin.
- Ohne Modell gibt es keine freien Antworten und bei Wissensfragen nur Auszüge.

## Geprüft

Alle automatischen Prüfungen bestehen, darunter acht neue Gruppen. Die Gesprächsseite wurde in Chromium in Handygröße ohne Modell ausprobiert. Nicht geprüft: echte Handys, Modelle mit echter Grafikkarte, Safari und Firefox.

## Umstieg

Vor dem Wechsel in den Einstellungen eine Sicherung exportieren. Das Datenformat ist unverändert.
