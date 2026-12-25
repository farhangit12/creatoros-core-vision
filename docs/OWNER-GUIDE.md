# Owner's guide

How to look after CreatorOS AI without a developer or an AI helper. Written 2026-12-25. Buttons on other companies' websites move, so look for the nearest name.

**The app runs by itself.** Nothing here has to be done daily except reading your inbox.

## Where everything is

| What                                            | Where                                                                        |
| ----------------------------------------------- | ---------------------------------------------------------------------------- |
| The live app                                    | https://creatoros-core-vision.vercel.app                                     |
| Quick health test (should show `"status":"ok"`) | https://creatoros-core-vision.vercel.app/api/health                          |
| The code, checks and alerts                     | GitHub, `farhangit12/creatoros-core-vision`                                  |
| Hosting, keys, error logs, undoing an update    | [Vercel](https://vercel.com/dashboard)                                       |
| Database: accounts, chats, scripts, projects    | [Neon](https://console.neon.tech)                                            |
| Pictures and uploaded files                     | [Cloudinary](https://console.cloudinary.com)                                 |
| AI text, and the check of picture requests      | [Groq](https://console.groq.com), backup [OpenRouter](https://openrouter.ai) |
| AI pictures and search in the knowledge base    | [Cloudflare](https://dash.cloudflare.com)                                    |
| "Continue with Google"                          | [Google Cloud](https://console.cloud.google.com)                             |
| Emails                                          | [Resend](https://resend.com)                                                 |
| Error reports                                   | [Sentry](https://sentry.io)                                                  |
| Payments (test mode only, nothing is sold)      | [Polar](https://polar.sh)                                                    |

Turn on two-step sign-in for all of them, GitHub and Google first. Whoever gets into those can get into everything.

## What to do, and when

**Every day, 1 minute:** read your inbox and the spam folder. The promised times are below.

**Every week, 5 minutes**

1. Open the app, sign in, send one chat message and make one draft picture.
2. GitHub, Issues: is there one called "Live site check failed"?
3. Sentry: is there a new error that keeps coming back?
4. Is the last run in `creatoros-backups`, Actions, green?

**Every month, 10 minutes**

1. Neon: storage under 1 GB, compute hours and data transfer not near their limit.
2. Cloudinary: under 25 credits.
3. GitHub, Actions, "Live site check": if it says the workflow is disabled, press "Enable workflow". **GitHub switches it off after 60 days without changes to the code**, and then nobody tells you when the site is down.

**By 1 December 2027:** renew the date in `public/.well-known/security.txt`.

## When something is wrong

### The site doesn't open

1. Try it on another phone or network. If it works there, the problem is your connection.
2. Open the health test above.
   - **It shows `ok`:** the app and database work. Reload, or try a private window.
   - **It shows an error, but the home page opens:** the database is the problem. Open Neon and look for a message about a used-up limit or a suspended project.
   - **Nothing opens at all:** open Vercel and look for a message about a paused project or a limit.
3. Did it break right after an update? Undo the update (next part).
4. Otherwise it may be an outage at one of the companies. Look at their status page and wait.

### Undo a bad update

1. Vercel, your project, Deployments. Find the last good one marked Production.
2. Press its `⋯` menu, then "Instant Rollback". On the free plan you can go back **one** update only.
3. Check the site.

Two things to know: it undoes the code, never the data. And after a rollback, **new updates stop going live by themselves** until you choose "Undo Rollback" or promote a newer deployment.

To go back further, open the bad pull request on GitHub, press "Revert", and merge the new pull request it makes.

### AI doesn't answer, or pictures don't work

1. **Read the message on the screen.** A message about today's free allowance or your credits for today is normal: the allowance is shared by everyone and starts again at midnight UTC (5:30 in the morning in India).
2. **Only text fails:** look in Groq for a message about your key or your limits. If Groq is down, OpenRouter takes over, but only for about 50 requests a day.
3. **Only pictures fail:** look at Workers AI in Cloudflare. There is no backup for pictures.
4. **It still fails the next day:** the company has probably retired the model. Search the Vercel logs for `404` or `model`. The names are in the code:
   - Text: `src/lib/ai/models.ts` (`TEXT_MODEL`), with its backups in `src/lib/ai/registry.ts` (`TEXT_FALLBACKS`). Pick a replacement from [Groq's list](https://console.groq.com/docs/deprecations) and change the name.
   - The check of picture requests: `SAFETY_MODEL` in the same file. Pictures still work without it.
   - Pictures: `IMAGE_MODEL`. Get help with this one: another model needs other settings and has another price.

### A free limit is reached

The app is built to pause with a message, not to charge you. Wait for the reset (daily at midnight UTC, or monthly), or delete what you don't need. Don't add a card to any of these services unless you have decided to pay. The full table is under "Free limits" in `docs/OPERATIONS.md`.

### Someone can't sign in

Google is the only way in for new people. In Google Cloud, open Google Auth Platform, then Audience. It must say **In production**.

### Someone says the app thinks they are too young

Once you are satisfied that they are old enough, open Neon, SQL Editor. Put their email address in the first line's place:

```sql
select id, email from "user" where email = 'THEIR EMAIL';
```

It must show exactly one person. Copy the id into this, run it, and ask them to reload the page and answer again:

```sql
delete from audit_log where id = 'age:THEIR ID';
```

### Data was lost by mistake

**You have 6 hours.** Neon's free plan can only go back that far. Follow "Backup restore" in `docs/OPERATIONS.md`: it makes a copy from before the mistake and leaves the live database alone. For older data, get the newest file from `creatoros-backups` (kept 30 days) and follow "Backups (outside Neon)" there with a developer.

### A key leaked, or someone got in

1. Make a new key at that company, put it in Vercel (Settings, Environment Variables), and redeploy. Then delete the old key.
2. If people's data may have been seen, open "If personal data leaks" in `docs/LEGAL.md` **at once**. The first deadline is 6 hours.

A changed key or setting in Vercel only works after a redeploy: Deployments, newest one, `⋯`, Redeploy.

## Answering people

The time starts when the email arrives. Never ask for a password, and never send one person's data to another.

| They write about                                            | Do this                                             | By when                                                |
| ----------------------------------------------------------- | --------------------------------------------------- | ------------------------------------------------------ |
| Content that breaks the law or copies their work            | Say you got it. Then look, decide, and tell them    | 24 hours to confirm, 7 days to decide                  |
| An intimate picture of them, or anything that harms a child | Remove it first, then answer                        | At once, 48 hours at most (Indian rules can ask for 3) |
| Their own data: see it, correct it, delete it               | Point them to Settings, Account. Help if that fails | 30 days                                                |
| A security problem in the app                               | Thank them, ask how to repeat it, get a developer   | A few days                                             |

If you find sexual content about a child, don't copy or forward it. Report it to India's National Cyber Crime Portal, https://cybercrime.gov.in.

**Replies to copy**

> Thank you, I have received your report about [what]. I am looking at it now and will write to you again by [date, 7 days at most].

> I looked at your report about [what]. I have removed it. / I have not removed it, because [reason]. If you disagree, reply with anything I should know and I will look again.

> You can do this yourself at any time: open Settings, then Account. "Export your data" gives you a copy, and "Delete" removes everything. If you can't sign in, reply from the email address you signed up with and I will help you.

**Removing content by hand:** pictures and files are in Cloudinary, Media Library. Look twice before you delete: it can't be undone. Ask a developer if it is in the database.

## Changing something small yourself

For a word on a page or a model's name:

1. Open the file on GitHub and press the pencil.
2. Make the change and press "Commit changes". Choose **"Create a new branch and start a pull request"**, never straight to `main`.
3. Wait for the green ticks. Vercel adds a link to a private copy of the site: open it and look.
4. Merge. It is live a few minutes later. If it went wrong, undo it as above.

A red cross means it would break something. Close the pull request and get help.

## Never do these

- Merge pull request 50, or any red pull request. Automatic "Dependabot" ones can wait for a developer, except when GitHub shows a security alert.
- Run SQL you don't understand. `DELETE`, `DROP`, `TRUNCATE` and `UPDATE` can remove everything.
- Put a key or password in the code, an issue or a chat. The code is public.
- Turn on payments (`CHECKOUT_ENABLED`, or `POLAR_SERVER` set to `production`) before finishing "Before selling plans" in `docs/OPERATIONS.md`.
- Delete the Vercel, Neon, Cloudinary, Google or GitHub project.

## Still to set up

- [x] Backups: running every day since 2026-12-25 in `creatoros-backups`. Keep the backup password safe: without it no backup opens.
- [x] Neon: compute from 0.25 to 1 (set 2026-12-25). Go to 0.25 only if the month's hours pass 80 of 100.
- [x] Vercel: `POLAR_SERVER` set to `sandbox` (2026-12-25).
- [ ] Vercel: `SUPPORT_EMAIL` is your inbox, where the limit warnings go. The value is hidden; if unsure, set it again and redeploy.
- [ ] Accept the services' data processing terms (`docs/LEGAL.md`).
- [ ] Later: Turnstile keys against bots, and an own domain for emails.

## Getting help later

Any developer or AI coding tool can take over. Give them this:

> This is a live app with real users. Read `CLAUDE.md` and `docs/RULES.md` first and follow them. Work on a new branch, run all checks, and don't merge, change the database or delete anything without my clear yes. Everything must stay on free plans. The problem is: [what you see, where, and since when].
