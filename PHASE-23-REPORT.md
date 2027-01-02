# Phase 23: Android-App mit eigener KI und neues Design „Horizont“

Stand: 2. Januar 2027. Grundlage ist Phase 22. Laufende Kosten: 0 €. Die KI liest nur und ändert nichts. Das Datenformat ist unverändert.

## Was neu ist

- **Android-App.** Dieselben Seiten wie im Browser, dazu ein Sprachmodell, das direkt auf dem Handy rechnet. Es ist Gemma 4 E2B, also das Modell, das auf dem A37 in Googles Testapp schon lief.
- **Neues Design.** Ein Bergfoto oben, ruhige graue Karten, Blau für alles, was man antippen kann, und je Bereich eine feste Farbe.
- **Neue Navigation.** Der blaue Knopf „Module“ zeigt alle Module, Favoriten, Suche und schnelle Einträge. Am Computer öffnet Strg K dasselbe. Der Punkt „Mehr“ ist weg.
- **Neue Startseite.** Vier Werte, je einer pro Bereich, dann Tagesverlauf, nächster Schritt, Fokus und KI.
- **KI-Seite mit klarer Trennung.** Oben steht, was auf dem Gerät läuft, was online gesucht wird und dass keine Cloud-KI genutzt wird.
- **Animationen.** Sie dauern höchstens 0,6 Sekunden und laufen nie dauerhaft. Wer im Gerät „Bewegung reduzieren“ einstellt, sieht keine.
- **KI versteht mehr.** Tippfehler, kurze Rückfragen, Tagesplan und häufige Schulformeln klappen besser. Auf „Ich bin müde, was meinst du?“ folgt jetzt ein Rat statt nur einer Zahl.

## Android-App installieren

1. In der bisherigen App unter Einstellungen „Backup exportieren“ wählen. Die Datei aufheben.
2. Die Datei `Belal-Life-OS-Android-23.apk` auf dem Handy öffnen.
3. Blockiert Samsung das, in den Einstellungen unter „Sicherheit und Datenschutz“ die „Automatische Sperre“ kurz ausschalten und danach wieder einschalten.
4. Das Handy fragt, ob diese Quelle Apps installieren darf. Das einmal erlauben.
5. In der neuen App unter Einstellungen „Backup importieren“ wählen und die Datei aus Schritt 1 öffnen.
6. Im WLAN unter INFINITY AI auf „Dieses Gerät“ tippen und das Modell laden. Das sind rund 2,6 GB. Danach „Starten“.

Wichtig: Wird die Android-App gelöscht, sind auch ihre Einträge weg. Deshalb regelmäßig ein Backup exportieren. Browser und Android-App gleichen sich nicht ab.

Google will ab 2027 weltweit prüfen, wer Apps außerhalb des Play Store verteilt. Die Installation auf dem eigenen Handy ändert sich in Deutschland laut Google zurzeit noch nicht. Für bis zu 50 Geräte gibt es ein kostenloses Konto. Quelle: https://developer.android.com/developer-verification?hl=de

## Was geprüft ist

| Prüfung | Ergebnis |
|---|---|
| Alle acht automatischen Prüfungen | bestanden. Eine davon misst auch die Zeit und überschreitet ihre Grenze, wenn alle acht gleichzeitig laufen. Allein besteht sie |
| 26 Seiten bei 320, 390, 800 und 1440 Pixel Breite, wichtige Seiten auch bei 600, 744, 1024, 1180 und 1920 | keine Skriptfehler, gefundene Breitenfehler behoben |
| Suche, Module, Zurück, Favoriten, Dialoge, Tastatur | klappt in Chromium |
| Barrierefreiheit mit axe-core auf allen 26 Seiten | drei Fehler gefunden und behoben, danach keine |
| Backup exportieren und in eine leere App einlesen | Aufgaben und Schlaf vollständig |
| Unlesbarer Speicher | Rettungsseite erscheint, nichts wird überschrieben |
| Wechsel zwischen zwei Seiten am Testcomputer | gleichmäßig etwa 60 Bilder pro Sekunde |
| Sprachmodell über dieselbe Google-Bibliothek am Testcomputer | lädt in etwa 4 Sekunden, rund 25 Wortteile pro Sekunde, kein wachsender Speicher |
| Inhalt der fertigen Android-App, in Chromium mit nachgestelltem Handy | alle 26 Seiten laden, Modell laden, starten, fragen, Backup speichern und Zurück klappen |
| Android-App auf nachgebildetem Gerät (Android 14) | lässt sich installieren und öffnet sich. Die Seite selbst erschien dort nicht, weil der eingebaute Browser dieses Geräts abstürzt, auch bei einer leeren Testseite |

