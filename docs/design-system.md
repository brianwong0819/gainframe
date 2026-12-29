# Design system

Source of truth for how Gainframe looks and moves. The clickable reference is `docs/design/prototype.html` (also at https://claude.ai/artifact/2zYcubY3aqTLuWLGX3SynR) — open it in a browser and compare before calling any UI task done. When this file and the prototype disagree, this file wins; fix the prototype or ask.

## Index

Read this file for any UI work, and the file of the area you touch.

| File | Sections |
|---|---|
| This file | Principles, Usability, Tokens, Motion, Navigation (sheets, Today), Page layout, Buttons, Selection controls, Verdict line, Screens defined by the prototype, Learning from great UI, Checklist |
| [design/workout.md](design/workout.md) | Active workout, sets and plates, rest timer, plans, history, exercise library, what a finished set or workout shows |
| [design/food.md](design/food.md) | Food logging, photo flow, Today card |
| [design/progress.md](design/progress.md) | Progress charts, weight and measurements, plateau verdict, strength standing, lighter week, plan advice, muscle map, protein |
| [design/journey.md](design/journey.md) | Since day one, fun facts, what the app knows about you |
| [design/coach.md](design/coach.md) | Coach |
| [design/accounts.md](design/accounts.md) | Accounts and backup |
| [design/device.md](design/device.md) | Wide layout, Screen edges, Device QA, Launch, Adding the app to the home screen |

## Principles

1. **Numbers are the hero.** The one figure a card or screen is about (protein to go, the rest countdown, a weight) is big and set in a monospaced numeral font, with its unit smaller in `ink-2`; every other figure stays in the system font with tabular digits, and everything else stays quiet.
2. **One question per screen.** Today: have I eaten enough? Workout: is this set done? Confirm: is this meal right?
3. **One accent colour, with meaning.** Cobalt only for "moving toward the goal". Amber only for "below target", always with text too.
4. **Thumb zone.** Primary actions sit in the lower half of the screen.
5. **Nothing generic.** No component-library default look, no purple gradients, no sparkle icons, no chat bubbles, no heavy shadows, no illustrations. AI output looks like normal data plus a small `AI` source tag.

## Usability

A screen that looks finished but is slow or unclear to use is not done. These rules apply to every screen and sheet, and the plan for a UI task states how it meets the first one.

1. **Name the main job and count the taps.** Each screen has one job the user does most often (log a set, log a usual meal). The plan names it and the number of taps it takes; it is reachable with one thumb, and a job done daily takes no more than two taps from its tab.
2. **Prefill, then confirm.** Offer the most likely value (last weight, the meal for this time of day, the portion logged last time) so the user confirms instead of typing. Typing is the fallback, never the only way.
3. **Every action answers.** A tap changes something visible at once (press scale, a number that rolls, a row that appears). An action that removes data asks twice or offers Undo.
4. **Every state is designed.** Empty, loading, error and offline versions of a screen are part of its design. Each says in one sentence what happened and offers the next step as a button; none is a dead end.
5. **Plain words.** Labels use the words a gym-goer would say, with units on every number. No internal terms (sync, outbox, payload, model) outside Diagnostics; an estimate is called an estimate.
6. **Never lose input.** Leaving a screen, closing a sheet by accident or relaunching the app keeps what was entered, or says clearly that it was discarded.
7. **A way back everywhere.** Every page below a tab has a back link and every sheet a close button (see Navigation). `/admin` has none on purpose: it is no part of the app (design/accounts.md).
8. **Work it out before asking.** A feature is not a form over a table. Before building or changing one, ask what the app can already infer from data it holds (workouts, plans, meals, weigh-ins, targets) and do that for the user: prefill the likely value, suggest the next step (add weight when the top of the rep range was reached), warn before a problem grows (a lift flat for weeks, a weight trend off the phase), or state the conclusion (a verdict line). Manual add, edit and delete stay as the fallback. In order of preference: a pure rule in `packages/shared/src/domain` with its thresholds in config, computed on the device; then a model call, only where a rule cannot do the job and the result is worth its cost and the allow-list (`docs/ai.md`, "When to use AI"). A suggestion is one tap to accept, easy to ignore, and says in plain words what it is based on; it never changes the user's data without that tap. The plan for a feature task names what it infers, or why there is nothing to infer.
9. **One verdict per question.** Two cards that judge the same thing (the weight's rate, a muscle's volume) never disagree on a screen: they share one rule, or the later one stays silent until both agree ([L-103](LESSONS.md)).

## Tokens

Defined once in `apps/web/src/styles/tokens.css` as CSS variables. `apps/web/src/styles/globals.css` replaces Tailwind's default theme with these tokens, so only token utilities exist: colours `bg-surface` / `text-ink-2` / `border-line`, spacing `p-16` / `gap-28` (the number is the pixel value), radii `rounded-ctl` / `rounded-group` / `rounded-media` / `rounded-sheet` / `rounded-full`, type `text-title` / `text-section` / `text-body` / `text-label`, numbers `num` (tabular digits; Martian Mono only with a display, title or section size). A value outside the system has no class. Components use tokens only. `/dev/kitchen-sink` shows every token and preset; it is built for `next dev` and the dev deploy only.

| Token | Light | Dark | Use |
|---|---|---|---|
| `--bg` | `#EEEFEB` | `#0A0B0D` | page ground (chalk / near-black) |
| `--surface` | `#FFFFFF` | white at 4.5% | raised groups |
| `--sunk` | `#E3E5E0` | white at 7% | tracks, steppers |
| `--surface-opaque` / `--sunk-opaque` | `#FFFFFF` / `#E3E5E0` | `#141619` / `#1D2024` | what `--surface` / `--sunk` become on a layer above other content (see "Dark glow" below) |
| `--glow` | none | cobalt radial gradient | the page ground's one glow (see "Dark glow" below) |
| `--ink` / `--ink-2` / `--ink-3` | `#0D0F11` / `#575E66` / `#60666D` | `#F0F1EE` / `#9BA1A9` / `#888E96` | text levels, each at least 4.5:1 on `--bg`, on a group and on `--sunk`; `--short` also on its wash (WCAG AA; `src/styles/contrast.test.ts`, M7-06) |
| `--line` | `#DADDD7` | `#25282D` | hairlines |
| `--mark` | `#8F959B` | `#666C74` | neutral marks: a chart's bars and dots, the ring of an empty check or choice. At least 3:1 on a group (WCAG 1.4.11, `contrast.test.ts`), never for text (M7-62) |
| `--accent` | `#2340E0` | `#7389FF` | toward-goal only |
| `--short` | `#A35712` | `#E39A54` | below target only |
| `--logo-disc` | `#FFFFFF` | `#FFFFFF` | the disc under a third-party mark that its brand rules require on white (Google) |
| `--glass` | `--bg` at 82% | `--bg` at 80% | the tab bar's ground only; the only translucent layer with a backdrop blur |

**Dark glow** (bw, 2026-11-28). In dark mode only, the page ground carries one static radial glow in the accent, centred near the top of the screen (`--glow`, painted by `body::before`, fixed to the screen), and `--surface` / `--sunk` are white at low opacity, so the glow shows through the groups; on the plain ground they read the same as the old `#141619` / `#1D2024`. The status bar strip (`.status-bar-fill`, see "Screen edges") paints the same image at the same size, so the top has no seam. Rules:
- The glow is the only gradient in the app. It never moves or animates, and there is no second one (no per-page colour, no glow behind a figure). Light mode has none: on a light ground it reads as a stain, and its groups stay opaque white.
- No backdrop blur on groups; the tab bar's is the only one. Translucency costs nothing on scroll without it.
- A layer above other content keeps opaque groups: sheets (`.sheet-panel`), the workout dock (`.dock-panel`) and anything drawn over a photo or another group take `.layer-opaque`, which maps `--surface` / `--sunk` to their opaque values for the layer and everything in it. A swipe row's hidden action rides beside the row, never beneath it (`src/ui/swipe-row.tsx`).
- An accessible name that replaces the text it stands on (`aria-label` on a row, card or button) carries that text's figures too.
- Reduce Transparency (`prefers-reduced-transparency`, not supported by WebKit yet) and Increase Contrast (`prefers-contrast: more`) turn both off: opaque groups, no glow. Reduce Motion is unaffected, since nothing moves.

Type: UI uses the system stack (`-apple-system, "SF Pro Text", "PingFang SC", …`); every figure carries `num` (`tabular-nums`), and only a hero figure, with `num` on the same element as `text-display`, `text-title` or `text-section`, is set in **Martian Mono** (self-hosted). A unit beside a hero figure is its own `text-label text-ink-2` element, `text-body text-ink-2` beside a display figure, and so is a word that belongs to the figure ("还差 116 g", "第 56 天"): never semibold, or it outweighs the figure. The font file is changed in two ways (M7-60, [design/credits.md](design/credits.md)): its zero has no slash, and its point, comma and colon are narrower than a digit. Display 48/300 (the rest countdown, the day's protein, an estimate's totals and the day count of "Since day one"), title 30/650, section 24/650, body 15/400, label 13/500, caption 11/500 (tab bar labels only), input 16/400 (text fields only: iOS Safari zooms the page into a field whose text is smaller than 16 px).

Spacing scale: 4 · 8 · 12 · 16 · 20 · 28 · 40 — nothing else. Radii: control 12, group 20, media/sheet 24–28, pills fully round.

## Motion

Only these. Implemented once in `apps/web/src/ui/motion.ts` (Motion spring configs) and as CSS `linear()` easings generated from the same numbers (see `spring()` in the prototype).

| Name | Stiffness / damping | Use |
|---|---|---|
| `std` | 380 / 30 | pages, sheets, tab pill, number roll |
| `pop` | 520 / 22 | press release, check mark, icons |
| `soft` | 120 / 20 | progress rings, kcal bar, charts |
| `press` | 110 ms, `cubic-bezier(.3,0,.5,1)` | press-down only (scale to 0.96) |
| `fade` | 220 ms | colour / opacity changes |
| `dissolve` | 600 ms, `cubic-bezier(.45,0,.55,1)` | the launch screen's hand-over to the page only |

In CSS the presets are used through four names in `globals.css`, so a component never writes a duration or an easing of its own:

| Name | Use |
|---|---|
| `slide` | a part of a control that moves to its new place, with `std`: a switch's knob, the ground of the picked segment, the chevron of a row that opens in place (`<Chevron open>`) |
| `fade-colors` | a control whose colours tell its state, with `fade`: chips, buttons, the switch's track |
| `animate-reveal` | what a tap adds in place with nothing below it to move, with `std`: more rows at the end of a list, a tag. Only after a tap, never when a page opens |
| `animate-appear` | the same as a fade alone, for a control that appears beside another |

Rules:
- Animate only `transform` and `opacity` (60 fps on iPhone). The exceptions are ring/line drawing via `stroke-dashoffset`, a small control's colours (`fade-colors`), the height of what opens in place (`<Unfold>`), the width of a digit's place that comes or goes and the width of the protein bar's segments.
- A picture that changes as a whole in the same place, such as a chart over another range, does it with `<CrossFade>` (`src/ui/cross-fade.tsx`, M7-72): the new one fades in over the old one, so the place is never empty. The card around it is not given a new `key`; its number rolls.
- What opens, arrives or leaves in the middle of a page does it with `<Unfold>`, or `<UnfoldRows>` and `<UnfoldRow>` for the rows of a list (`src/ui/unfold.tsx`, M7-70): its height follows `std` and it fades, so what stands below glides. Before, it jumped by the row's height in one frame. A transform cannot do this: the rows below would slide over what they uncover, and dark groups are translucent. What is there when the page opens never unfolds (`e2e/unfold.spec.ts`). A value set by `transitionEnd` also stands in the target, or Motion does not write it (L-157).
- Every tap that changes something on the page shows the change with one of the names above. Lint rejects durations, easings and spring numbers outside `motion.ts` and Tailwind's `transition`, `duration-*` and `ease-*` classes; `motion.test.ts` checks the stylesheet.
- Feedback stays on the element that changed, at its own place and size (L-131).
- What is dragged and let go returns with `std`, also when it ends where it began (`dragSettle` in `motion.ts`, `e2e/motion.spec.ts`, L-130).
- Every pressable thing uses `<Pressable>` or `<PressableLink>` (`src/ui/pressable.tsx`, lint-guarded for links): scale 0.96 on press, `pop` on release. Nothing else on plain buttons.
- A tap that opens a page has no spring back: the control is at rest at once and the page opens when the screen shows it, two or three frames later (`useOpenPage` in `src/ui/use-open-page.ts`; `<PressableLink>` does this itself, a button that opens a page also takes `opensPage`). iOS keeps a picture of the page being left and shows it during the swipe back, so a control still pressed would look pressed on the way back (L-118; lint-guarded, `e2e/open-page.spec.ts`).
- The CSS `--ease-*` / `--dur-*` curves are sampled from the spring numbers in `motion.ts`; `src/ui/motion.test.ts` fails if the two drift apart.
- Number changes roll digit by digit, 28 ms stagger. A place that comes or goes opens or closes its width, so the others glide and no number is shown that was never set (M7-71). A digit is paired with the one of the same place value (`src/ui/roll-places.ts`), and the two share one cell (L-134).
- A step is judged by its frames, not by its first and last picture: film it, and give a new kind of step a test in `e2e/steps-in-place.spec.ts` (L-134).
- `prefers-reduced-motion: reduce` → every motion becomes a 200 ms fade; a change of screen never fades (two screens fading overlap their text, L-018). `<MotionProvider>` (in the root layout) makes Motion skip transform animations, `globals.css` limits CSS transitions to opacity, and `<Pressable>` dims to 0.6 instead of scaling.

## Navigation

Three tabs, Today / Workout / Food, at `/`, `/workout` and `/food` (`src/app/(tabs)`). The tab bar is a floating capsule (2026-11-28, bw's pick from the dark atmosphere proposal): `--space-16` in from each side, `--tab-bar-height` tall, on `--glass` with a `--line` hairline all round, and lifted off the bottom edge by `--tab-bar-lift` (clear of the home indicator, or `--space-8` on a phone without one). Docks stand on `--tab-bar-top`, the distance from the bottom edge to the capsule's top; a `.screen-dock-band` carries its ground on to the bottom edge, so the capsule stands on the band and no list rows show between the two. Tab screens pad their content by the capsule's height plus `--space-8`. While a text field on a screen has focus the tab bar is hidden and a `.screen-dock` moves down to the keyboard, because the keyboard covers the home indicator and the bar would take the room the results need (L-045). The layout changes only once the tap that enters or leaves the field has ended (`src/ui/hold-typing-layout.ts`), so nothing moves from under the finger (L-112). The selected tab is a smaller `--sunk` capsule filling its third of the bar, which slides with `std`; the filled part of its icon pops in with `pop`, and the label colour fades. A tab switch swaps the screen at once, with no page transition: bw tried the rise-in transition on the iPhone and preferred the direct switch (2026-11-09). Only the tab bar animates. The screen being left stays in front until the new one has read its data, then the two change in one frame: a new screen that shows only its title for 20 to 80 ms reads as a flash (L-141). For this the three screens stand in the layout (`TabScreens` in `src/app/(tabs)/tab-screens.tsx`), not in their `page.tsx`. A page below a tab stays in front in the same way when a link of the app leads from it to a tab (`PageBelow`, M7-41); after the browser's own step back, such as the iPhone's swipe, nothing is held, since the screen already shows the tab. Going back to a page that was left scrolled returns it to its place (M7-45, `src/ui/place.ts`, `e2e/back-to-place.spec.ts`): the link that was tapped stands where it stood, also when the content above it has changed. The place is kept in the history entry, so a tap on a tab, a link forward and a new visit open at the top. The page stays hidden, with the one being left in front of it, until its reads have returned and it stands there, so its top never flashes first (`ReturningPage`, `TabFrame`). It works for every page without code of its own; a folded list with links takes `useKeptOpen`, so it is open again, the exercise library keeps its search and filters the same way (`keepView`, M7-48), and a page that draws its rows in parts counts as loading until they are drawn (`useSettlePending`, History). Page transitions, if a later screen needs one (a pushed detail view), are proposed to bw first. A page below a tab (`/workout/exercises`, `/workout/session`) keeps that tab selected and is entered and left the same way, at once. **Every page below a tab has a back link at the top (`src/ui/back-link.tsx`) and every sheet a close button**. The back link returns to the page the person came from, whichever it was (a page reached from the workout and from Progress returns to each), and reads "返回 / Back"; its `href` is the page above it and is used, with that page's name as the label, only when the app was opened on this page (a deep link or a cold start; `src/ui/history-depth.ts` numbers the history entries to tell).  `e2e/layout.spec.ts` fails when a page listed with a `parent` in `e2e/pages.ts` has no back link to it (L-025). The workout in progress lives at `/workout/session`; leaving it keeps it in progress and the Workout tab offers "Continue workout".

**Sheets.** Forms and details that belong to the current screen open in a bottom sheet (`src/ui/sheet.tsx`): a native modal `<dialog>` (focus trap, Escape, inert page) whose panel rises with `std` over the `--scrim`, which fades with `fade`; with Reduce Motion both only fade. The spring carries a tall panel up to 18 px too far, so its ground goes on below its edge (a shadow in `globals.css`, L-134). The first line of its title stands level with the close button. It closes with a close button in its header, a tap on the scrim, Escape, or a downward drag of the header (past 120 px or 600 px/s). On opening it focuses its own panel, never a text field, so the keyboard appears only when the user taps a field (L-019), and with `preventScroll`, so WebKit does not flash the panel into view (L-020); and `html:has(.sheet-dialog[open])` stops the page behind it from scrolling. The dialog has `overflow: clip`: as a scroll container it would scroll to show the rising panel, which then appears at once (L-023); `e2e/sheet.spec.ts` checks every frame of the opening. It rises once the Dexie reads of its content have returned, after 1 s at the latest: a panel that grows after opening moves its close button from under the tap. A read made above the sheet goes into its `open` (L-144, `e2e/steps-in-place.spec.ts`). A sheet whose content scrolls keeps its main action in reach with `.sheet-footer`, which sticks to the bottom and covers the panel's bottom padding. A sheet may swap its content in place (a list, then one item's detail with a back button): keep the list mounted and hidden so its search and scroll survive the way back. iOS lays the keyboard over the page without shrinking the layout viewport, so the dialog follows the visual viewport while it is open and its panel sits on the keyboard (L-035); a sheet whose list a search shortens (the exercise picker) passes `fullHeight`, so its top does not jump while typing. `e2e/sheet.spec.ts` stands in for the keyboard with a shorter visual viewport. The exercise picker (plan day and workout) offers "新建“…” / Create “…”" under any search, as the library does; it opens the library's form named after the search in place, and the saved exercise is added at once.

**Today.** The date under the title, then the day's protein card (the food day card of "Food logging"), the workout as one row (the day's name and length with one button: start, or "Continue workout" while one is in progress; the exercise list, "other day" and the empty workout stay on the Workout tab's full card; once today's workout is done, that workout in its place, M1-31 in [design/workout.md](design/workout.md); on a device with no plan and no finished workout, two rows in one card: choosing a ready-made plan, then the empty workout, M7-42), at most one suggestion card, the weight as one row (the 7-day average, its verdict and weekly rate, opening the weight page, with "记体重 / Log weight" at the right), then one card of rows (`src/ui/card-row.tsx`): last week's report, Progress and the coach (layout review 4, M7-18, 2026-12-24: bw found the screen too full, and it had grown to 2.4 screens of cards). The suggestions stand in line, the low-volume card first, then a stalled lift (M4-20), then the energy target; the next one shows once the first is put away or has nothing left to say. Its sentence is semibold body text, so that the day's figures stay the largest thing on the screen (M7-63). This week and the records are not repeated here: the Workout tab leads with the week, and history marks the records. A new feature adds a row to an existing card, or a card only where it answers the screen's question. Before the first finished workout a sentence says where the figures will appear.

