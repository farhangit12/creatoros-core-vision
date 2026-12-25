# CreatorOS design rules

Status: approved by the owner in the "Glass Peak" brief (2026-12-23). Every frontend change follows these rules; if a rule has to bend, say so in the PR.

Priority when rules conflict: accessibility and performance on low-end devices > clarity > calm > delight.

## 1. What we are designing

- **User:** a solo creator who makes videos, posts and thumbnails for a living and works fast, on a laptop or a phone.
- **Job:** go from idea to published piece without juggling five tools.
- **Feeling:** calm, soft, sharp. A quiet workspace that feels modern and premium, never busy.
- **Inspiration only:** two reference images set the mood (a luminous daybreak for light, a glowing night sky for dark). We take the atmosphere, not the layout, imagery or wording. The result must be recognisably our own.

## 2. Principles (from Material 3, Apple HIG and Meta's public guidance)

1. One job per screen. One primary action. Everything else steps back or lives behind a menu.
2. Hierarchy comes from size, weight, colour and space, not from boxes. No cards inside cards. No borders on everything.
3. Consistency beats novelty: the same pattern looks and behaves the same everywhere.
4. Show less, reveal on demand (progressive disclosure). Dense data goes in a details view.
5. Every state is designed: loading (skeleton), empty, error, success, offline.
6. Content first. Chrome (bars, borders, badges) is quiet.

## 3. The Glass Peak: two times of day, one system

One liquid-glass mountain. Light is dawn sky, dark is the night sky; switching theme turns day into night while the mountain stays still. Both share layout, type, spacing, motion and components. Only the tokens change.

| Role (token)                 | Light      | Dark      |
| ---------------------------- | ---------- | --------- |
| background                   | #F6F7FB    | #080C15   |
| sheet (work surface)         | white      | #0C111B   |
| pane (glass on the sky)      | white, 86% | navy, 78% |
| surface (card on the sheet)  | #F3F4F9    | #151B29   |
| surface-2 (inside a surface) | tint, 6%   | tint, 8%  |
| foreground                   | #1A2036    | #EDF1FA   |
| text-muted                   | #535C78    | #A3AEC6   |
| accent-brand                 | #4656A6    | #8FA9F0   |
| accent-warm                  | #A84A37    | #F0A48C   |
| primary (main button)        | #1A2036    | #EDF1FA   |

- About 90% neutral, 8% accent, 2% warm. One accent focus per screen.
- **One sharp world on every page.** A sky and a glass mountain on separate layers (`public/hero/`, one theme and one size at a time): 70 to 165 KB for the two on phones and normal screens, up to about 340 KB on sharp laptop screens. Never blurred, never cut off while scrolling. Add the `horizon` class to a page wrapper.
- **Only the landing page moves its background.** Scrolling lifts the mountain faster than the sky, until its slopes fill both sides of the page. No separate cloud layer: the cut-out clouds did not match the sky and were removed. It is CSS `transform`/`translate` only: no video, WebGL or canvas. Off with reduced motion; weak devices keep it, because it costs almost nothing. Inside the app the background stays still, because people work there.
- **Words never sit on the picture unprotected.** Only short white text may (headline, greeting, icon labels), over the shade at the top. Everything else sits on a solid `sheet` (work) or a `glass` pane (panel, dock, dashboard cards, footer). `paper` turns normal theme colours back on inside them.
- **Home is the open sky; every other page is one solid work surface.** Cards on it use `bg-surface`, things inside a card `bg-surface-2`. No glass inside glass. Panes turn solid when the person prefers reduced transparency.
- Colours are named tokens (`src/styles.css`). No raw hex in components.
- No gradient text, neon or purple gradients. No small label above a heading.
- The theme follows the saved setting, with a manual switch on public pages and in the profile menu.

## 4. Typography

- Geist everywhere. One phrase in Instrument Serif italic in each public page's headline, never inside the app.
- Self-host variable fonts as WOFF2 subsets, `font-display: swap`, 90 KB total budget.
- Fixed scale (rem): 12, 14, 16, 18, 22, 28, 36, 48, 64. Body 16 (14 in dense app tables). Line height 1.5 for text, 1.1 to 1.2 for headlines. Text lines 65 to 75 characters.
- Balanced headlines (`text-wrap: balance`). Numbers use tabular figures.

## 5. Layout and space

- **Studios and AI Chat share one layout.** Left panel: that page's options, rarely used ones under "More options", and a row of page icons at the bottom. Main area: title, one box saying what you are making with its price and one main button, then results, then the editor. On a phone, or with the panel closed, an "Options" button opens the same controls.
- **Home is a greeting, the command bar in the middle, and one slow row of shortcuts** (it stops under the pointer, a finger or keyboard focus). No cards, numbers, icons or page dock. The bar moves to the bottom when a page opens, and the page grows out of it. Numbers and recent work live in Analytics.
- **Analytics:** one period switch on top steers everything below it. One accent colour, no legend. Every chart also has its numbers as text or a table. Days are UTC.
- **Paid features are not drawn on plans that lack them**; Billing lists what each plan adds. Prices are on the button (hover) and in Help. The screen speaks up only when there aren't enough credits.
- **No dead space.** An empty list is one slim row, never a tall box. Empty studios show recent real work and platform tips. One or two results share the row with the editor.