## Was nicht geprüft ist

- **Die Android-App hat noch niemand auf einem echten Handy laufen sehen.** Auf dem Samsung A37 offen sind: Start, Tempo, Wärme, Akku und ob der Grafikchip genutzt wird. Startet das Modell mit Grafikchip zweimal nicht, nimmt die App den Prozessor.
- Der Download des Modells in der Android-App über eine echte Verbindung und das Abbrechen mitten in einer Antwort.
- Safari, iPhone und Firefox.
- Ob das Modell auf einem A37 mit 6 GB Arbeitsspeicher genug Platz hat. Die App warnt dann vorher.

## Wie gut ist die KI?

Bewertet von 1 bis 10 von derselben KI, die die App gebaut hat, mit erfundenen Testdaten und dem echten Modell am Testcomputer.

| Test | Ergebnis beim ersten Versuch |
|---|---|
| Phase 22, 12 neue Fragen | 5,9 |
| Phase 23, dritter Satz neuer, schwieriger Alltagsfragen | 4,4 |
| Phase 23, vierter Satz neuer Alltagsfragen | 4,8 |

Die Fragen der drei Sätze sind verschieden, deshalb heißt das nicht, dass die KI schlechter wurde. Danach wurden die gefundenen Fehler behoben. Diese Verbesserung ist in den Zahlen nicht enthalten.

Grenzen des kleinen Modells:

- Fachwissen kann falsch sein, auch wenn es sicher klingt.
- Ratschläge passen manchmal nicht ganz zur Frage.
- Ungewohnte Formulierungen werden gelegentlich falsch verstanden.
- Zahlen aus deinen Einträgen kommen dagegen aus festen Berechnungen und werden vor dem Anzeigen geprüft.

## Bewertung der Ansichten

Eigene Einschätzung nach Bildschirmfotos und Messungen, von 1 bis 10. Auf einem echten Handy kann sie anders ausfallen.

| Ansicht | Aussehen | Lesbarkeit | Navigation | Einheitlichkeit | Bedienung | Leistung | Größen | Barrierefreiheit | Richtige Daten |
|---|---|---|---|---|---|---|---|---|---|
| Startseite | 9 | 9 | 9 | 9 | 8 | 9 | 9 | 9 | 9 |
| Kommandozentrale | 9 | 9 | 9 | 9 | 9 | 9 | 9 | 9 | 9 |
| INFINITY AI | 8 | 9 | 8 | 9 | 8 | 8 | 8 | 9 | 7 |
| Überblick, Schlaf, Statistiken | 8 | 9 | 8 | 9 | 8 | 9 | 9 | 9 | 9 |
| Muskeln, Fitness | 8 | 8 | 8 | 8 | 8 | 8 | 8 | 8 | 9 |
| Schule, Ziele, Routinen | 8 | 9 | 9 | 8 | 8 | 9 | 9 | 9 | 9 |
| Kalender | 8 | 8 | 9 | 8 | 7 | 9 | 8 | 8 | 9 |
| Ernährung | 7 | 8 | 8 | 8 | 7 | 9 | 8 | 9 | 8 |
| Einstellungen | 7 | 8 | 9 | 8 | 7 | 9 | 8 | 9 | 9 |

Schwächste Stellen: Ernährung und Schlaf haben lange Formulare. Die Einstellungen beginnen mit einer langen Liste. Im Kalenderraster sind die Plus-Knöpfe klein.

## Nicht begonnen

Anmeldung und geschützter Zugang kommen erst nach deiner Freigabe.

## Für Entwickler

- Browser-Fassung: Inhalt des ZIP ohne `android/` auf GitHub Pages legen.
- Android bauen: in `android/` `gradle assembleRelease` mit Android SDK 36. Für ein nachgebildetes Gerät `-Pemulator` anhängen.
- `android/app/test.keystore` ist nur ein Testschlüssel und öffentlich im Paket. Vor einer Veröffentlichung braucht es einen eigenen, geheimen Schlüssel. Updates müssen mit demselben Schlüssel gebaut sein, sonst muss die App neu installiert werden.
- Design: `assets/css/tokens.css` enthält alle Farben, Größen, Abstände und Zeiten.
