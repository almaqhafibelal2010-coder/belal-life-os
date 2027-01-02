# Phase 20: Anmeldung und echtes Gespräch

Stand: 1. Januar 2027. Grundlage ist Phase 19. Einrichtung: `ANLEITUNG-KI-EINRICHTEN.md`.

## Was neu ist

- **Ansicht „Gespräch“** unter INFINITY AI: freie Unterhaltung mit Verlauf, auch über mehrere Nachrichten. Ohne eingerichteten Server steht dort „Noch nicht verbunden“, alles andere läuft wie vorher.
- **Nachsehen nur mit Erlaubnis:** Die KI kann acht lesende Abfragen anfordern, höchstens fünf pro Nachricht. Die App prüft die Freigabe des Bereichs, rechnet auf dem Gerät und sendet nur das Ergebnis. Stufen: Erlaubt, Jedes Mal fragen (Standard), Gesperrt. Finanzen sind anfangs gesperrt. Für Tagebuch, Profil und Notizen gibt es keine Abfrage.
- **Zahlen brauchen einen Beleg:** Der Server vergleicht jede Zahl, jedes Datum und jede Uhrzeit in Aussagen über die Person mit den Abfrageergebnissen und dem Gespräch. Fehlt der Beleg, muss die KI einmal nachbessern. Klappt das nicht, wird die Antwort nicht gezeigt. Unter der Antwort steht die Grundlage.
- **Anmeldung** für genau ein Konto. Zugangsdaten liegen in Cookies, die kein Skript lesen kann. Schlüssel liegen nur auf dem Server.
- **Tageslimit** in der Datenbank für Anfragen und Tokens. Kann es nicht geprüft werden, wird nichts gesendet.
- **Hilfe in Krisen:** Deutliche Formulierungen erkennt die App selbst und zeigt sofort Hilfsangebote, auch ohne Verbindung und auch in der Analyse.
- **Austauschbarer Anbieter:** OpenAI und Anthropic laufen über dieselbe Schnittstelle.

## Geprüft

- `npm run check` vollständig, darin 19 neue Prüfblöcke für beide Anbieter mit simuliertem Modell und simulierter Anmeldung.
- Ablauf im Browser (Chromium) in Desktop- und Handygröße: Anmelden, Zustimmen, Fragen, Erlauben, Ablehnen, Sperren, Ausfall, Neuladen, Löschen, Abmelden.
- Tageslimit in einer echten PostgreSQL-16-Datenbank mit nachgebauter Supabase-Anmeldung.

## Nicht geprüft

- **Ein echtes Sprachmodell, ein echtes Supabase-Projekt, Vercel und ein echtes Handy.** Ob die Antworten gut sind, ist deshalb offen.
- Das Ziel „mindestens 90 Prozent der 60 Testgespräche“ ist noch nicht gemessen. Die Gespräche stehen in `evals/conversations.json`, der Lauf in `scripts/chat-eval.mjs`. Er braucht einen Schlüssel und kostet geschätzt ein bis drei Dollar.

## Grenzen

- Die Belegprüfung findet falsche Zahlen, aber keine falschen Aussagen ohne Zahl. Stimmt eine Zahl zufällig mit einer anderen aus dem Ergebnis überein, fällt das nicht auf.
- Die Krisenerkennung auf dem Gerät kennt feste Formulierungen und übersieht Umschreibungen. Bei OpenAI prüft zusätzlich dessen Moderation. Bei Anthropic gibt es diese zweite Prüfung nicht.
- Der Verlauf liegt nur in diesem Browser. Die KI merkt sich nichts über ein Gespräch hinaus und kann nichts ändern. Das sind die Schritte 3 und 5.
- Die Freigabe für Jüngere ist nicht geklärt. Die Zustimmung verlangt deshalb Volljährigkeit und eigene Einträge.

## Dateien

Server: `api/session.js`, `api/chat.js`, `api/_auth.js`, `api/_provider.js`, `api/_chat-guard.js`. App: `src/data/chat-tools.js`, `chat-core.js`, `chat-api.js`, `src/ui/chat.js`. Datenbank: `supabase/migrations/0002_lifeos_chat_limit.sql`. Tests: `scripts/chat-test.mjs`, `scripts/chat-eval.mjs`, `evals/`. Die ältere Schnittstelle `api/ai.js` ist unverändert und bleibt aus.