- 8 px grid. Spacing steps: 4, 8, 12, 16, 24, 32, 48, 64, 96. More space above a heading than below.
- Content width: 1120 px marketing, 1280 px app. Side gutter at least 16 px.
- Density limits: at most 1 primary and 2 secondary actions in a view header; at most 7 items in a toolbar or nav group; at most 3 stat tiles in a row; lists group items under headings.
- Mobile first: design the phone layout first. No horizontal scrolling. Touch targets at least 44 px with 8 px between.
- **Corners** (owner, 2026-12-25): gently rounded, from one token (`--radius` in `src/styles.css`): 12 px on fields and buttons, 16 px on bars, 20 px on cards in the app. The home page, sign-in and Settings are softer (`soft` class). No pill shapes inside the app, except the command bar and the model button under it. Sharp corners were tried and rejected.
- **No sparkle or magic-wand icons.** A create button says what it does in words.
- The page icons on the left of the top bar and the four buttons on the right have no panel: plain white, 20 px, 2 px lines. The top bar shows the sky (`sky-strip`), so they stay readable while the page scrolls.
- Three shadow levels. Elevation is tonal first, shadow second.

## 6. Motion (minimal and meaningful)

- Durations: 120 ms (hover, press), 200 ms (reveal, small move), 320 ms (page and panel). One easing curve: ease-out (cubic-bezier 0.22, 1, 0.36, 1). Exits are faster than entrances.
- Animate transform and opacity only, plus blur on the command-bar glow. Never animate width, height or layout.
- One signature moment per page (the landing hero settles in; the home greeting resolves; the command bar glows when focused). Everything else is a plain, quick state change.
- Scroll reveals are one shared fade-and-lift, play once, and the content is visible without them.
- Respect reduced motion (all motion off) and low-power devices (static atmosphere when the device reports 4 cores or fewer, 4 GB memory or less, data-saver on, or reduced motion).
- Ambient motion pauses when off-screen or when the tab is hidden.

## 6b. The 19 UX and animation principles (owner-supplied list) and where each applies

Used only where it helps the person; every motion respects reduced motion and low-power mode, and is interruptible (CSS transitions, never locked keyframes on controls).

| #   | Principle                 | Where                                                                                            | Phase         |
| --- | ------------------------- | ------------------------------------------------------------------------------------------------ | ------------- |
| 1   | Rolling numbers           | credit balance and usage counts change by counting, not jumping                                  | 2             |
| 2   | Staggering                | hero lines, steps, capability rows, chips (90 ms apart)                                          | 1 done        |
| 3   | Exaggeration              | mascot hover/tap overshoot easing, used on mascots only                                          | 1 done        |
| 4   | Shared element transition | sign-in <-> sign-up card morph (View Transitions)                                                | 1 done        |
| 5   | Origin awareness          | panels open from the control that opened them (command bar results, menus)                       | 2             |
| 6   | Morph                     | command bar grows into its results panel; page panels reflow, not teleport                       | 2             |
| 7   | Scroll snap               | template and style pickers only; never on page scroll                                            | 3             |
| 8   | Squash and stretch        | mascots squash on hover/tap, then settle                                                         | 1 done        |
| 9   | Rubber banding            | bottom sheets and drawers on touch                                                               | 2             |
| 10  | Labor illusion            | AI generation shows real steps ("reading your memory", "drafting"), only steps that truly happen | 3             |
| 11  | Doherty threshold         | every action gives feedback under 400 ms (pressed state, spinner, optimistic update)             | all           |
| 12  | Anticipation              | buttons dip before acting; arrow leans forward                                                   | 1 done        |
| 13  | Skeleton screens          | app pages and lists while data loads, shaped like the final content                              | 2, 3          |
| 14  | Fitts's law               | 44 px minimum targets, primary action large and near the thumb on phones                         | all, nav done |
| 15  | Von Restorff effect       | one accent per screen: the primary action and the italic headline phrase                         | all           |
| 16  | Change blindness          | after a command, a short note says what opened and offers Undo                                   | 2 done        |
| 17  | Interruptible motion      | a new command or click retargets running motion instead of waiting                               | all           |
| 18  | Peak-end rule             | landing closes on the mascot trio; finished generations end on a clear "done" moment             | 1 done, 3     |
| 19  | Fling                     | swipe a card/sheet away with inertia on touch                                                    | 3             |

## 6a. App shell and command bar (the main idea)