## Page layout

Every page is built from the same few distances, so none looks set by hand (M7-27; `e2e/page-layout.spec.ts` measures them on every page).

- **Top of the page:** `<PageHeader>` (`src/ui/page-header.tsx`). The title sits 8 px under the back link (`e2e/back-link.spec.ts`), and the one line that explains or dates the page 4 px under the title, as `text-label text-ink-2`. A button that belongs to the whole page stands at the right of the title.
- **Heading of a group:** `<Group>` (`src/ui/group.tsx`), for a heading on the page ground over a list or a card: label size, semibold, `ink-2`, at the page's edge, with a total or a small button at its right. `text-section` is for the few large parts of a long page (Progress, the templates).
- **Heading inside a card:** `text-label text-ink-2`, not semibold, since the card already sets it apart. A card named after a thing (an exercise, a plan day) has that name in semibold body text.
- **Gaps:** 8 px from a heading to its cards and between the cards of one list; 20 px between everything else on the page. No other distance between cards.
- **Stacked buttons:** 8 px between large buttons over each other. A small delete button under them keeps the distance of a part of its own.
- **Nothing to show yet:** `<EmptyCard>` (`src/ui/empty-card.tsx`): what will be there, then the button that leads to it. Never text on the bare page.
- **Order in a sheet:** first the values it is opened for, then notes, then what is needed less often (details, order, superset), and the delete button last.
- **Edges:** what stands at the end of a row ends at the edge of its card or page. A round button drawn smaller than its tap target pulls the unseen part over the edge (`-mr-4`). Rows of figures share their columns through `subgrid`, headings included, so a long label or heading moves the whole column (M7-82).
- **Line breaks:** a line never starts with a separator, a figure stays with its unit, and no paragraph ends in a line of one character (M7-81). `text-wrap` in `globals.css` does the last for the whole app. Facts joined in code use `SEPARATOR`, a line of short facts `<Facts>` (`src/ui/facts.tsx`), and a line or sentence with figures that can wrap goes through `keepTogether` (`src/i18n/keep-together.ts`), as `<Verdict>` does by itself. The space it writes is a no-break space, so a test that matches such a line with a regular expression uses `\s`. Checked by `e2e/line-breaks.spec.ts`.
- **Tap targets:** at least `--tap` (44 px) each way. A control drawn smaller (a chip, "⋯", a text button in a card) keeps its look and takes `tap-area` (`globals.css`), an unseen layer around it, and needs that room free: a 20 px icon stands at least 12 px from the next control on every side (L-137); a row or a button takes `min-h-tap`. Not measured: a link inside a sentence, and a chart's columns, which are narrower but take taps over their whole height.
- **In a sheet** a group is `--sunk`, or has no ground and no side padding. `--surface` is the sheet's own colour, so text in such a card only looks set in too far.

