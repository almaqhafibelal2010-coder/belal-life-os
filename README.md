# Belal Life OS — Project Infinity

This package contains the Project Infinity application through Phase 23. It preserves the existing feature logic, local data key and JSON data format while adding a modular interface, analytics, simulations, integration foundations, security checks and a deeper local-first Personal Intelligence engine.

## Project structure

```text
index.html                 App shell and semantic markup
assets/css/tokens.css      Design tokens: every colour, size, radius and duration
assets/css/modules.css     Layout of the individual modules
assets/css/components.css  Shared cards, buttons, forms, lists and charts
assets/css/shell.css       Sidebar, header and mobile navigation
assets/css/dashboard.css   Start page
assets/css/studio.css      INFINITY AI page
assets/css/motion.css      Animations, switched off by reduced motion
assets/fonts/              Inter (SIL OFL 1.1), served locally
src/main.js                Module bootstrap / application entry point
src/legacy-app.js          Existing feature logic (classic-script compatibility layer)
src/core/utils.js          Shared date, formatting and utility functions
src/data/store.js          Data core: the only access to the stored data, protected mode
src/data/integrity.js      Structure check, sets damaged entries aside
src/data/backups.js        Automatic copies in IndexedDB (last seven days of use)
src/data/history.js        Time of completion for tasks, progress of goals
src/data/calendar.js       Appointments of one day
src/data/query.js          Eight read-only queries with one result format
src/data/ai-models.js      Language models, device rules, hashes of every model file
src/data/local-ai.js       Device check, download, start, stop and deletion of a model
src/data/ai-worker.js      Runs WebLLM beside the page
src/data/chat-router.js    Fixed rules that understand a message and plan queries or research
src/data/chat-facts.js     Turns results and sources into facts and a finished answer
src/data/research.js       Online research, the only module that contacts other servers
src/data/answer-guard.js   Checks every sentence of the model
src/data/chat-core.js      One conversation: rules, facts, model, checks
src/ui/chat.js             View "Gespräch" with model management and releases
assets/vendor/web-llm/     WebLLM 0.2.89 (Apache 2.0), loaded only when a model is used
src/ui/data-safety.js      Recovery page and list of copies in the settings
src/data/reasoning-engine.js  Intent, domain and period detection
src/data/evidence-ai.js    Evidence packs, coverage rules, evidence panel
src/data/ai-core.js        Personal analysis, local answers, gateway client
api/ai.js                  Serverless OpenAI gateway (disabled by default)
api/_evidence-guard.js     Server-side evidence and answer checks
src/data/exercise-catalog.js    Exercises with main and assisting muscles (single source)
src/data/muscle-intelligence.js Sets per muscle, trends, plan comparison
src/ui/muscle-studio.js    Muscle page (Athlete OS)
src/ui/body-3d.js          WebGL body viewer, loaded on demand
src/ui/muscle-map-2d.js    2D fallback map
assets/models/body.bin     Body model, built by scripts/build-body-model.mjs
scripts/                   Automated checks (npm run check) and the model builder
src/core/format.js         Shared German number and date texts
src/data/health-core.js    Shared rules for all health modules (windows, minimum samples)
src/data/training-, sleep-, nutrition-, hydration-, routine-, recovery-intelligence.js  One module per area
src/data/health-review.js  Overall analysis across all areas
src/data/health-texts.js   One wording for the page and INFINITY AI
src/data/food-catalog.js   Food table, own foods and food groups (single source)
src/ui/health-studio.js    Page "Health & Performance"
src/data/studio.js         AI Intelligence Studio: scope, six kinds of analysis, results
src/data/studio-series.js  Figures over time, comparisons and developments
src/data/studio-history.js History of analyses (settings.aiStudio)
src/ui/studio.js           Page "INFINITY AI"
src/ui/dashboard.js        Start page
src/ui/shell.js            Navigation, header and page directory
src/ui/command.js          Command centre: search, actions, all modules
src/ui/motion.js           Entrance, counting and tick animations
src/ui/charts.js           One chart component for all pages
src/ui/icons.js            Shared inline SVG icon registry
sw.js                      Versioned offline cache (Phase 23)
manifest.webmanifest       PWA metadata
icon-192.png               PWA icon
icon-512.png               PWA icon
assets/icon/               App icon: vector sources, 1024 px, maskable, Apple and favicon versions
scripts/build-icon.mjs     Draws the vector sources of the icon
```