- **Left panel:** where work is kept (Projects, Files, Content Planner, Library, Knowledge Base, Agents), with AI usage, Settings and the account at the bottom. It can be closed; the choice is remembered with "Preferences" consent. On phones it is a bottom sheet.
- **Page icons:** where work is made. A slim dock at the top of every page but Home, a grid in the phone sheet.
- **One command box** floats at the bottom of every signed-in page. In AI Chat it is a small button. Ctrl/Cmd+K and the top search button open the same box. On phones the open box moves to the top, clear of the keyboard.
- It matches known commands, projects and files on the device: instant and free. AI is offered only when nothing fits, with its credit cost shown; the words are filled into AI Chat and the person presses Send.
- It only opens places. It never changes or deletes anything. Undo returns to the previous page.
- Its soft light shows only while it has focus.
- **A sentence sets up the studio.** "Write a 10 min YouTube script about night trains in a friendly tone" opens Script Studio with topic, platform, length and tone filled in (`src/lib/brief.ts`: on the device, free). Nothing is generated until the person presses the button.
- **What goes where:** the left panel holds what changes how you view or set up the page (navigation, filters, settings, actions). The workspace holds what you make or read.
- **The page reorganises, it doesn't reload.** The chosen icon grows into the workspace and shrinks back into its icon; the left panel's content swaps in the same moment. Frame and content change together (`useShownPath`), clicks pass through, 320 ms at most, and pages are fetched ahead so there is nothing to wait for.

## 7. Mascot

- One main character, a soft blob friend with a small spark, as one inline SVG under 3 KB, with moods: idle, thinking, done.
- Used in: the home greeting, empty states, loading, errors, login and sign-up. Never in dense tables, forms or toolbars, and never on every screen.
- Decorative for assistive tech (hidden), with the state also in text.
- No name. Used only where it helps (see above), never as decoration.

## 7a. AI Memory as a "second brain"

- The AI Memory screen is a web of what the AI knows: "You" in the middle, one bright coloured hub per topic, and one white light per real note or file, spread through space with thin lines. Turn it, tilt it, zoom it (mouse, touch, keyboard and buttons).
- **Only real data.** Small lights are the parts of a file the AI can read. A line joins a note to its topic, or two notes that share uncommon words; more links make a note bigger. The faint stars behind it are only sky. All of it is worked out on the device (`src/lib/memory-tree.ts`, `src/lib/memory-map.ts`): no AI call, no cost, nothing stored.
- Choosing a topic or a light turns it to the front and opens a card with its notes (edit, delete, linked notes, Ask in AI Chat). The left panel holds "Add a note".
- One 2D canvas (`src/components/app/memory-map.tsx`), no 3D library. It turns slowly until touched (never with reduced motion or on weak devices; there is a stop button), draws only when something moves and stays dark in both themes so the lights glow. This is the only canvas in the app.
- The list view holds everything the map does, for screen readers and anyone who prefers it.

## 8. Performance budget (low-end devices are a requirement)

- JavaScript added per route: 30 KB gzipped or less. New dependency (an animation library) only if CSS cannot do the job, and only with approval.
- Landing page: one hero, one section, footer. Largest content paint 2.5 s or better on slow 4G with a 4x slowed CPU; layout shift under 0.1.
- No video, autoplay, WebGL, decorative canvas, parallax or scroll-jacking.
- Images modern formats and lazy-loaded below the fold, with reserved space.
- Every phase is measured in a throttled browser run and the numbers go in the PR.

## 9. Accessibility

- Body text contrast 4.5:1 or more, large text 3:1, in both themes.
- Full keyboard use, visible focus ring, logical focus order, labelled controls, errors next to the field and announced.
- Colour never carries meaning alone. Text can zoom to 200 percent without breaking.

## 10. Copy

- Use the product's own words. Buttons name their action. Errors say what went wrong and how to fix it. No hype, no filler, no invented claims or numbers.

## 11. What we refuse (anti "vibe-coded")

Default purple gradients; emoji as icons; identical icon-heading-text card grids as page structure; nested cards; decorative glass and glow outside the command bar; gradient text; stock-looking centred hero with a floating dashboard screenshot; numbered section labels; a coloured bar on one side of a card; fake testimonials or stats; lorem ipsum.

## 12. How each phase ships

1. Phase 1: login, sign-up and landing. Phase 2: home with the command bar. Phase 3: Chat and the studios. One branch and one PR per phase.
2. Each phase: build from tokens only, then check desktop and phone, light and dark, keyboard, reduced motion, and a throttled performance run. Screenshots and numbers go in the PR.
3. No merge without the owner saying so. Existing behaviour and sign-in logic must not change; this is visual and interaction work.

## 12a. Nothing gets lost

- Redesign is visual and interaction work only. Every existing page, section, feature, setting, link and piece of copy that exists today must still exist afterwards, unless the owner explicitly approves removing it.
- Before each phase I list what exists today on those screens (the parity checklist) and tick it off in the PR. Anything I can't keep goes to the owner first.

## 13. Decisions settled by the owner

- Rules approved. Small animation library allowed when CSS can't do the job (still under the budget in section 8).
- No named mascot, used only where needed.
- Fonts: the editorial look of the owner's "boardroom" reference: a tall, tight serif headline with one italic accent phrase in colour, over a clean sans for text. Palette and everything else from these rules, not from the reference.

## 14. Decisions still open

- Final palette values for Daybreak and Nightfall (proposed on build, approved by owner on the first screenshots).
- Final choice of the serif (to be shown on the first screenshots).
