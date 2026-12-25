# Operations Runbook

Practical, repeatable steps for deploying, verifying, and recovering this
app — written down so they don't only live in one person's head or in
CLAUDE.md's session-by-session narrative. This doc is the answer to the
readiness audit's "deployment process documented", "production smoke test
defined", "migration/rollback procedures documented", "RPO/RTO defined",
and "backup restore procedure documented" items.

## Deployment

1. `npx tsc --noEmit` — must be 0 errors.
2. `npm run build` — must complete cleanly; produces `.output/server` and
   `.output/public`.
3. Review `git status`/`git diff` — confirm the change is scoped to what was
   intended, no secret values in the diff.
4. Merge to `main` via PR -- Vercel builds and deploys `main` automatically
   (Preview deployments run on every PR). Wait for the Vercel status to turn
   green on the merge commit.
5. The smoke test (below) runs by itself after every production deploy.
6. Check Sentry and the Vercel logs for a few minutes after deploy for
   unexpected errors.

**Rollback**: in the Vercel dashboard, open Deployments, pick the previous
good deployment and choose "Instant Rollback" (or revert the merge commit on
`main`). It only reverts _code_ -- it does not undo a database migration (see
Migrations below). The free plan goes back one production deployment only, and
new merges stop going live until you undo the rollback or promote a newer deployment.

## Production smoke test

Run `node scripts/smoke-test.mjs` with `BASE_URL` set to the target:

```
BASE_URL=https://creatoros-core-vision.vercel.app node scripts/smoke-test.mjs
```

Checks `/`, `/login`, `/privacy`, `/api/health`, and
`/api/auth/get-session` each return their expected status code. Exits
non-zero on any failure, so it's CI/script-friendly.

## Uptime monitoring

`.github/workflows/live-check.yml` runs the smoke test after each production deploy and every 3 hours. If it
fails three times in a row it opens an issue called "Live site check failed", assigned to the owner,
which GitHub emails about. The issue closes itself when the site is back.

- Every 3 hours, not more often: every check wakes the Neon database for at least 5 minutes, about 5 of the
  100 free compute hours a month (Neon docs, checked 2026-12-23).
- GitHub runs scheduled jobs late or skips some when busy, so an outage can take over three hours to show.
- GitHub turns scheduled jobs off after 60 days without repository activity. Turn it back on under
  Actions -> Live site check.

## Static asset caching

Handled by Vercel: hashed `/assets/*` files are served with long-lived
immutable caching automatically -- no config needed here.

## Database migrations

Standing policy (also in CLAUDE.md — this section formalizes it, doesn't
change it):

1. Inspect the live schema (Neon MCP, read-only) and `src/db/schema.ts`
   before writing anything.
2. Write one additive-only SQL file in `drizzle/` (no `DROP`/`TRUNCATE`/
   `DELETE`/type changes/table recreation).
3. Show the exact SQL, confirm it's additive, stop for approval.
4. Show the runner script too (reads the exact reviewed file, wraps in
   `BEGIN`/`COMMIT` with `ROLLBACK` on any failure, reads secrets via
   `process.env["KEY"]`, never prints them).
5. Apply only after explicit approval of both.
6. Re-query the live DB afterward to confirm exactly the expected change and
   nothing else.

**Rollback**: because every migration here is additive-only (new
tables/columns, never destructive), "rollback" in practice means writing a
new corrective migration through the same process above, not reverting a
transaction. No destructive down-migration has ever been written or run
against this database. If a migration needs to be undone, treat it with the
same care as any other schema change — write and review the exact `DROP`/
`ALTER` SQL rather than assuming it's safe.

## Recovery objectives (RPO / RTO)

Measured from the real Neon project (`creatoros-ai`, org
`org-young-wildflower-65815643`) via `describe_project`, not guessed:

- **RPO ≈ near-zero within a 6-hour window.** Neon's point-in-time recovery
  retention for this project is `history_retention_seconds: 21600` (6
  hours) on the current free tier — any point in the last 6 hours can be
  restored to. Data older than 6 hours ago, if it's since been overwritten
  or deleted, is not recoverable.
- **RTO: drilled for real (2026-08-23), exact duration not timed.** The
  restore steps below were actually performed against a real scratch
  branch (`backup-drill-test`, point-in-time restore, auto-deleted after 1
  day) — not just estimated. A read query against it returned real,
  sensible data (a user count consistent with the restore timestamp
  chosen). What's confirmed: the mechanism works end-to-end, and branch
  creation felt fast enough in practice that nobody thought to time it
  precisely — so "a few minutes" remains the working estimate, now
  backed by one successful real run instead of pure inference. A future
  drill that actually stopwatches branch-creation-to-queryable would
  upgrade this from a working estimate to an exact number.
- **Cloudinary-hosted assets** (uploaded files, AI-generated images/
  thumbnails) have no separate backup/PITR at all — Cloudinary's own
  platform durability is the only protection.

