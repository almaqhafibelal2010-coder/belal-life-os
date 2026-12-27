# Project Infinity — Phase 6: Cloud & Integrations

## Current implementation state

This phase adds a local-first sync contract, backup validation, local-data diagnostics,
conflict planning, and a Supabase PostgreSQL/RLS migration template. It does **not**
claim that cloud sync, Google OAuth, or automatic Huawei Health synchronization is active.
No network requests are made by the sync foundation.

## Security model

- The browser stores only the user's local Life OS data until a backend is deliberately configured.
- A future Supabase browser client may use only the project's public/publishable (anon) key.
- Never expose a `service_role`, database password, OAuth client secret, or other private key.
- Apply `supabase/migrations/0001_lifeos_private_data.sql` and verify Row Level Security before enabling any client.
- Every remote row is keyed by `auth.uid()`; policies restrict read/write/delete to that user.
- Before sync, implement authenticated requests, revision checks, backup-before-merge, schema migration, retry handling, and logout/cache clearing.
- Do not use last-write-wins for the whole JSON document: conflicts require a reviewed merge.

## Setup boundary

A real cloud account, OAuth provider configuration, redirect URLs, and project credentials
must be created and tested by the account owner with appropriate guardian involvement where
required by the provider's age and account rules. Do not bypass age restrictions. Keep all
private credentials out of this public repository.

## Huawei Health

The existing CSV import remains a manual import bridge. It is not a Huawei API integration
and does not run in the background. Automatic import requires an officially supported API
or a trusted export workflow and explicit permission.

## Validation

`npm run check` validates the local sync contract and existing Life OS modules. Browser/device
visual testing is still required after deployment; static checks do not prove cloud security
or a live provider connection.
