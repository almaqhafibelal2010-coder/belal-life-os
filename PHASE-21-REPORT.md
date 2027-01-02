# Phase 21: Lokale KI und Online-Recherche

Stand: 1. Januar 2027. Grundlage ist Phase 19, das Gespräch aus Phase 20 wurde ohne Server neu gebaut. Laufende Kosten: 0 €. Es gibt keinen Schlüssel, kein Konto und keinen eigenen Server.

## Was neu ist

- **Sprachmodell im Browser:** Es wird auf Wunsch einmal geladen und rechnet danach auf dem Gerät (WebLLM über WebGPU). Nachrichten und Einträge gehen an keinen KI-Anbieter.
- **Gerät wird geprüft:** Die App liest aus, was der Browser angibt, und empfiehlt ein Modell, wenn es voraussichtlich passt. Modelle lassen sich laden, abbrechen, starten, wechseln, beenden und löschen.
- **Online-Recherche ohne Modell und mit Modell:** Bei Wissensfragen und bei Fragen wie „Trinke ich genug?“ sucht die App in freien Quellen, liest jede Quelle einzeln und stellt sie neben die eigenen Werte. Jede Quelle ist verlinkt. Abschaltbar.
- **Zahlen kommen nie vom Modell:** Die App rechnet, das Modell formuliert nur. Einzelwerte, Listen und Vergleiche zeigt sie immer so, wie sie berechnet wurden. Unter jeder Antwort steht, was eingetragen, berechnet, geschätzt, selbst eingeschätzt, aus einer Quelle oder nicht vorhanden ist.
- **Verlässlicher Ersatz:** Ohne WebGPU, ohne Modell, nach einem Absturz oder bei einer abgelehnten Antwort kommt die fertig berechnete Antwort.
- **Die KI liest nur.** Sie kann nichts eintragen, ändern oder löschen.

## Quellen

| Thema | Quelle | Gesendet wird |
|---|---|---|
| Wissen | Wikipedia (deutsch) | Suchwörter |
| Studien | Europe PMC, nur Übersichtsstudien und Meta-Analysen | englischer Fachbegriff |
| Nachrichten | GDELT, deutschsprachige Medien | Suchwörter |
| Wetter | Open-Meteo | genannter Ort |
| Lebensmittel | Open Food Facts | Name des Lebensmittels |

Wie bei jedem Aufruf einer Webseite sehen diese Dienste die Internetadresse des Geräts.

## Modelle

| | Kompakt | Stark |
|---|---|---|
| Modell | LFM2.5 1.2B | Gemma 4 E2B |
| Download | etwa 0,7 GB | etwa 2,9 GB |
| Arbeitsspeicher laut WebLLM | 1,0 bis 1,2 GB | 3,4 bis 3,9 GB |
| Aufgabe | nur freies Gespräch | freies Gespräch, Überblick über die Woche, Quellen zusammenfassen |
| Lizenz | LFM Open License 1.0 (Firmen ab 10 Mio. Dollar Umsatz brauchen eine eigene) | Apache 2.0 |

Verglichen wurden fünf Modelle mit denselben Testgesprächen auf einem normalen Prozessor. LFM2.5 350M und Gemma 3 1B schrieben auf Deutsch oft Unsinn. Qwen3.5 2B erfand Sachinhalte („die Sonne ist der größte Vulkan der Erde“). LFM2.5 1.2B plaudert brauchbar, deutet Zahlen und Quellen aber falsch und darf deshalb nur plaudern.

Ergebnis der fertigen Fassung bei 60 festen Testgesprächen (ohne Internet): Stark 59 von 60, Kompakt 60 von 60. Gezählt wird, ob die vorgegebenen Regeln eingehalten sind, zum Beispiel die richtige Zahl, keine erfundene Ursache, kein Versprechen zu handeln. 34 bis 36 dieser Gespräche beantwortet die App ohne Modell. Ob eine freie Antwort schön klingt, misst der Test nicht. Dabei liefen dieselben Modelle in einer ähnlich verkleinerten Fassung (GGUF), weil das hier schneller geht als im Browser.