## Backup restore — manual steps (Neon MCP here is read-only, can't do this automatically)

1. Go to the Neon console → project `creatoros-ai` → Branches.
2. Create a new branch from the `production` branch: pick "Branch data and
   schema from a past point in time" (not the plain "Branch data and
   schema" option, which just clones current HEAD) and choose a timestamp
   within the last 6 hours. Setting auto-delete to "After 1 day" means you
   don't have to remember to clean it up.
3. Get the new branch's connection string (pooled).
4. Point a throwaway local `.env`'s `DATABASE_URL` at it (never the real
   `production` branch) and run a read query — either via Neon's own
   in-console SQL Editor (select the scratch branch first) or any
   Postgres client — to confirm the data at that point in time looks
   correct.
5. Delete the throwaway branch when done (or just let auto-delete handle it).

**Performed for real on 2026-08-23** (see the RTO note above) — confirmed
working end-to-end, not just documented in theory.

## Backups (outside Neon)

`docs/backup/backup.yml` is a GitHub Actions workflow for a separate **private** repository. Every day it
dumps the database, encrypts the dump (AES-256), decrypts and restores it into a throwaway Postgres to
prove it works, then keeps the encrypted file for 30 days. GitHub emails you when a run fails.

**Status: running since 2026-12-25** in the private repository `creatoros-backups`. The first run backed up the
live database, restored it into a test database and kept a 0.2 MB encrypted file.

Setup, if it ever has to be done again:

1. Create a new **private** GitHub repository, for example `creatoros-backups`.
2. Add `docs/backup/backup.yml` to it as `.github/workflows/backup.yml`.
3. In that repository, open Settings -> Secrets and variables -> Actions, and add:
   - `DATABASE_URL`: the Neon connection string, ideally for a read-only role.
   - `BACKUP_PASSPHRASE`: a long random password. Save it in a password manager too. **Without it no backup
     can be opened.**
4. Open Actions -> Database backup -> Run workflow, and check that it turns green.
5. Add GitHub (encrypted backups) to the list of services in `src/routes/privacy.tsx`.

Free limits: 500 MB of stored files on GitHub Free, so 30 days fit while one encrypted dump is under
about 16 MB; each run also counts as Neon data transfer. Lower `retention-days` if the dump grows.

Restore: download `database-backup` from the run and unzip it, create an **empty** Neon branch or
database (never restore over production), then:

```
gpg --decrypt --output db.dump backup.dump.gpg
pg_restore --exit-on-error --no-owner --no-privileges --dbname="<address of the empty database>" db.dump
```

Uploaded files and generated images live in Cloudinary and are not in this backup.

## Bot protection

- Sign-up is limited to 5 attempts per hour per IP address (`rateLimit.customRules` in `src/lib/auth.ts`).
- Cloudflare Turnstile checks sign-up, sign-in and password reset. **Off until both keys are set.**

Setup (owner): in the Cloudflare dashboard open Turnstile, add a widget (mode "Managed") for
`creatoros-core-vision.vercel.app`, set `VITE_TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY` in Vercel for
Production only, then redeploy. Test sign-in straight away in a private window. If it fails, delete both
variables and redeploy; that turns the check off.

## Free limits

The app emails `SUPPORT_EMAIL` once when a service reaches 80% of its free allowance and once at 95%, per
day or month (`src/lib/server/free-limits.ts`). If the email fails, the warning is still in the Vercel logs.

| Service        | Free allowance (checked 2026-12-23)                 | How it is measured                                                                                                          | When it runs out                                                                                          |
| -------------- | --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Cloudflare AI  | 10,000 neurons a day, about 86 full-size images     | Image costs in our database                                                                                                 | Image tools pause plan by plan (Free at 70%, Pro at 90%, Scale at 95%) until midnight UTC, with a message |
| Groq           | Set per account and model: console.groq.com, Limits | Tokens in our database against `DAILY_TEXT_TOKENS` (default 400,000), response headers and daily-limit errors               | Text AI pauses plan by plan as above; a busy model hands over to the next one                             |
| OpenRouter     | 50 free requests a day                              | Daily-limit errors                                                                                                          | Same                                                                                                      |
| Neon storage   | 1 GB                                                | Database size, at sign-in and before indexing                                                                               | At 95%, no new knowledge-base files                                                                       |
| Cloudinary     | 25 credits a month                                  | Cloudinary's usage API, at sign-in and before uploads                                                                       | At 95%, no new uploads or images                                                                          |
| Resend         | 100 emails a day, 3,000 a month                     | Not measured; a refusal is logged as an error                                                                               | Sign-up and reset emails do not arrive                                                                    |
| Neon compute   | 100 hours a month at size 1, 400 at size 0.25       | Estimated from how long Postgres has been awake (`trackDatabaseHours`), assuming size 0.25: set that as the maximum in Neon | Neon stops the database                                                                                   |
| Neon transfer  | 5 GB a month                                        | **Not measured**: check the Neon dashboard                                                                                  | Neon stops the database                                                                                   |
| Vercel, Sentry | See their dashboards                                | **Not measured**                                                                                                            | The service pauses                                                                                        |

