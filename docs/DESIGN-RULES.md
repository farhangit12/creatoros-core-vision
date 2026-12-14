# CreatorOS design rules

Status: proposed, awaiting owner approval. Nothing here is built yet. Every frontend change follows these rules; if a rule has to bend, say so in the PR.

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

## 3. Two worlds, one system

Both worlds share layout, type scale, spacing, motion and components. Only the tokens change.

- **Light, "Daybreak":** near-white soft surfaces on a pale sky wash (peach, lilac and aqua, very low saturation). Accent is a calm blue-violet. Text is deep ink, never pure black.
- **Dark, "Nightfall":** deep ink-blue (not pure black) with soft surfaces one step lighter. Accent is a luminous periwinkle with a warm amber as the second accent. Light comes from a few thin glowing lines, not particle clouds.
- The ambient atmosphere is drawn with CSS gradients and one small SVG, never photos, video, WebGL or canvas particles.
- Colours are named roles (background, surface, surface-raised, text, text-muted, accent, accent-text, success, warning, danger, border-subtle). No raw hex in components. Palette values are finalised at build time and contrast-checked in both themes.
- No gradient text. Emphasis is a weight, size or a single accent colour.
- The theme follows the device by default, with a manual switch that is remembered.

## 4. Typography

- Two families at most. Public pages (landing, login, sign-up): an editorial serif for display headlines plus the clean sans for text. Signed-in app: the clean sans only, for speed and density.
- One serif phrase in an accent colour per page is allowed, never repeated.
- Self-host variable fonts as WOFF2 subsets, `font-display: swap`, 90 KB total budget.
- Fixed scale (rem): 12, 14, 16, 18, 22, 28, 36, 48, 64. Body 16 (14 in dense app tables). Line height 1.5 for text, 1.1 to 1.2 for headlines. Text lines 65 to 75 characters.
- Balanced headlines (`text-wrap: balance`). Numbers use tabular figures.

## 5. Layout and space

- 8 px grid. Spacing steps: 4, 8, 12, 16, 24, 32, 48, 64, 96. More space above a heading than below.
- Content width: 1120 px marketing, 1280 px app. Side gutter at least 16 px.
- Density limits: at most 1 primary and 2 secondary actions in a view header; at most 7 items in a toolbar or nav group; at most 3 stat tiles in a row; lists group items under headings.
- Mobile first: design the phone layout first. No horizontal scrolling. Touch targets at least 44 px with 8 px between.
- One radius family (8, 12, 16, pill) and three shadow levels. Elevation is tonal first, shadow second.

## 6. Motion (minimal and meaningful)

- Durations: 120 ms (hover, press), 200 ms (reveal, small move), 320 ms (page and panel). One easing curve: ease-out (cubic-bezier 0.22, 1, 0.36, 1). Exits are faster than entrances.
- Animate transform and opacity only, plus blur on the command-bar glow. Never animate width, height or layout.
- One signature moment per page (the landing hero settles in; the home greeting resolves; the command bar glows when focused). Everything else is a plain, quick state change.
- Scroll reveals are one shared fade-and-lift, play once, and the content is visible without them.
- Respect reduced motion (all motion off) and low-power devices (static atmosphere when the device reports 4 cores or fewer, 4 GB memory or less, data-saver on, or reduced motion).
- Ambient motion pauses when off-screen or when the tab is hidden.

## 6b. The 19 UX and animation principles (owner-supplied list) and where each applies

Used only where it helps the person; every motion respects reduced motion and low-power mode, and is interruptible (CSS transitions, never locked keyframes on controls).

| # | Principle | Where | Phase |
|---|---|---|---|
| 1 | Rolling numbers | credit balance and usage counts change by counting, not jumping | 2 |
| 2 | Staggering | hero lines, steps, capability rows, chips (90 ms apart) | 1 done |
| 3 | Exaggeration | mascot hover/tap overshoot easing, used on mascots only | 1 done |
| 4 | Shared element transition | sign-in <-> sign-up card morph (View Transitions) | 1 done |
| 5 | Origin awareness | panels open from the control that opened them (command bar results, menus) | 2 |
| 6 | Morph | command bar grows into its results panel; page panels reflow, not teleport | 2 |
| 7 | Scroll snap | template and style pickers only; never on page scroll | 3 |
| 8 | Squash and stretch | mascots squash on hover/tap, then settle | 1 done |
| 9 | Rubber banding | bottom sheets and drawers on touch | 2 |
| 10 | Labor illusion | AI generation shows real steps ("reading your memory", "drafting"), only steps that truly happen | 3 |
| 11 | Doherty threshold | every action gives feedback under 400 ms (pressed state, spinner, optimistic update) | all |
| 12 | Anticipation | buttons dip before acting; arrow leans forward | 1 done |
| 13 | Skeleton screens | app pages and lists while data loads, shaped like the final content | 2, 3 |
| 14 | Fitts's law | 44 px minimum targets, primary action large and near the thumb on phones | all, nav done |
| 15 | Von Restorff effect | one accent per screen: the primary action and the italic headline phrase | all |
| 16 | Change blindness | when the command bar rearranges the page, the moved panels are briefly outlined and an Undo shows what changed | 2 |
| 17 | Interruptible motion | a new command or click retargets running motion instead of waiting | all |
| 18 | Peak-end rule | landing closes on the mascot trio; finished generations end on a clear "done" moment | 1 done, 3 |
| 19 | Fling | swipe a card/sheet away with inertia on touch | 3 |

## 6a. Command bar (the main idea)

- A single input on the signed-in home page and reachable everywhere with Ctrl/Cmd+K.
- Order of work: (1) match what you typed against known actions locally and instantly ("write a script", "plan my week", "open Projects"); (2) only if unclear, ask the AI to interpret it, which uses credits, and say so before spending;
- "The page rearranges" means: the home view shows, hides and reorders its panels (for example Script panel, Calendar panel, Recent files) with a short smooth transition. It never deletes data, always has an Undo, and the layout is never a surprise: you can reset to the default.
- Soft moving light on the bar: two CSS gradients, shown on focus and hover only, static under reduced motion.
- Fully keyboard operable, announced to screen readers as a combobox, with visible focus.

## 7. Mascot

- One main character, a soft blob friend with a small spark, as one inline SVG under 3 KB, with moods: idle, thinking, done.
- Used in: the home greeting, empty states, loading, errors, login and sign-up. Never in dense tables, forms or toolbars, and never on every screen.
- Decorative for assistive tech (hidden), with the state also in text.
- No name. Used only where it helps (see above), never as decoration.

## 7a. AI Memory as a "second brain"

- The AI Memory screen shows what the AI knows as a living tree: a central trunk, branches for topics (for example brand voice, audience, past scripts, preferences) and small leaves for each stored memory or document.
- It grows and shrinks with real data: add a memory or document and a leaf grows on its branch; delete one and it fades away; branch size follows how much is stored. No fake or decorative nodes.
- Tap or focus a branch or leaf to see the memory and edit or delete it. A plain list view stays available (screen readers, keyboard, very low-end devices), and the tree is drawn with one lightweight SVG, laid out by a simple fixed algorithm, never a physics engine.
- Large memory sets collapse into grouped branches with counts so the view stays readable.

## 8. Performance budget (low-end devices are a requirement)

- JavaScript added per route: 30 KB gzipped or less. New dependency (an animation library) only if CSS cannot do the job, and only with approval.
- Landing page: no images above the fold except the tiny SVG mascot; largest content paint 2.5 s or better on slow 4G with a 4x slowed CPU; layout shift under 0.1.
- No video, autoplay, WebGL, canvas particles, parallax or scroll-jacking.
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