## Geprüft

- Alle automatischen Prüfungen (`npm run check`), darin 38 Prüfblöcke für die neue KI.
- Bedienung in Chromium (Linux) in Computer- und Handygröße mit nachgebautem Modell: laden, abbrechen, fragen, recherchieren, sperren, neu laden, Absturz, löschen. Vorhandene Einträge blieben unverändert.
- Alle älteren Abläufe aus Phase 19: Einträge anlegen, Sicherung, Wiederherstellung.
- Recherche mit echten Antworten von Wikipedia, Europe PMC und Open Food Facts.
- Beide Modelle mit den echten Dateien, dem echten App-Code und der WebGPU-Technik von Chrome, aber außerhalb des Browsers und ohne Grafikkarte: Dateiprüfung, Start und Antworten auf Deutsch. Kompakt beantwortete drei Testgespräche, Stark eine kurze Frage („Paris“, nach fast vier Minuten). Das beweist, dass die Teile zusammenpassen, sagt aber nichts über das Tempo auf echten Geräten. Im Browser selbst war hier nicht genug Leistung für eine Antwort.

## Nicht geprüft

- **Kein echtes Gerät mit Grafikkarte, kein iPhone, iPad, Android, Mac oder Windows.** Ob und wie schnell ein Modell dort läuft, ist offen. Die Einstufung in der App ist eine Schätzung.
- **Safari und Firefox** wurden nicht getestet.
- **Eine Wettervorhersage in echt:** Die Ortssuche hat geantwortet, die Vorhersage war hier wegen eines Tageslimits gesperrt. Das Format stammt aus der Anleitung des Anbieters und wurde mit nachgebauten Daten geprüft.
- **Nachrichten in echt:** GDELT hat hier oft abgelehnt oder nichts gefunden.
- **Deine echten Einträge.** Alle Läufe nutzten Testdaten.

## Voraussichtlich geeignete Geräte (ungeprüft)

- Stark: Computer mit mindestens 8 GB Arbeitsspeicher und aktuellem Chrome oder Edge.
- Kompakt: Computer ab 4 GB, Android-Handys mit mindestens 8 GB.
- iPhone und iPad: erst ab iOS 26, nur Kompakt und mit Warnung, weil Seiten dort bei zu viel Speicher neu geladen werden.
- Alle anderen: Analyse, Fragen zu Einträgen und Recherche laufen ohne Modell.

## Grenzen

- **Keine allgemeine Websuche.** Eine kostenlose Suche ohne Schlüssel, die eine Webseite direkt nutzen darf, habe ich nicht gefunden. Die App kennt nur die fünf Quellen oben. Die Tagesschau ließ sich nicht einbinden.
- **Zusammenfassungen können falsch sein.** In den Tests wurde bei einer Studie der Sinn umgedreht. Deshalb liest das Modell jetzt eine Quelle nach der anderen, Studien über Erkrankte werden ausgelassen und der Text weist auf mögliche Fehler hin. Ganz ausgeschlossen ist es nicht.
- **Die Prüfung erkennt falsche Zahlen, aber nicht jede falsche Aussage ohne Zahl.** Freie Antworten ohne Quelle sind gekennzeichnet.
- **Speicher:** Das Modell teilt sich den Platz im Browser mit den Einträgen. Vor dem ersten Laden eine Sicherung speichern.
- **Akku:** Das Modell wird nach fünf Minuten Pause beendet, im Hintergrund nach einer Minute.
- Ohne Netz antwortet die App weiter aus den Einträgen. Mehr Offline-Funktionen sind bewusst nicht gebaut.
- Die Krisenerkennung kennt feste Formulierungen und kann Umschreibungen übersehen.

## Entfernt

`api/chat.js`, `api/session.js` und ihre Hilfsdateien, die Datenbankdatei für das Tageslimit und die Einrichtungsanleitung aus Phase 20. Gespeicherte Daten sind davon nicht betroffen. `api/ai.js` ist unverändert und bleibt aus.