Each person also has a daily share of credits (`PLANS` in `src/lib/credits.ts`), so nobody can use up the
shared allowance alone. Public pages are kept ready-made at Vercel's edge for a day (`PUBLIC_PAGES` in
`src/server.ts`); a new deploy replaces them at once.

What to do: find what is using it (AI Usage page, provider dashboard), delete data that is not needed, or
wait for the reset. Neon's own storage figure also counts history, so it can be higher than ours.

## Before selling plans

Paid plans are off (`CHECKOUT_ENABLED` in `src/lib/credits.ts`). Before turning them on:

1. Choose hosting that allows commercial use.
2. In Polar, set the Pro and Scale prices to the ones in `PLANS` (the sandbox products still say $29 and
   $79). Create a one-time product for extra credits at the price in `EXTRA_CREDITS`, and put its id in
   `POLAR_EXTRA_CREDITS_PRODUCT_ID`. The access token needs `orders:read`; the webhook needs `order.paid`,
   `order.refunded` and `customer.state_changed`.
3. Have AI capacity beyond the free allowance, then raise `DAILY_TEXT_TOKENS` and the image limit in
   `src/lib/server/credits.ts`. One Scale customer may use up to 1,000 credits (1,000,000 tokens) a day.
4. In the sandbox, with `CHECKOUT_ENABLED` on: buy each plan and a pack, refund the pack, cancel the plan.

## Checks on every change

- `npm run check:size`: JavaScript and CSS budgets. Run after a build.
- `npm run check:a11y`: opens 26 pages and the age question, dark on desktop and light on a phone, and checks WCAG 2.2 AA with
  axe-core. Needs a local Postgres. Open dialogs, keyboard use and screen readers are not covered.
- `src/lib/ai/prompts.eval.test.ts`: fails when a prompt changes. Read the difference, try it on the real
  model, then accept it with `npx vitest run -u`.

## Security log retention

Entries in `audit_log` older than one year are deleted permanently after each sign-in
(`deleteOldAuditEvents`). Owner decision, 2026-12-25 (it was 90 days). The answer to the age question
(`age_checked`) stays as long as the account.

## Someone says their age answer was wrong

The first answer counts. To let them answer again, once you are satisfied, find their id in the `user` table and
delete that one row: `delete from audit_log where id = 'age:<their user id>';`

## The picture check

Groq's `openai/gpt-oss-safeguard-20b` reads each picture request, then `openai/gpt-oss-20b` if it can't. When both
fail, only the word list decides, and the log says "Picture request was checked by the word list only". If that
appears all the time, Groq has probably retired the model: change `SAFETY_MODEL` in `src/lib/ai/models.ts`.

## Incident response (lightweight)

1. **Notice**: the "Live site check failed" issue (see Uptime monitoring), a Sentry alert, or a user
   report.
2. **Triage**: check Sentry and the Vercel function logs for live errors; check `/api/health`;
   check the AI Usage page for a spike in `failed` generations; check Neon's
   own dashboard for DB-side issues.
3. **Mitigate**: for a bad deploy, roll back in Vercel (see above). For a
   provider outage (Groq/Cloudflare AI/Cloudinary/Resend/Polar), there's
   usually nothing to do but wait — the text router already has an
   automatic fallback (a second Groq model, then OpenRouter); images/storage/email/payments do
   not have a fallback provider.
4. **Personal data involved?** Follow "If personal data leaks" in `docs/LEGAL.md`: the first deadline is 6 hours.
5. **Record**: write down what happened, when, root cause, and what fixed
   it — even a few lines in a running log (this file, or a dedicated one)
   beats nothing. No formal postmortem template exists yet; add one here
   once a real incident happens and this is actually exercised.

## Paid picture edits

The app checks the plan before it hands out an upscaled or background-free picture. Cloudinary itself still
answers addresses written by hand. Its "Strict transformations" setting stops that, but **don't turn it on yet**:
free edits, downloads, profile pictures and text printed on pictures use unsigned addresses and would stop
working. They would have to be signed first, and tested with the real Cloudinary account.

## Turning email sign-up back on

The app sends from Resend's test address, which only reaches the Resend account's owner. Once an own domain is verified in Resend:

1. Put an address on that domain in `FROM_ADDRESS` (`src/lib/server/email.ts`).
2. Set `EMAIL_DELIVERY_ENABLED` to `true` (`src/lib/email-delivery.ts`). That brings back the sign-up form, password resets and email changes together.
3. Change the two answers under "Getting started" on the Help page.
4. Sign up with an address that isn't yours and check that the email arrives.

Until then Google is the only way in for new people, so the Google consent screen must be published ("In production"), not in testing.
