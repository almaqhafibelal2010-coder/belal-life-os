# Phase 12 — OpenAI gateway foundation

## What this phase adds

- A Vercel-compatible serverless endpoint at `api/ai.js` using the OpenAI Responses API.
- Server-side API key handling only; no provider secret is present in frontend files.
- Fail-closed activation: the endpoint returns 503 until all required environment variables are present and `LIFEOS_GATEWAY_ENABLED=true`.
- Exact origin allowlist, Supabase session validation, and a single-user allowlist (`LIFEOS_ALLOWED_USER_ID`).
- Explicit per-request consent remains required in the frontend.
- Phase 15: only a validated evidence pack is accepted, and only answers that pass the evidence checks are returned.
- Timeouts: 5 s for the session check, 23 s for the model, inside the 30 s function limit.
- Context/message size limits, bounded output, no-store responses, no prompt/token logging, and neutral error messages.
- `store: false` on the Responses API request.
- Age-aware response instructions for training, nutrition, sleep, hydration and supplement topics.

## Important deployment boundary

GitHub Pages cannot execute `api/ai.js`; it only hosts static files. The project must be deployed to a host that supports serverless functions (this package includes a Vercel function layout). The frontend must be served from the same origin as `/api/ai`.

The current Life OS package does not yet include a complete Supabase sign-in screen/session implementation. Therefore the OpenAI gateway is deliberately **not active**. The frontend expects a future authenticated adapter:

```js
window.LifeOSAIConfig = { enabled: true, endpoint: '/api/ai' };
window.LifeOSAuth = { getAccessToken: async () => 'valid-supabase-access-token' };
```

Do not put a real token in static source. `LifeOSAuth` must be supplied at runtime by a real sign-in integration and return the current user's Supabase access token. Without it, the frontend stays local-only.

## Required server environment variables

See `.env.example`. Set these as encrypted variables in the backend host dashboard, not in GitHub. `LIFEOS_ALLOWED_ORIGIN` must be the exact deployed origin; `LIFEOS_ALLOWED_USER_ID` must be the intended signed-in user's UUID. Keep `LIFEOS_GATEWAY_ENABLED=false` until authentication, privacy notice/consent, and platform-level rate limiting and spend controls have been reviewed.

`OPENAI_MAX_OUTPUT_TOKENS` is optional (256 to 4000, default 1800). Reasoning tokens count against it. If answers end with `model_response_incomplete`, raise it and check the cost. The selected model must support structured outputs (`text.format` with `json_schema`) in the Responses API.

## Security limitations before production

- The endpoint validates a Supabase session by calling `/auth/v1/user` and then checks one allowed user ID.
- Configure provider-level rate limiting and hard spend limits before enabling the gateway. This function intentionally does not pretend an in-memory serverless counter is a durable rate limiter.
- Confirm the applicable OpenAI terms, parental/guardian permission where required, privacy/legal basis for processing personal data, and age-appropriate safeguards before any real personal data is sent.
- Do not use the endpoint for diagnosis or treatment decisions. GPT output is advisory and must be checked.
- The current frontend's local analysis remains available when the gateway is disabled.

## Test

Run `npm run check`. The phase 12 tests exercise disabled-by-default behavior, origin rejection, missing authentication, user allowlisting, request validation, successful mocked Responses API calls, and absence of frontend secrets. No live OpenAI request is made by the test suite.
