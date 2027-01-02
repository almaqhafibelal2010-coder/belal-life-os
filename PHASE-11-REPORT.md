# Project Infinity — Phase 11: Deep Personal Intelligence

## Goal
Expand the Phase 10 AI core from simple record counts into a traceable, local-first analysis system that relates the user's existing Life OS records across training, sleep, nutrition, hydration and habits.

## Implemented

### Training intelligence
- Reads the complete saved weekly training-plan template, including weekday, plan name, exercise, sets, rep range, rest time and optional planned weight.
- Separates planned sets from actual workout sessions and exercise logs.
- Aggregates recorded working sets by explicit or heuristically inferred muscle group.
- Reports logged training days, session types, weekly-average logged sets, sets per logged day, RIR coverage and unassigned exercise logs.
- Lists recorded exercise loads and compares first/latest values only when repetition labels match exactly.
- Matches planned and logged exercise names without treating missing logs as proof that a session was skipped.
- Flags possible pain-related words in notes for attention; this is not a diagnosis.

### Sleep and recovery
- Merges Huawei Health CSV sleep values with manual Life OS entries, with manual records taking precedence on the same date.
- Supports duration minutes, sleep minutes, sleep hours, and bedtime/wake-time estimates.
- Subtracts separately recorded latency and awake minutes from manual time-in-bed estimates; does not invent sleep stages.
- Reports average duration, coverage, nights below eight hours, nights in the 8–10-hour reference band, and available subjective quality labels.

### Nutrition intelligence
- Uses optional explicit food-group checkboxes and conservative keyword recognition for older free-text entries.
- Separates explicit tags, heuristic detection and unclassified meal records.
- Totals macro values only where the existing meal record actually contains them, and reports how many records have a complete set of values.
- Does not infer portion sizes, missing meals, personal calorie targets, nutrient adequacy or clinical deficiencies.

### Hydration intelligence
- Uses `waterByDate` as a day-level water total and reports average among recorded days, logging coverage and comparison with the app's own tracker setting.
- Explicitly states that other drinks and time-of-day distribution are not known and that the tracker setting is not a medical fluid requirement.

### Creatine check-in
- Reads the dedicated `supplementChecks` record and any pre-existing generic habit record.
- Deduplicates the same calendar date across both sources.
- Counts only active marks. It does not infer actual intake, recommend use, or state any dose.

### Cross-domain intelligence and interaction
- Supports 7-, 28-, 90- and 365-day analysis windows through natural-language prompt matching.
- Calculates exploratory Pearson correlations for sleep/energy, sleep/training sets, and water-tracker totals/training sets only with at least ten paired days and non-zero variation.
- Labels correlations as non-causal observations.
- Adds quick prompts for 7-, 28- and 90-day whole-system analyses and separate domain analyses.
- Adds visible data-coverage notes and a dedicated creatine check-in panel.

## Privacy and safety boundaries
- All calculations execute in the browser using existing Life OS data.
- The analysis builder does not mutate stored records.
- Raw journal text, full profile fields and raw meal notes are not copied into the AI context.
- The optional cloud adapter remains disabled unless a trusted same-origin `/api/ai` gateway is configured and the user explicitly consents per request.
- No provider API key is included in public frontend files.
- This is not a medical diagnostic tool. It does not provide supplement dosing or individualized diet, hydration or training prescriptions.

## Validation
- `npm run check` passed: Phase 1–4, Phase 5, Phase 6, Phase 8 and Phase 11 smoke tests; Phase 9 quality audit; Phase 11 security audit.
- The Phase 11 tests cover planned routines without workout logs, matching planned/logged exercises, sleep calculations, macro totals, food-group tagging, hydration coverage, creatine-check-in deduplication, period selection, privacy boundaries and non-mutation.
- `src/data/ai-core.js` passed `node --check`.
- `src/legacy-app.js` passed syntax checking in classic-script mode (the file intentionally contains repeated top-level declarations and is not an ES module).
- ZIP integrity is checked before delivery.
- A full visual browser test on a physical Samsung device has not been performed in this environment.

## Important limitation
Phase 11 improves structured personal analytics and deterministic question routing. It does **not** connect GPT or another real large language model. Free-form model reasoning requires a separately deployed, authenticated and secured backend, provider/age-terms compliance, server-side secrets, rate limits and data-retention controls. See `docs/AI-BACKEND-CONTRACT.md`.
