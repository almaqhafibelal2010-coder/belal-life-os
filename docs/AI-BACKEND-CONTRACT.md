# Infinity AI: backend contract (Phase 17, unchanged in Phase 18)

The frontend is static and local-first. It holds no model API key and never calls a model provider. Without a configured backend it answers locally.

## When a request is sent

The browser calls `POST /api/ai` on the same origin only if all of these are true:

1. `window.LifeOSAIConfig = { enabled: true, endpoint: '/api/ai' }` is set by a trusted deployment.
2. `window.LifeOSAuth.getAccessToken()` returns a session token.
3. The user ticked the consent box for this one request. The box is cleared as soon as the request starts.
4. The question names a recognisable topic and there is at least one matching record.
5. The device is online.

## Request

```json
{ "message": "Analysiere mein Training der letzten 28 Tage", "context": { "evidencePack": {
  "version": "17.0", "domains": ["training"], "periodDays": 28, "end": "2026-12-26",
  "cards": [{ "id": "TRN-01", "value": 8, "n": 8, "first": "2026-11-30", "last": "2026-12-24", "basis": "recorded" },
            { "id": "TRN-10", "index": 1, "name": "Brust", "value": 24, "basis": "derived" }],
  "coverage": [{ "domain": "training", "activeDays": 8, "records": 24, "detail": true, "last": "2026-12-24" }],
  "notices": [{ "code": "previous-empty", "domain": "training" }],
  "notes": [{ "category": "training", "text": "Montags kein Training", "date": "2026-12-16" }] } } }
```

Browser and server must run the same version. A pack with another version is rejected (422), so deploy the app and `api/` together.

**Training metrics since version 16.0:**

| ID | Meaning |
| --- | --- |
| TRN-24, TRN-25 | Plan exercises due in the evaluated calendar weeks, and how many of them have a matching entry |
| TRN-30 | Direct sets per muscle (main muscle) |
| TRN-31 | Indirect sets per muscle (assisting muscle) |
| TRN-32 | Days since the last direct entry per muscle |

TRN-30 to TRN-32 are only included if the question covers at most three domains. One exercise can count for several muscles, so these values must not be added up. The model instructions say the same. A pack holds at most 140 cards.

**Added in version 17.0:**

| IDs | Meaning |
| --- | --- |
| TRN-40 to TRN-48 | Moved weight, reserve, effort, training time, rest, weeks with entries, longest gap, documented and planned sets per muscle |
| SLP-08 to SLP-12 | Variation and usual time of falling asleep and waking up, difference on weekends |
| REC-01 to REC-11 | Check-ins, stress, soreness, energy, rest days, series of training days, stated feeling per session |
| REC-20 to REC-25 | Points to look at. They repeat recorded values and are sent only if their rule applies |
| REC-30 to REC-33 | Clear differences between groups of days (at least 5 days each) |
| NUT-06 to NUT-11, HYD-05 to HYD-08 | Nutrients with known values, variety, meals per day, single drinks, unusually high entries |
| HAB-04 to HAB-06 | Check-ins, only as totals for "Routinen" and "Supplement-Check-ins" |

The domain `recovery` is new. A question that names recovery, rest days or sore muscles also selects `sleep` and `training`, because recovery cannot be described without them. "Stress" alone selects only `recovery`. Clock times are transmitted as minutes since midnight and shown as `23:30 Uhr`.

Labels, units and explanations are not transmitted. Both sides take them from the catalogue in `src/data/evidence-ai.js`.

**Not included:** journal text, profile, meal texts and notes, training notes, booking titles, task and goal titles, opponents, names and notes of routines, names of own foods. Free text is limited to exercise names, subject names (60 characters, no markup) and matching memory notes.

**Memory notes** are sent only if their category fits the question: `training`, `nutrition` (nutrition, hydration), `schedule` (tasks, learning), `goal` (goals). The categories `preference`, `context` and `other` stay on the device. Notes are not evidence and cannot be cited.

## Server checks, in this order

| Check | Error |
| --- | --- |
| Method, activation, configuration | 405, 503 |
| Exact origin, size, bearer token | 403, 413, 401 |
| Supabase session and the one allowed user | 401, 403, 503 |
| JSON, message length, context size | 400, 413 |
| Evidence pack | 422 |

The server runs the intent detection again on the question. Domains and period must match its own result. It rejects unknown fields, metrics, names and notices, values outside the catalogue limits, dates outside the period and duplicate IDs. It recalculates the coverage rating.

The server cannot check whether a number is true, because the original records never leave the device.

## Model call and response

The model must return `facts` (text and evidence IDs), `interpretation` and `limits` through a strict JSON schema. The server then checks:

- All three sections are present.
- Every fact cites at least one ID from this pack.
- Every number and date in a fact occurs in the evidence it cites (rounding is allowed).
- A missing entry is not presented as "did not happen".
- There are no supplement dosages, diet instructions, fixed amounts to drink or diagnoses.

One violation rejects the whole answer (502). The browser then shows the local analysis.

```json
{ "answer": "Dokumentierte Fakten\n- … [TRN-01]\n\nEinordnung\n- …\n\nGrenzen der Aussage\n- …",
  "sections": { "facts": [{ "text": "…", "evidence": ["TRN-01"] }], "interpretation": ["…"], "limits": ["…"] },
  "model": "…" }
```

**Limits of these checks:** a valid citation with a matching number does not prove that the sentence interprets it correctly. Numbers written as words are not checked. The interpretation section is only checked for unsafe content and invalid IDs. The word lists for unsafe content are a safety net, not a guarantee.

## Coverage levels

These are fixed rules, not probabilities.

| Data | Good | Partial | Below that |
| --- | --- | --- | --- |
| Sleep, recovery, nutrition, hydration, habits | at least 60 % of days and 5 days | at least 20 % of days and 3 days | insufficient |
| Training, learning | at least 2 days per week and 3 days | at least 0.5 days per week and 2 days | insufficient |
| Finance, table tennis | at least 8 entries | at least 3 entries | insufficient |
| Tasks, goals (current state) | at least 3 entries | at least 1 entry | none |

"Good" drops to "partial" if the data is stale or if training has no set details. Stale means the last entry is older than 7 days (sleep, recovery, nutrition, hydration, habits), 14 days (training, learning), 30 days (finance) or 60 days (table tennis).

The overall rating is good if every domain is good and there are no contradictions, partial if at least half of the domains are good or partial, and otherwise insufficient.

## Actions

The browser supports one confirmed action: create a task for today. The model cannot trigger it. The server has no write access to user data.

## Still required before production

- Durable rate limiting and a spending limit at the provider. The function does not include a rate limiter.
- A real sign-in that supplies `LifeOSAuth`.
- Review of provider terms, age requirements and the legal basis for processing personal data.
- A test with a real model. All provider calls in the test suite are mocked.
