# DESIGN

How the interface behaves. There is no brand here: no palette, no typeface, no component
library. Those are [yours to decide](#yours-to-decide); these rules hold whatever you pick.

- If a screen breaks a rule, the screen is the defect. Break one on purpose only with the
  reason written in the pull request.
- Rule ids are stable: cite them in reviews (`FB2`), and never reuse the id of a removed rule.
- Tokens live in `packages/ui/src/app.css`, components in `packages/ui/src/components/`.
  When a screen needs something new, add it there, then use it. Never style it locally.

## Principles

- **PR1** Obvious beats clever. A person who has never seen the screen can say what it is
  for and what to press.
- **PR2** Every state is designed: empty, one, many, long text, loading, error, no
  permission, offline.
- **PR3** Say each fact once. No summary box that repeats the field above it.
- **PR4** Design the phone first, then let the page grow.
- **PR5** Accessibility is the floor, not a feature: WCAG 2.2 level AA on every screen.

## Structure

- **ST1** One `h1` per page. It names the page with the words of the link that led there,
  and the document title starts with it. Headings go in order.
- **ST2** One primary action per view. If two compete, one becomes secondary or moves.
- **ST3** Space around a group is larger than the space inside it. Reach for space before
  a border.
- **ST4** Content takes the width it needs. Text lines stay between 45 and 75 characters.
- **ST5** What defines the view lives in the address: filters, order, page, open tab. A
  reload or a shared link shows the same thing.

## Actions

- **AC1** A button names the act with a verb and a noun, in sentence case, no full stop:
  `Delete invoice`, never `OK`, `Yes` or `Submit`.
- **AC2** Going somewhere is a link, doing something is a button. A row that leads
  somewhere is an `<a href>`, so it opens in a new tab and the keyboard reaches it.
- **AC3** Progress shows on the control that was pressed: it keeps its label and its width,
  says it is busy (`aria-busy`) and refuses a second press.
- **AC4** Do not disable a submit button to hint at a mistake. Let the person press it, then
  say what is missing.
- **AC5** Undo beats confirmation. Ask only before what cannot be undone: the title names
  the loss, the button names the act, and focus starts on the way out.
- **AC6** A switch acts at once. Fields that belong together are saved by one button that
  says what it saves.

## Forms

- **FM1** One column, a visible label above each field. A placeholder is never the label.
- **FM2** A hint sits next to its field and is tied to it with `aria-describedby`.
- **FM3** Mark what is optional, or what is required, the same way on every form.
- **FM4** Check a field when the person leaves it or submits, never while they are typing
  the first time. Clear its error as soon as the value is valid.
- **FM5** An error sits at its field, sets `aria-invalid`, and the first one takes focus.
  Every field the server can refuse has a place that shows it.
- **FM6** Accept what people type: spaces, dashes, either case. Clean it up in the schema.
- **FM7** A failed save keeps every value typed. A form that creates empties itself, a form
  that edits does not, and each says which.
- **FM8** Use the right `type`, `inputmode` and `autocomplete`. Never block paste.

## Feedback

- **FB1** No silent outcome. Every action ends in something the person can see, near where
  they acted. Use a toast only when that place is gone.
- **FB2** An error says the problem and the remedy in plain words, "The file is over 10 MB.
  Choose a smaller one", never a code alone, a stack trace or blame.
- **FB3** An unexpected error shows the support id the server returned, so a report finds
  the log line.
- **FB4** Loading keeps the shape of the content, so nothing jumps when it arrives. Under
  300 ms show nothing.
- **FB5** An empty view says what will be there and offers the action that fills it. An
  empty search says what was searched and offers to clear it.

## Lists and numbers

- **LS1** Records with comparable facts are a table with real headers, not a grid of cards.
- **LS2** A list that can grow is paged. It never loads every row.
- **LS3** Figures in a column use tabular figures (`font-variant-numeric: tabular-nums`),
  are aligned to the end and share a unit.
- **LS4** Dates, numbers and sizes go through `Intl` with the reader's locale. Never build
  them by joining strings.
- **LS5** Long names are cut without hiding the part that tells them apart, and the full
  name stays reachable by keyboard and touch.
- **LS6** Never show internals: raw ids, enum keys, JSON.

## Phone

- **PH1** The phone layout is required: every screen works at 375 px wide, with no
  horizontal scroll down to 320 px. Wide tables scroll inside themselves.
- **PH2** Touch targets are at least 44 by 44 px. Nothing is smaller than 24 by 24 px with
  any pointer.
- **PH3** Nothing depends on hover. What hover reveals is also visible on focus and touch.
- **PH4** Text inputs are at least 16 px, so the browser does not zoom. Zoom stays enabled.
- **PH5** Bars and sheets respect the safe areas (`env(safe-area-inset-*)`).

## Keyboard and focus

- **KB1** Everything works from the keyboard, in the order the eye reads. Escape closes the
  top layer only.
- **KB2** Focus is always visible, with 3:1 contrast against what is around it. Never remove
  an outline without a replacement, never hide it under a sticky bar.
- **KB3** Focus never falls on `body`. After closing, deleting or saving it goes to the
  control that started the action, to its neighbour, or to the page heading.
- **KB4** Prefer the native element (`button`, `a`, `dialog`, `details`, `select`) to a
  rebuilt one. It already has the keyboard and the role.

## Accessibility

- **AX1** Text has 4.5:1 contrast, large text and the edges of controls 3:1.
- **AX2** Colour is never the only signal: add a word, an icon or an underline.
- **AX3** Every control has a name. A button with only an icon has an `aria-label`.
  Decorative images have `alt=""`.
- **AX4** Changes that move no focus are announced: `role="status"` for progress and
  results, `role="alert"` for errors.
- **AX5** Text enlarged to 200 % loses nothing.
- **AX6** Each page starts with a link that skips to the content, and has landmarks.

## Motion and theme

- **MO1** Motion explains a change of state. It animates `transform` and `opacity`, takes
  under 300 ms and can be interrupted.
- **MO2** `prefers-reduced-motion: reduce` removes movement everywhere, scripts included.
- **MO3** Light and dark are both supported and follow the system (`color-scheme`,
  `prefers-color-scheme`). Check each screen in both.
- **MO4** Colours come from tokens. A literal colour in a component breaks one of the themes.

## Copy

- **CY1** Sentence case everywhere. No full stop in labels, buttons and menu items.
- **CY2** Plain words, short sentences, the important word first. One term per concept.
- **CY3** A link names its destination. Never `click here` or a column of `Learn more`.
- **CY4** Cut instructions until the screen explains itself. Keep only the help needed at
  that moment, where it is needed.
- **CY5** No exclamation marks, no apologies, no jokes in errors. State the fact and the way
  forward, limits and costs included.
- **CY6** Plurals and counts are whole sentences per form, never a glued `s`.

## Yours to decide

The template ships none of this, so that a product starts from its own choices. Write each
decision here as rules, with ids, when you take it.

- **Colour**: name tokens by role (surface, text, muted text, border, accent, danger), not
  by hue. Give each a light and a dark value in `packages/ui/src/app.css` and check AX1.
- **Type**: the family, a scale of a few steps, two weights. Load as few font files as you
  can, from your own origin: the content security policy refuses others.
- **Space, radius, elevation**: a short scale each, as tokens.
- **Components**: native elements first, then your own or a library, always behind
  `packages/ui/src/components/`. Apps import from there and never from the library.
- **Icons**: one set, one stroke, one size per context.
- **Voice and languages**: how you address people, and where the strings live once there is
  a second language.

## Before you ship a screen

Open it. Look at every state you touched at 1280 and 375 px, light and dark, then once with
the keyboard alone and once with reduced motion. A green typecheck has never seen a page.