## Data compatibility

- Current storage key remains `belal-life-os-v3`.
- Legacy fallback remains `belal-life-os-v1`.
- Existing JSON fields and feature handlers were not intentionally renamed.
- Personal school, schedule, goal and performance details were removed from the public default seed. Existing local records continue to load from the v3 key.
- Back up data from Settings → Export before deploying the new package. Keep that JSON backup private. When deploying on the same origin and browser, the existing v3 localStorage records are loaded automatically. A fresh browser/device starts with blank personal records until you import your backup.
- The current project remains local-first; this refactor does not add cloud sync or accounts.

## Deploy to GitHub Pages

Upload the **contents** of this folder to the repository root, preserving the folder structure.
Do not upload only `index.html`; the CSS and JavaScript files are required.

After deployment, refresh the site. The service worker cache has a new version so it can
replace the prior app shell. If the older version remains visible, close installed app tabs
and refresh the website once while online.

## Important privacy note

GitHub Pages is public when the repository is public. Do not put private backups, health data,
passwords, tokens, or API secrets in this repository. Browser-local data is not automatically
published by this package, but any data committed as a file becomes public.

## Phase 2 interface changes

- Sidebar navigation is grouped into Command, Body & Performance, Mind & Growth, and Life Operations.
- A Project Infinity system rail now identifies the local-first environment.
- The new `infinity.css` layer adds the dark glass / emerald-cyan visual system, responsive layout refinements and keyboard focus states.
- Existing page routes, delegated click handlers, data storage and feature renderers remain in place.
- The offline cache includes the new stylesheet and uses a new cache version.

## Migration boundary

The shared utilities, defaults/persistence and SVG icons are ES modules. The existing
feature layer is intentionally loaded as a classic script for the initial migration,
because its historical renderer overrides include repeated function declarations.
Those feature modules can be separated incrementally in later phases after regression
tests exist for each area. The existing feature layer is still the largest remaining
refactoring target; this first package establishes safe module boundaries without claiming
that every feature has already been extracted.


## Project Infinity — Phase 3

The Digital Twin module is a read-only projection of existing dated records across eight life domains. It provides date-window filtering, a merged timeline, coverage indicators, and explicit data-quality notes. See `PHASE-3-REPORT.md`.


## Project Infinity — Phase 4: Personal Intelligence

The Intelligence Studio is a local, deterministic analysis layer with six lenses, equal-period comparisons, trend charts, exploratory correlations, and explicit data coverage. It reads stored records only and does not upload data. See `PHASE-4-REPORT.md` for the method and test details.


## Project Infinity — Phase 5: Future Lab

The Future Lab provides deterministic learning, time-budget, savings and training-volume scenarios over 4, 12, 26 or 52 weeks. Results are assumption-based scenarios, not predictions. Saved snapshots remain local in `settings.futureLabScenarios`. See `PHASE-5-REPORT.md`.


## Project Infinity — Phase 6: Cloud & Integrations

Phase 6 adds a local-first sync contract, backup format validation, local data diagnostics,
revision/conflict planning, and a Supabase SQL/RLS migration template. The Integrations page
now distinguishes local storage, manual Huawei CSV import, and not-yet-configured cloud
services. No cloud requests or Google OAuth flow are active until a backend is configured,
secured, and tested. See `docs/PHASE-6-CLOUD-SETUP.md`.