## Buttons

A button with words on it is `<Button>` or `<ButtonLink>` (`src/ui/button.tsx`): a pill, like the tab bar, the chips and the steppers (M7-26). `buttonClass` gives the same look to what is no button of its own: the words of a row that is a link as a whole, or a file input's label. Lint fails on the classes written out elsewhere. `/dev/kitchen-sink` shows them all.

| Kind | Look | Use |
|---|---|---|
| `main` | `--accent` | The one main action of a screen or sheet: start, save, log. Never two at once. |
| `second` | `--sunk` | Any other action on a card or in a sheet, and the action of a suggestion card, however useful. |
| `quiet` | `--surface` | The same rank where `--sunk` would not show: beside the main button on the page ground, or in a `--sunk` panel. |
| `delete` | `--sunk`, `--ink-2` text | Removing or discarding something, usually as `ConfirmButton`, which asks once more. |

- No button is filled with `--ink`. That fill means "picked" (chips) or a layer over the page (the toast, the running rest).
- Two sizes, both at least `--tap` (44 px) high: `large` (body text) for the action a card or sheet ends in, `small` (label text) inside a row or for several side by side.
- `disabled` turns the button grey. A button that is only waiting for its own tap to finish takes `busy` instead, which keeps its look, so a save of a few milliseconds does not flash.
- `className` says where the button stands (`flex-1`, `self-start`), never how it looks.

