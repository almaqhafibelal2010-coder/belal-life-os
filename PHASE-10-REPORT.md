# Project Infinity — Phase 10: Personal AI Core

## User-selected direction
- Architecture: hybrid
- Scope: AI core first
- Priority: Personal Intelligence
- Permissions: limited, with user confirmation for writes

## Implemented
- New local-first AI core (`src/data/ai-core.js`).
- Data-minimized context builder using aggregate counts and bounded goal/assessment summaries.
- Deterministic local question answering for tasks, learning, training, goals and weekly overview.
- AI workspace (`INFINITY AI`) reachable from the More page.
- Controlled action proposal: `Aufgabe: ...` proposes a new task. It is created only after the user presses Confirm.
- Strict action allowlist; no delete/update/bulk actions.
- Optional same-origin `/api/ai` adapter, gated by explicit per-request consent and server-side configuration.
- No provider API key, external endpoint, raw journal text or full profile is shipped in frontend context.
- Phase 10 CSS and offline cache integration.

See `docs/AI-BACKEND-CONTRACT.md` for the required secure server contract.\n\n## Important limits
- A real model is NOT connected in this static GitHub Pages build. The local core is deterministic and should not be described as a large language model.
- The cloud adapter is a contract for a future secure backend. It only calls same-origin `/api/ai` when `window.LifeOSAIConfig` explicitly enables that exact path.
- No server-side provider implementation, API key, Supabase project or hosting function is included. Do not put an API key in GitHub Pages or browser JavaScript.
- Limited action permissions currently mean one action only: create a task after explicit confirmation.
- No automatic background transmissions or changes.
- Full browser/device visual testing remains outstanding.

## Validation
- `npm run check` covers Phase 1–10 deterministic tests, syntax checks, HTML references, PWA cache files and security boundaries.