## Project Infinity — Phase 7: Release Quality Assurance

Phase 7 adds repository-level integrity checks for local assets, manifest metadata, service-worker cache entries, application entry points, and privacy boundaries. Run `npm run check` before publishing. These static and deterministic checks do not replace browser testing on a real Android device or live provider verification. See `PHASE-7-REPORT.md`.


## Phase 8 — Command Center

The dashboard now includes a deterministic Command Center layer. It consolidates recorded tasks, overdue items, study sessions, workouts, goals, upcoming assessments, and recent data coverage. Recommendations follow transparent priority rules and remain local to the browser. The feature does not use an AI service, does not transmit data, and does not invent missing measurements. The existing storage key and record schema are preserved.


## Phase 9 — Obsidian Forest Design System

Phase 9 delivers a visual refresh across the existing application without changing
the underlying record schema or page renderers. The new design layer harmonizes
navigation, page hierarchy, cards, buttons, forms, dashboard surfaces and the
Phase 8 Command Center. It introduces a restrained forest/stone palette, more
consistent typography and spacing, clearer interaction states, reduced visual
noise, and a floating mobile navigation dock with safe-area support.

The stylesheet is loaded after the legacy runtime stylesheet so it can reliably
override earlier visual rules. It is included in the Service Worker precache for
offline use. The prior local-first data architecture and existing routes remain
unchanged.


## Phase 10 — Personal AI Core
Phase 10 adds a local-first AI workspace. It summarizes recorded Life OS data without sending it anywhere, answers supported questions with deterministic local analysis, and can propose a new task that is created only after explicit confirmation. A future cloud model can be connected only through a same-origin `/api/ai` backend gateway with per-request consent. Never store provider API keys in the public frontend. See `PHASE-10-REPORT.md`.


## Phase 12 — OpenAI Gateway Foundation

Phase 12 adds a Vercel-compatible serverless endpoint for the OpenAI Responses API. It is disabled by default and requires an exact origin allowlist, a valid Supabase session, a single-user allowlist, server-side secrets, per-request user consent, and bounded request/response sizes. The frontend never contains an OpenAI API key. The current package does not yet include a complete Supabase sign-in adapter, so live OpenAI requests remain unavailable and local analysis continues to work. GitHub Pages alone cannot run the API function; deploy the package to a serverless host before considering activation. See `docs/PHASE-12-OPENAI-SETUP.md`.


## Phase 13 — Personal Memory

- User-controlled local-first memory stored additively under `settings.personalMemory` in the existing Life OS store.
- Categories: goals, preferences, training, nutrition, schedule, context and other.
- Up to 80 entries; each entry is limited to 240 characters.
- No automatic extraction from chat history. Users add and delete entries explicitly.
- Memory is included in the structured AI context only when the user explicitly consents to an individual cloud request.
- Memory entries are untrusted context, not system instructions.


## Phase 14 — Explainable Reasoning Engine

Phase 14 adds deterministic intent routing across training, recovery, nutrition, hydration, habits, learning, tasks, finance and table tennis. It selects relevant domains, detects common time windows, reports the data evidence available for each selected domain, flags missing data, and labels confidence based on coverage and sample sufficiency. Local AI answers now include a compact reasoning summary. This is an explainability/orchestration layer, not a live GPT model; no additional data is sent to OpenAI. See `PHASE-14-REPORT.md`.


## Phase 15 — Evidence-Based AI

Every question now gets its own evidence pack: key figures from the domains and the period the question asks for, with source dates, gaps, contradictions and a rule-based coverage rating. Local answers have three parts (documented facts, interpretation, limits) and an evidence panel shows the basis. A cloud request transmits only this pack and never the general AI context. The gateway derives the scope again from the question, rebuilds the pack from a fixed catalogue and returns only answers whose citations and numbers match the evidence. Phase 15 also corrects the Phase 14 routing. See `PHASE-15-REPORT.md` and `docs/AI-BACKEND-CONTRACT.md`. No live OpenAI request has been made and nothing has been deployed.


