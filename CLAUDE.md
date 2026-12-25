# Cognition AI — Project Context

Short, current summary for Claude Code. **The rules live in `docs/RULES.md` — read it before any work and follow it.**
Phase-by-phase history lives in `docs/BUILD-HISTORY.md`. Design rules live in `docs/DESIGN-RULES.md`; the list of every UI control that must survive the redesign is `docs/UI-PARITY-LEDGER.md`. Operations runbook: `docs/OPERATIONS.md`. Product brief: `PRODUCT.md`.

**Maintenance rule:** update this file only when work is completed + verified + approved. Keep it under ~150 lines; depth goes to `docs/`.

## Non-negotiables (one line each; details in `docs/RULES.md`)

1. **Free tier only.** No paid plan, add-on, overage or card-on-file anywhere — never even offered as an option. Limits are solved by design (caching, quotas, graceful "limit reached", free fallbacks).
2. **RULE 0 — never delete or damage data** (DB rows, files, branches, history) without explicit, specific confirmation. Applies in every environment.
3. **Security > Correctness > Maintainability > Performance > Aesthetics.** Flag any trade-down.
4. **No fake completion, no mock data, no invented numbers.** Unbuilt things show an honest "Not available yet".
5. **Existing features, buttons and sub-features are never removed or changed** by a redesign. A redesign changes look and layout only.
6. **New features/sub-features: propose first, build only after approval.**
7. **Commit, push, PR, merge, deploy and DB-migration are each separate approvals.** Never touch `main` directly.
8. **Secrets** only via env vars; never printed, logged or committed. The owner's personal details (email, name) never go into commits, PRs or external requests.

## Repos and branches

- **`farhangit12/creatoros-core-vision`** — the real product. `main` = production (Vercel auto-deploys), `https://creatoros-core-vision.vercel.app`. Work happens on `claude/*` or `feature/*` branches; PRs only when asked; merge only on an explicit "merge".
- `farhangit12/creatoros-ai` (Next.js rebuild) — **abandoned**, do not work there.
- Keep `claude/session-tuih7n`, `feature/v1-functional` (frozen — do not push), `platform/vercel`. Other old `claude/*` and `dependabot/*` branches are awaiting owner deletion; I cannot delete branches.

## Stack (all free tiers — see RULES §2)

TanStack Start (React) + Vite · Nitro preset `vercel` (Node runtime) · better-auth + Drizzle ORM + Neon Postgres (`creatoros-ai` project, `aws-ap-southeast-1`) · Groq (primary text) + OpenRouter `:free` (fallback) · Cloudflare Workers AI (images + embeddings) + Cloudinary (image/file storage) · Resend (email, REST via `fetch`) · Polar.sh (billing, sandbox-verified) · Sentry (errors only) · Vitest · GitHub Actions CI.

**Hosting (owner decided 2026-12-23: stay on Vercel Hobby, Polar in sandbox):** Vercel's free _Hobby_ plan is personal/non-commercial, and Vercel lists taking payments as commercial. Free-only means no Vercel Pro. Moving to Cloudflare Workers Free was checked 2026-12-23 and is **not a drop-in**: (1) email/password hashing (better-auth scrypt) measured ~76 ms CPU against a 10 ms limit, and weakening the hash is not acceptable; (2) the server bundle is ~2.5 MB gzipped (Vercel build) against a 3 MB limit; (3) the `pg` stall that caused the ~8 s delays returns unless the DB driver is replaced; (4) 100k requests/day hard cap. Page rendering itself measured ~3 ms warm. Cloudflare's terms reportedly allow commercial use (community reading, not confirmed officially). Hosting must be re-decided before any real payment is taken: do not migrate or switch Polar to production without the owner.

## Locked scope (carried over from the previous CLAUDE.md)