## Tags

A short word or figure that marks a row (a record, "达标 / Target met", the current plan, a superset's "A1") is `<Tag>` (`src/ui/tag.tsx`, M7-61): semibold label text on a tint, in three tones: `accent` for what moves toward the goal and for a superset's place, `short` for a shortfall, `plain` for anything neutral. It is never solid, because a list can hold many of them, and a solid pill is a button. A card carries one kind of tag; its other facts are plain text with `·` between them. Lint fails on the classes written out elsewhere.

## Selection controls

One kind of control per kind of choice (layout review 2, 2026-11-28):

- **Exactly one of 2 to 4 options** (meal type, set kind, language, chart range, sex, phase): `SegmentedControl`, a sunk track with the picked segment raised on `--surface`. `ChoiceGroup` adds the label above it and falls back to wrapping chips beyond 4 options (equipment, RPE).
- **Filters** (muscle groups, "练过 / Done") and options the AI offers: chips (`chipClass` in `src/ui/chip.ts`), `--ink` fill when on.
- **On or off** (remember a correction, add weight automatically): `Switch` (`src/ui/switch.tsx`), a row whose label and hint sit left of an `--accent` track; the whole row is the target.
- **Answering a question with a short list** (portion size, a correction): the card-style options already in the confirm list.

Do not add a fourth selected style; extend one of these.

## Verdict line

A large figure answers "how much"; the line under it answers "so what" (bw chose it from the dark-atmosphere proposal, 2026-11-28, `src/ui/verdict.tsx`). One line: a small dot and a short word in the tone's colour, then `·` and the figures behind it in `--ink-2`. It is worded to fit one line at 390 px in both languages; where it still wraps, the dot stays on the first line, and two lines are the most. Three tones: `--accent` for on track, `--short` for a shortfall the user can still act on (with the same limits as everywhere: never for a gap during the day, never for offline), and plain `--ink` with an `--ink-3` dot for anything else. The words come from pure rules in `packages/shared/src/domain` with their thresholds in config, never from a model, so they carry no AI tag. Used under the protein number (Food tab and Today; on Today, after a day with a hard session, from the evening and while a large gap is open, the line names the session and its working sets instead of the pace: "今天练了腿 · 16 组 · 睡前把蛋白补上", with the heading back to "蛋白质" so the session is named once; `proteinAfterSession`, M4-14), the weight average (Today, `/progress`, `/progress/weight`) and the workout timer ("还剩 3 组 · 约 6 分钟 / 3 sets left · about 6 min", from the sets not yet done and their rests; hidden once every set is done, where the finish panel takes over). A figure whose meaning is already in its own words ("今天达标 / Target met") gets no verdict line.

## Screens defined by the prototype

Today (energy gauge, today's workout, weight 7-day average with target corridor, weekly AI summary) · Workout (set table, steppers, rest sheet, whose countdown then stands in the set panel). The prototype's protein ring and food screens are superseded by "Food logging" above.

## Learning from great UI (encouraged)

Claude may — and should — study strong interfaces and effects before building a screen, and bring in what fits. Good places to look: Motion's examples, Radix primitives, Vaul/Sonner (Emil Kowalski), Rauno Freiberg's interaction notes, React Bits, Magic UI, Aceternity UI, Apple's Human Interface Guidelines, Mobbin and the best fitness/finance apps for patterns.

Rules for bringing something in:
1. **It must fit this file.** Rebuild it with our tokens and the three springs. If it needs a new colour, particles or anything else drawn over the page, a gradient or glow beyond dark mode's one, or would make the app look like the source site, don't use it.
2. **Check the licence.** MIT/Apache/ISC code may be adapted; record the source in `docs/design/credits.md` (what, URL, licence). Paid templates, "all rights reserved" code, or anything without a licence: inspiration only — reimplement from scratch, never copy.
3. **Prefer re-implementing over installing.** A small effect is usually 30–80 lines on top of Motion. A new package still needs bw's OK (CLAUDE.md).
4. **Stay in the task.** If it belongs to the current task's screen, add it and say so in the PR with a before/after recording. If it belongs elsewhere, put it in STATUS "Follow-ups" with the link.
5. **Performance and access.** transform/opacity only, 60 fps on iPhone, reduced-motion fallback, no layout shift.
6. **Record good finds.** Patterns we adopt get a line in "Adopted patterns" below so future screens reuse them instead of inventing new ones.

### Adopted patterns

_Format: pattern — where we use it — source — credits entry._

- Swipe a row left to reveal one action, a tap on an open row closes it — the Food tab's meals (`src/ui/swipe-row.tsx`) — iOS list swipe actions (Apple Human Interface Guidelines), reimplemented without code from the source — none needed.
- A product story page: one block per feature, a numbered kicker, a headline, one sentence and the card it is about cut from its screen (a clip or a still), rising into place once as it scrolls in, parted by hairlines, sides alternating on a wide screen — the intro page (`/about`) — Apple's product pages, reimplemented with our tokens and `std` — none needed.
- The tab bar as a vertical rail at the left edge on a wide screen — the wide layout (`.tab-bar` in `globals.css`) — the navigation rail of Material Design 3 and the iPadOS sidebar, reimplemented as our own capsule — none needed.

## Checklist before a UI PR

- [ ] Usability: the main job and its tap count are stated in the PR; empty, loading, error and offline states are shown; no input is lost on leaving.
- [ ] Only tokens; no raw hex/px/durations (`grep` the diff).
- [ ] Light and dark screenshots at 390×844; the Device layout job passes.
- [ ] Reduced-motion checked.
- [ ] Every string from the i18n catalogue; zh and en both present, and the screen read in English at 360 px too: labels and verdicts take two lines at most, no figure is cut (`e2e/english.spec.ts` checks the pages, not the sheets). Shorten the words before changing the layout; where a name and a figure share a line, the name gives way (M7-22).
- [ ] The page follows "Page layout", and a new page or sheet is on the list of `e2e/page-layout.spec.ts`; tap targets ≥ 44 px; focus visible for keyboard users (the `--accent` ring shows only while `<html data-input="keyboard">`, L-021); screen-reader labels.
- [ ] Compared side by side with the prototype.