## Phase 16 — Interactive 3D Anatomy & Muscle Intelligence

The Athlete OS page now has a 3D body with 17 selectable muscle groups and a 2D map as fallback. One exercise catalogue replaces four separate name rules. Direct and indirect sets are counted separately and never added, missing entries stay missing, and the plan is compared with the log week by week without judging gaps. Unknown exercises can be assigned by the user (`settings.exerciseMuscles`). The viewer uses plain WebGL without a library and is loaded only when the page is opened; the model is original work generated by `scripts/build-body-model.mjs`. Local answers and evidence packs include values per muscle. See `PHASE-16-REPORT.md`. It has not been tested on a real phone and nothing has been deployed.


## Phase 17 — Personal Health & Performance Intelligence

A new page brings training, nutrition, sleep, drinks, routines and recovery together. Each area is a pure module that returns the same structure (period, records, dates, gaps), and `health-review.js` combines them: what is documented, what changed, what may be related, what is missing and how certain that is. Averages need at least 3 values, comparisons between days at least 5 days per group. There is no recovery score, no energy target, no diagnosis and no supplement advice. Drinks and check-ins can be recorded again, and forms no longer store presets as if they were answers. All new data fields are additive. See `PHASE-17-REPORT.md`. It has not been tested on a real phone and nothing has been deployed.


## Phase 18 — Midnight Luxury design and Personal AI Intelligence Studio

One design system replaces 14 stylesheets that had been layered on top of each other: midnight navy and graphite surfaces, champagne gold only for the active or newest thing, locally served Inter, one icon set and one chart component. The phone has its own navigation and layouts. The INFINITY AI page is now a studio with six kinds of analysis (quick, deep, trend, comparison, data audit, planning), a choice of areas and period, structured results with figures, charts, limits and sources, a data overview, and a history that can be switched off and deleted (`settings.aiStudio`, additive). Everything is calculated on the device. The evidence format sent to the gateway is unchanged (version 17.0). See `PHASE-18-REPORT.md`. No live OpenAI request has been made, it has not been tested on a real phone and nothing has been deployed.


## Project Infinity — Phase 19: Data core

Unreadable data is never overwritten, the last seven days of use are copied automatically, and
eight read-only queries answer questions about the stored data. See `PHASE-19-REPORT.md`.

## Project Infinity — Phase 20: Sign-in and conversation (replaced)

Phase 20 used a paid provider behind a server. Phase 21 removed that server part, see
`PHASE-20-REPORT.md` for history only.

## Project Infinity — Phase 21: Local language model and online research

The conversation runs without any paid service, key or server. A language model (optional) runs in
the browser through WebGPU, free sources are searched with search terms only, and all figures come
from the eight queries. Without WebGPU or a model everything except free conversation still works.
Tested devices, limits and model quality: `PHASE-21-REPORT.md`. Tests: `scripts/chat-test.mjs`.

## Project Infinity — Phase 22: Understanding questions and connecting areas

`src/data/insights.js` calculates answers that need several areas: free time, priorities, study
plan, training plan, load and recovery, forecast, weekdays, changes and the overall situation.
They work without a model. Questions are only answered from entries if they ask for them, and
values from the wrong period are rejected. Results and limits: `PHASE-22-REPORT.md`.

## Project Infinity — Phase 23: Android app and the Horizont design

`android/` holds a small native shell: a WebView with the pages of this repository and LiteRT-LM
running Gemma 4 E2B on the phone. `src/data/native-ai.js` is the page side of the bridge.
All colours, sizes, spacing and timings are in `assets/css/tokens.css`; `src/ui/shell.js` and
`src/ui/command.js` are the navigation and the command centre, `src/ui/motion.js` the animations.
Installation, test results and limits: `PHASE-23-REPORT.md`.