The nav (`src/lib/navigation.ts`) intentionally excludes Video Studio, Repurpose, Templates, Brand Kit, Automation, a standalone Notifications page and a standalone Upcoming page; their routes show "Not available yet". README/AGENTS-style module lists are stale — do not re-add these from them. AI Memory, Knowledge Base and Agents are in scope (owner-approved 2026-12-13). Billing is an Account-group destination (Free/Pro/Scale). Notifications live as a topbar dropdown. Home (`/dashboard`) is only a greeting, the command bar and shortcuts; numbers and recent work are in Analytics (owner, 2026-12-24). The redesign may _surface_ unbuilt modules as muted "Soon" items but must not fake them.

## Commands

`npm run dev` (port 8080, or the next free one) · `npm test` (Vitest) · `npx tsc --noEmit` · `npm run build` · `npm run test:db` and `npm run check:a11y` (need a local Postgres) · `npm run check:size` · `npm run smoke-test` (needs `BASE_URL`) · `npm run lint`.

## Database rules (strict)

Neon is shared production data. Never apply a migration in one step: inspect → write ONE additive-only SQL file → show it and stop → run only after explicit approval of the SQL _and_ any runner script (BEGIN/COMMIT, ROLLBACK on failure, secrets via `process.env["KEY"]`) → re-query the live DB to verify → report and stop. The Neon MCP is read-only. `drizzle-kit push/generate` do not work here (base tables pre-date Drizzle). Applied migrations: `0002`–`0003`, `0005`–`0012` (all additive; the owner ran `0012` on 2026-12-24).

## AI architecture (summary; detail in `src/lib/ai/` and RULES §8)

UI → `src/lib/server/ai/*` (session-scoped, Zod-validated) → `src/lib/ai/{text,image}-service.ts` → `registry.ts` (operation → provider/model + fallback) → `providers/*` (only these read provider keys). `router.ts` falls back on 429/5xx/404. Text: Groq `openai/gpt-oss-120b`, then the backups listed in `registry.ts`. Credits: 1 = 1,000 tokens, held then settled (`src/lib/server/credits.ts`); prices and plan limits only in `src/lib/credits.ts` and `src/lib/ai/image-size.ts`. Images: Cloudflare `flux-2-klein-4b` → Cloudinary. Embeddings: Cloudflare `bge-base-en-v1.5` (768 dims) with a lexical fake when no key. RAG, AI Memory and Agents (allow-listed tools, approval for `save_memory`, saved traces) exist. If Cloudflare returns a bare 401, check that the token is still active in the Cloudflare dashboard before re-diagnosing.

## Current state (as of 2026-12-25; from `docs/BUILD-HISTORY.md`, not re-verified end to end)

- **Working:** landing, auth (Google; email/password for existing accounts only until there is a sending domain, see `src/lib/email-delivery.ts`; TOTP 2FA), Home, Analytics, Chat (streaming, real Stop), Script / Image / Thumbnail Studio, Library, Files, Content Planner, Projects, AI Memory, Knowledge Base, Agents, AI Usage, Billing (credit ledger, Polar), Settings (incl. data export), Profile, feedback + `/help`, CSP/security headers, audit log, structured logger + Sentry, DB-backed rate limits, `/api/health`.
- **"Not available yet" placeholders:** Video Studio, Templates, Repurpose, Brand Kit, Automation, Upcoming, Notifications page.
- **Tests:** unit tests (`npm test`), database tests (`npm run test:db`), page-size and accessibility checks. All run in CI.
- **Not confirmed live:** real embeddings, streaming on Vercel, data export, shared rate limit, agent runs, Google login on better-auth 1.7.30.
- **Name:** Cognition AI since 2026-12-25 (before: CreatorOS). Browser storage keys, storage folders, the repository and the live address keep the old name on purpose.
- **Look ("Glass Peak"):** built on every page. Rules: `docs/DESIGN-RULES.md`.

## Open items

1. Owner to confirm `POLAR_SERVER` is not `production` in Vercel; re-decide hosting before taking real payments.
2. Owner chores I cannot do: delete old remote branches; enable branch protection, secret scanning, Dependabot alerts; confirm a Neon backup; archive `creatoros-ai`; Resend sending domain (free plan needs a verified domain for real delivery).
3. Needs the owner's yes to delete: the unlinked `/notifications` and `/upcoming` routes, and the handover notes in `docs/HANDOVER.md`.
