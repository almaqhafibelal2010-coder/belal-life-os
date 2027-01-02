# Project Infinity — Phase 12 report

## Scope
OpenAI Responses API gateway foundation, without activating external data transfer.

## Implemented
- Added `api/ai.js`, a Vercel-compatible serverless handler calling `https://api.openai.com/v1/responses`.
- Added fail-closed environment configuration. `LIFEOS_GATEWAY_ENABLED` must explicitly equal `true` and all server variables must exist.
- Added exact origin allowlisting.
- Added Supabase Auth session validation via `/auth/v1/user` and an explicit single-user UUID allowlist.
- Added message/context size limits, bounded model output, `store: false`, `Cache-Control: no-store`, and non-sensitive error responses.
- Added age-aware system instructions for personal training, nutrition, sleep, hydration and supplement topics.
- Updated frontend gateway adapter to require both explicit per-request consent and a runtime authentication adapter (`LifeOSAuth.getAccessToken`).
- Kept the API key exclusively in server environment variables; no real key or token is included in the repository.
- Added Vercel function configuration, environment-variable template, deployment guide, `.gitignore`, and phase report.
- Updated the interface and offline cache version to 12.0.

## Verification
`npm run check` runs the existing regression suite plus mocked gateway tests. The mocked tests cover disabled-by-default behavior, origin rejection, missing/invalid authentication, user allowlisting, request validation, oversized context rejection, Responses API payload construction, and successful response parsing. No live OpenAI API request was made.

## Not yet active
- No OpenAI API key is configured.
- No backend deployment exists.
- No Supabase sign-in UI/session adapter is included yet.
- No live provider request was performed.
- Platform-level rate limiting and spend limits must be configured before enabling.
- The current GitHub Pages site has not been changed.

## Important constraints
GitHub Pages is static hosting and cannot execute this serverless function. The backend must be deployed to a compatible host and served on the same origin. Do not enable the gateway until authentication, user consent, privacy requirements, age-appropriate safeguards, rate limits and spend controls have been reviewed.
