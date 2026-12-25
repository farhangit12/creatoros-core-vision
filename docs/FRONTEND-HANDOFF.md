# Frontend redesign + production plan — handoff

> Written before the redesign was built. It is built now; section 1 and the order of work are history. Section 3 (what goes where) still applies.

Written 2026-12-23 so a new session (cloud or local) can continue without the chat history. Read `CLAUDE.md`, `docs/RULES.md`, `PRODUCT.md`, `docs/DESIGN-RULES.md` and `docs/UI-PARITY-LEDGER.md` first. The owner's three hand-drawn sketches are not in the repo; they are described below in words.

## 1. Where things stand

- Branch `claude/frontend-phase1` (not merged, no PR). Done: landing + auth restyle, two themes (`.world` scope, rose-white light / indigo "aurora" dark), three mascots (one shared blob shape, no names, used only where needed), dashboard command bar (`src/lib/intent.ts`, `home-command-bar.tsx`), UI parity ledger.
- Step 1 of the "Glass Peak" redesign is built (see `docs/DESIGN-RULES.md` 3 and 6a). Not done: per-studio panels, AI Memory tree, every other page.
- The palette and hero pictures are the owner's Glass Peak choice. Do not change them without asking.

## 2. Owner's sketch brief (interpreted; owner said "just my gist, not fixed — add or change what suits, place things in the right places")

- **Landing:** animated hero, three pill buttons top-right in the nav, tagline "Writings & design", a row of buttons at the bottom.
- **Auth:** split page; left = designs relevant to the services (the three mascots), right = auth card. Reference for fonts and layout only: tall condensed serif headline (Instrument Serif) with one italic accent phrase over a clean sans.
- **App:** a **floating left panel** (logo + toggle at the top) and a **workspace** to its right.
  - Top-right cluster: search, feedback (+), profile menu (Profile, Settings, Help & FAQ), notifications.
  - Workspace shows **floating labelled icons**: Dashboard, Analytics, AI Chat, Script Studio, Image Studio, Thumbnail Studio, AI Memory.
  - **Command bar docked at the bottom** of the workspace. Typing a command ("script studio") reorganises workspace + panel into that studio; "open AI memory space" shows the AI-memory linkage tree.
  - Normal left panel: Projects, Files, Content Planner, Library, Knowledge Base, AI usage & credits; bottom: account row + gear → Settings.
  - **AI Chat panel:** New chat pinned at the top (most used); then a compact "This chat" row with Export / Clear / Delete (Delete asks to confirm); then search and the scrolling chat history. Owner delegated this choice on 2026-12-23.
  - **Script Studio panel** (sketch): content type, aspect ratio, duration, tone, hook, "…". "Same procedure for Image Studio and Thumbnail Studio."
- **Caution (owner, verbatim intent):** no existing scope, button, feature, function or sub-feature is removed or changed. The redesign is a new interface and experience only.

## 3. Placement rule and table

Rule: the left panel holds what changes how you view or configure the thing you are in (navigation, filters, settings, actions). The workspace holds the content you make or read.

| Place | Contents |
|---|---|
| Left panel, normal | Logo + toggle; Organise (Projects, Files, Content Planner, Library); Intelligence (Knowledge Base, Agents); bottom: credits meter → AI usage, account row, Settings gear |
| Profile menu | Profile, Settings, Billing & plan, AI usage & credits, Help & FAQ, theme toggle, Sign out |
| Floating icons | Dashboard, AI Chat, Script/Image/Thumbnail Studio, AI Memory; muted "Soon" icons for unbuilt pages (Analytics, Video Studio, Templates, Repurpose, Brand Kit, Automation) — never fake charts |
| Chat panel | New chat; "This chat" row (Export conversation, Clear messages, Delete chat); search; chat history (pin, rename, delete); tone select |
| Script panel | Platform, Content type, Duration, Tone, Language, Creativity, Audience, multi-option (paid-locked today). Topic, Generate, editor, AI actions and Export stay in the workspace |
| Image panel | Platform, Use case, Aspect ratio, Style, Variations, Reference image (paid-locked). Prompt, text overlay, results, editing tools stay in the workspace |
| Thumbnail panel | Platform, Aspect ratio, Style, Variations, Reference. Title, results, overlay, undo/redo, adjustments stay in the workspace |
| AI Memory | Topic filter, add memory, tree/list toggle in the panel; the "second brain" tree in the workspace (real data only, list fallback, single lightweight SVG, no physics) |
| Projects / detail | All / Favourites / Archived, search, Create project; detail: 8 tabs as vertical list + actions |
| Other pages | Files, Planner, Library, Knowledge Base, Agents, AI usage, Billing, Settings, Profile: panel = filters/sections/actions, workspace = content (see ledger) |

Script Studio has **no** aspect-ratio or hook input today. Do not add them unless the owner approves (RULES §3.3).

Floating icons: large launcher on home; on every other page a slim dock, so the workspace stays uncluttered. Owner delegates pure aesthetic choices: pick the best option and record it (2026-12-23).

Phones: panel becomes an "Options" bottom sheet; floating icons become a grid. Same routes everywhere so deep links, back and refresh work. Page-to-page "morph" = View Transitions with fade fallback. Motion CSS-only, off for reduced motion and low-power.

## 4. Ground rules for this work

- Every control in `docs/UI-PARITY-LEDGER.md` (546 items, 43 files) must exist and work; each redesign PR ticks its part. The ledger is machine-scanned: dynamic labels show as "…", option lists as "(…)" — re-check each page by hand.
- Placeholder pages stay visibly "Not available yet". No fake data.
- Budget: ≤30 KB gzip extra JS per route; no WebGL/video/parallax.
- UX/animation principles list (19) and where each applies: `docs/DESIGN-RULES.md` §6b.

## 5. Order of work

1. **Phase 0 (this commit):** rules and docs installed.
2. **Phase 1 — audit, no feature changes:** check everything against `RULES.md`; clear junk per RULES §3.5 in its own commit; fix the dev-hydration bug (`node:crypto` reaching the client from `src/lib/ai/providers/image/cloudinary-upload.ts`) and the slow full lint.
3. **Phase 2 — production gaps (RULES §13), one branch each, with tests:** (a) ownership/validation tests on DB-backed server functions using a throwaway Neon branch; (b) webhook reliability; (c) free-quota guards; (d) Turnstile + per-IP limits; (e) health + uptime; (f) legal pages, AI disclosure, retention; (g) CI gates (required checks, a11y, bundle size, prompt evals); (h) backup/restore drill + preview environment.
4. **Phase 3 — redesign steps:** 1 shell, panel modes, launcher, docked command bar, top-right cluster · 2 AI Chat + Script Studio · 3 Image + Thumbnail Studio · 4 AI Memory tree · 5 Projects, project detail, Files, Planner, Library · 6 Knowledge Base, Agents, AI usage, Billing, Settings, Profile · 7 landing + auth polish with real hero images.

Each unit: inspect, plan, implement, test, verify, document; separate approvals for commit, push, PR, merge, deploy, migration.

## 6. Waiting on the owner

- Confirm `POLAR_SERVER` is not `production` in Vercel (hosting decided: stay on Hobby, sandbox payments — RULES §13.11).
- Hero images / palette direction (free generators).
- Accounts and settings only the owner can create: Cloudflare Turnstile keys, a Neon test branch, backup confirmation, a free uptime monitor, GitHub branch protection / secret scanning / Dependabot alerts, deletion of old remote branches, archiving `creatoros-ai`, a Resend sending domain.
