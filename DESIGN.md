# VIVAHA 3D: Design System and Home Page Specification

Version 1.1 · 13 Dec 2026 · Companion to the VIVAHA 3D PRD

This file defines how VIVAHA 3D looks, moves and speaks. It is written for designers and for AI coding agents: every value is a token, every component has states, and the home page is specified section by section with wireframes, copy and behaviour. The PRD owns features, the camera, the solver and AWS. This file owns appearance.

The colour palette in section 3 is the PRD palette (PRD section 3.1 and section 9.6), reused without change. Typography, layout and components are unchanged from version 1.0.

---

## 1. Design intent

**The product.** VIVAHA 3D is a wedding seating planner. An organizer loads 400 guests, an AWS-backed solver seats them, and the result appears as a 3D banquet hall where anyone can stand at a seat and see the mandap.

**The one memorable thing.** The interface and the hall share one palette. Ivory surfaces, maroon actions and antique gold trim continue the room the guest is about to see, so moving from the page into the 3D canvas feels like stepping through a door, not switching products.

**Direction in one line.** An editorial atelier for event planning: ivory and maroon taken straight from the reference hall, antique gold as the single accent, a soft serif for headlines, flat colour fields, and the real product (live 3D, not stock art) as the hero.

### Principles

1. **The hall is the hero.** Every page shows the real 3D scene or a screenshot of it. No stock photos, no abstract blobs, no gradient washes.
2. **One palette.** The UI uses the hall's palette: ivory, maroon, crimson, gold, blush, foliage green and brown. Winter blue appears only inside the winter overlay, where it means cold.
3. **Structure carries information.** A border, a divider or a number exists only when it says something: a sequence, a scale, a status. No decorative eyebrows, no numbered markers on content that is not a sequence.
4. **One orchestrated motion.** The hero camera move is the single non-user-triggered animation. Everything else moves only in response to a person's action.
5. **Plain words.** Sentence case, active verbs, the guest's and organizer's vocabulary, never the system's.

### What to avoid (these read as templated)

- Colours outside the palette in section 3 (teal, violet, neon); terracotta or clay tones beyond the VIP zone colour; gradients of any kind.
- Broadsheet hairlines with zero radius; a grid of identical rounded cards with the same grey shadow.
- A tracked-out uppercase label above every heading; strings joined with middle dots; labels shaped like `WORD, fragment`; a trailing arrow on every link or button.
- A monospace face for small labels; pure grey shadows; one border radius used everywhere.
- Fade-and-slide-up on every section; hover lift on every card.
- Emoji as icons; stock illustrations of couples.

---

## 2. Brand

| Item | Specification |
| --- | --- |
| Name | Vivaha (Sanskrit for wedding). Product name in UI: VIVAHA 3D on first mention, Vivaha afterwards |
| Wordmark | `Vivaha` set in Young Serif at 24 px, letter-spacing -0.01em, colour `--maroon` |
| Mark | A table seen from above: a circle of 10 small dots around a larger disc. Nine dots are `--blush`; one dot is `--maroon` and slightly larger: your seat. Size 28 px in the nav, 16 px as favicon (disc only plus the highlighted dot). A 1.5 px `--gold` ring around the disc is allowed at 28 px and above |
| Voice | Calm, precise, kind. Speaks to an organizer under pressure and to a guest who just wants to find a chair |
| Tagline | Every guest matters. Every seat has a purpose. (Footer and share page only; the hero uses its own headline) |

---

## 3. Colour

Light theme only in v1: the 3D hall is a lit interior and ivory surfaces keep it the focus. The closing band on the home page uses `--maroon`.

### 3.1 Core palette (identical to PRD section 3.1)

| Token | Hex | PRD name | Role |
| --- | --- | --- | --- |
| `--maroon` | `#7B1426` | Maroon | Primary action, links, display headlines, wordmark, closing band |
| `--crimson` | `#A31C2E` | Crimson | Hover on primary, emphasis, focus ring |
| `--ivory` | `#F5ECDD` | Ivory | Page background, table zebra, hover fills |
| `--surface` | `#FBF4E8` | UI card | Cards, panels, nav, dialogs |
| `--gold` | `#C9A24B` | Antique gold | The single accent: active-pill underline, rules, ring around the mark. Never text |
| `--blush` | `#E8A5A5` | Blush pink | Soft fills, diagram strokes, mark dots, seat selection tint |
| `--foliage` | `#3F6B3A` | Foliage green | Success, verified, valid |
| `--brown` | `#3B2420` | UI pill | Body text, view pills, tooltips |
| `--white` | `#FFFFFF` | UI pill text | Text on brown, maroon and crimson; input fill |

Light colour in the 3D scene: warm amber, about 2700 K (PRD section 5.5).

### 3.2 Derived tints (made only from the palette above)

| Token | Hex | Derived from | Use |
| --- | --- | --- | --- |
| `--blush-mat` | `#F0D3C9` | Blush at 35% over ivory | Mat frame behind the hero canvas, step circles, chips |
| `--blush-wash` | `#F7E4DB` | Blush at 20% over surface | Selected rows, Side badge, hover on ghost buttons |
| `--line` | `#E6D5BC` | PRD card border | Default borders, dividers, skeleton blocks, canvas background in cut-away views |
| `--line-strong` | `#9C8160` | `--line`, darkened | Input borders and other UI boundaries (3.4:1 on surface) |
| `--ink-2` | `#6B4A42` | `--brown`, lightened | Secondary text |
| `--ink-3` | `#7A5B52` | `--brown`, lightened | Captions, placeholders, muted text |
| `--maroon-pressed` | `#5C0F1D` | `--maroon`, darkened | Primary button pressed |
| `--pill-hover` | `#52352F` | `--brown`, lightened | View pill hover |
| `--success-bg` | `#E5EDDF` | Foliage at 12% over surface | Valid, seated, Warm badge |
| `--warning` / `--warning-bg` | `#6B4A00` / `#F4E6BF` | Gold, darkened and lightened | Scarcity, time limited, Over-the-shoulder badge |
| `--danger` / `--danger-bg` | `#D32F2F` / `#FBE3E3` | PRD conflict red | Violations, infeasible, Back-turned badge |

### 3.3 Text contrast

| Pair | Ratio | Use |
| --- | --- | --- |
| `--brown` on `--surface` | 13:1 | Body text |
| `--brown` on `--ivory` | 12:1 | Body text on the page |
| `--ink-2` on `--surface` | 7.2:1 | Secondary text |
| `--ink-3` on `--surface` | 5.6:1 (5.2:1 on ivory) | Captions, placeholders |
| `--maroon` on `--surface` | 9.7:1 | Links, headlines |
| `--crimson` on `--surface` | 7:1 | Emphasis |
| white on `--maroon` | 10.7:1 | Primary button |
| white on `--crimson` | 7.6:1 | Primary hover |
| white on `--brown` | 15:1 | View pills, tooltips |
| `--foliage` on `--surface` | 5.7:1 | Success text |
| `--danger` on `--surface` | 4.6:1 | Error text |
| `--warning` on `--warning-bg` | 6.5:1 | Warning text |
| `--gold` on `--surface` | 2.2:1 | Never used for text or as the only signal |

### 3.4 Zone colours (seating categories, identical to the PRD)

They appear on table discs, legend dots and chips.

| Zone | Token | Hex | Label on the disc |
| --- | --- | --- | --- |
| Family | `--zone-family` | `#2F5BD8` | white (5.8:1) |
| Friends | `--zone-friends` | `#4C8C2B` | white (4.1:1) |
| Relatives | `--zone-relatives` | `#9B2FB3` | white (6.1:1) |
| VIP / Guests | `--zone-vip` | `#C8660F` | white (3.9:1) |

Friends and VIP labels sit between 3:1 and 4.5:1. To keep them readable: labels on discs are weight 700, discs have a 1.5 px white ring, and the same table id and zone always appear again in the tooltip, the table card and the guest list, so the colour never carries information alone.

### 3.5 Scene and overlay colours (inside the 3D canvas only)

| Token | Hex | Use |
| --- | --- | --- |
| Hall palette | maroon `#7B1426`, crimson `#A31C2E`, ivory `#F5ECDD`, gold `#C9A24B`, blush `#E8A5A5`, foliage `#3F6B3A` | 3D objects (PRD section 3.1) |
| `--heat-warm` | `#E8782A` | Winter overlay, warm end of the scale (PRD section 5.7) |
| `--heat-cold` | `#3B6FB6` | Winter overlay, draught and cold tables (PRD section 5.7) |
| `--canvas-bg` | `#E6D5BC` (same as `--line`) | Background outside the hall in Top and Side views |
| `--moved-glow` | `#E7B84A` | Seat ring after a late RSVP repair (PRD section 9.6) |
| Conflict ring | `#D32F2F` | Violation on a table (PRD section 9.6) |

### 3.6 Rules

- Maroon is the only action colour. Crimson is hover and emphasis, never a second primary.
- Gold is an accent for shape and line: underlines, rules, rings. It is never text and never the only signal.
- Do not use gradients. Depth comes from warm brown shadows and flat colour fields.
- Large areas are ivory or surface. Maroon fills only buttons, the closing band and small markers.
- Text on blush tints is `--brown` or `--maroon`.
- Body text 4.5:1 or better, large text 3:1, UI boundaries 3:1 (the table in 3.3 shows the approved pairs).

---

## 4. Typography

| Role | Family | Why |
| --- | --- | --- |
| Display | **Young Serif** (400 only) | A soft, sturdy serif with warmth: it brings a human, handmade note without the usual wedding-script clichés |
| Interface and body | **Hanken Grotesk** (400, 500, 600, 700) | A clear, slightly humanist sans that stays legible at 13 px in dense panels; tabular numerals available |

Load from Google Fonts with `display=swap` and these fallbacks: `'Young Serif', Georgia, 'Times New Roman', serif` and `'Hanken Grotesk', system-ui, -apple-system, 'Segoe UI', sans-serif`. Optional Devanagari support: `'Tiro Devanagari Hindi'` for display and `'Noto Sans Devanagari'` for UI, added after the Latin family in the stack.

### 4.1 Type scale (desktop, with mobile in brackets)

| Style | Family | Size / line | Weight | Tracking | Use |
| --- | --- | --- | --- | --- | --- |
| Display 1 | Young Serif | 84 / 88 (44 / 48) | 400 | -0.015em | Home hero headline only |
| Display 2 | Young Serif | 52 / 58 (34 / 40) | 400 | -0.01em | Home section headlines |
| Title | Hanken Grotesk | 28 / 36 (24 / 32) | 600 | -0.005em | Panel and card titles, app page titles |
| Lead | Hanken Grotesk | 20 / 32 (18 / 28) | 400 | 0 | Intro paragraphs, 56 characters wide |
| Body | Hanken Grotesk | 16 / 26 | 400 | 0 | Paragraphs, 68 characters wide maximum |
| UI label | Hanken Grotesk | 14 / 20 | 600 | 0 | Buttons, tabs, form labels, pills |
| Small | Hanken Grotesk | 14 / 22 | 400 | 0 | Table cells, helper text |
| Caption | Hanken Grotesk | 13 / 20 | 500 | 0.005em | Chart labels, timestamps |

### 4.2 Rules

- Colour by role: Display styles are `--maroon`; Title, Lead, Body, UI label and Small are `--brown` (Lead and Small may use `--ink-2`); Caption is `--ink-3`.
- Sentence case everywhere. No all-caps labels, no letter-spaced eyebrows.
- One typographic emphasis per headline at most, and only when it changes the meaning. Do not colour or italicize a single word for decoration.
- Numbers in tables, stats and the seat HUD use `font-variant-numeric: tabular-nums`.
- Line length: body 68 characters, lead 56, headlines break by meaning, not by width. Headlines are left aligned.
- Serif text needs 5% more line height than the sans at the same size; the scale above already includes it.

---

## 5. Space, grid, radius, elevation

### 5.1 Spacing (4 px base)

`4, 8, 12, 16, 24, 32, 48, 64, 96, 128`. Home page sections are separated by 128 px on desktop (96 on tablet, 64 on mobile). Components use 8 to 24 px inside.

### 5.2 Layout grid

- Container: max width 1240 px, 12 columns, 24 px gutters; page padding 40 px (24 on mobile). The hero canvas may bleed to the right viewport edge.
- App workspace: full viewport, no container; panels are fixed width (section 9).

### 5.3 Radius (a hierarchy, not one value)

| Token | Value | Use |
| --- | --- | --- |
| `--r-xs` | 6 px | Chips, badges, tooltips |
| `--r-sm` | 10 px | Buttons, inputs, tabs |
| `--r-md` | 16 px | Cards, panels, dialogs |
| `--r-lg` | 28 px | Hero canvas frame, large media |
| `--r-pill` | 999 px | View pills, toggles |

### 5.4 Elevation (warm brown shadows)

| Token | Value | Use |
| --- | --- | --- |
| `--shadow-1` | `0 1px 2px rgba(59,36,32,.08), 0 4px 12px rgba(59,36,32,.08)` | Cards at rest |
| `--shadow-2` | `0 8px 24px rgba(59,36,32,.18)` | Floating cards over the canvas, menus (the PRD card shadow) |
| `--shadow-3` | `0 24px 64px rgba(59,36,32,.28)` | Dialogs, the hero canvas frame |

HUD and cards that float over the 3D canvas use `rgba(251,244,232,.86)` (surface) with `backdrop-filter: blur(14px)` so the hall stays visible; this is functional, not decorative.

---

## 6. Motion

| Moment | Spec |
| --- | --- |
| **Hero sequence (the one orchestrated move)** | On first load only: the canvas fades in (300 ms), the camera glides from the Mandap view up to the Side Angle view in 3.2 s with `cubic-bezier(.65,0,.35,1)`, the hall lights rise (bloom 0 to full) at the same time, then the Table 05 card and the seat-view picture appear once (200 ms each, 400 ms apart). After that the hero idles with a 3 degree azimuth drift over 24 s; any pointer input stops it |
| Scroll-driven camera (views section) | The sticky canvas flies between the five view poses as the matching list item reaches 40% of the viewport. This responds to the person's scroll and shows what changed |
| Hover and press | Colour and shadow transitions only, 150 ms ease-out. No translate on hover |
| Panels, dialogs, toasts | Open 180 ms ease-out (opacity and 8 px translate); close 120 ms |
| Solve progress | Each stage tick fills in 200 ms when its state completes |
| Reduced motion | The hero sequence is a single static frame with the cards visible; scroll-driven flights become cuts; the drift is off |

No other entrance animations. Sections appear as they are.

---

## 7. Iconography and imagery

- **Icons:** Lucide, 1.5 px stroke, 20 px in UI and 18 px inside pills, colour `currentColor` (`--brown` by default, `--maroon` for actions, white on pills). One set only. Wheelchair uses the standard accessibility glyph. Do not use emoji.
- **Imagery:** real screenshots and live embeds of the 3D hall. Screenshots are captured at 2x with the same camera presets as the app (section 6.1 of the PRD). No stock photography.
- **Diagrams:** flat shapes in `--blush`, `--blush-mat`, `--maroon` and `--brown`; lines 1.5 px; labels in Hanken Grotesk 13 px.
- **AWS service names:** written in plain text. If the official AWS Architecture Icons are used, follow their usage guidelines and do not recolour them.

---

## 8. Components

States for every interactive component: default, hover, pressed, focus-visible, disabled. Focus ring: `outline: 3px solid var(--crimson); outline-offset: 2px`.

### 8.1 Button

| Variant | Fill | Text | Border | Hover | Use |
| --- | --- | --- | --- | --- | --- |
| Primary | `--maroon` | white | none | `--crimson` (pressed `--maroon-pressed`) | One per view: Open demo wedding, Solve seating |
| Secondary | `--surface` | `--maroon` | 1 px `--line-strong` | `--ivory` fill | Watch the video, Add late RSVP |
| Ghost | transparent | `--maroon` | none | `--blush-wash` fill | Tertiary actions, toolbar |
| Danger | `--danger-bg` | `--danger` | none | darker bg | Remove guest |

Height 44 px (36 px compact in panels), horizontal padding 20 px, radius `--r-sm`, UI label type. Icon 18 px with 8 px gap, placed before the text. No trailing arrows. Disabled: fill `--line`, text `--ink-3`.

### 8.2 View pill (the five views)

- Shape: pill, 40 px high, padding 0 16 px, icon 18 px plus label. This is the pill from the reference image.
- Default: `--brown` fill, white text and icon, no border.
- Hover: `--pill-hover` fill.
- Active: `--brown` fill, white text, and a 3 px `--gold` underline bar inside the bottom edge of the pill (inset 14 px from each side). The bar is a shape, so the active state does not rely on colour alone.
- Disabled (Guest before a seat is chosen): 50% opacity, tooltip 'Pick a seat first'.
- Icons: Mandap, Guest, Side angle, Top, Table (Lucide `columns-3`, `user-round`, `box`, `layout-grid`, `utensils-crossed` or a custom round-table glyph).
- Placement: top-left of the canvas, 16 px inset, 8 px gap.

### 8.3 Card

`--surface` fill, 1 px `--line`, radius `--r-md`, `--shadow-1`, padding 20 px. Title in Title style. Cards on a page are not identical: size and content differ, and the home page avoids repeating the same card more than twice in a row. Cards that float over the canvas use `--shadow-2`.

### 8.4 Legend card (Top view)

- Width 232 px, surface 92% with blur, radius `--r-md`, `--shadow-2`, padding 16 px.
- Title 'Legend' in UI label. Four rows: 10 px dot in the zone colour, name in Small, table range in Caption `--ink-3` (generated from data).
- Wheelchair row: glyph in `--maroon` plus 'Wheelchair access'.
- Divider `--line`, then three stat rows with a 20 px icon, label in Small, value in UI label with tabular numerals: Total guests, Total tables, Seats per table. Values come from the plan.

### 8.5 Table card

- Width 320 px. Header: 'Table 05' in Title, a status badge on the right (Warm 0.72 in `--success-bg` with `--foliage` text, Cold with a `--heat-cold` dot on `--ivory`, Accessible with the wheelchair glyph in `--maroon`).
- Body: 'Capacity: 10 seats'; guest list with a zone dot, name, and category in Caption; first four guests, then a link 'Show 6 more'.
- Footer: Primary compact 'Open table', Ghost 'View from a seat'.

### 8.6 Seat card

Table and seat ('Table 05, seat 1'), guest name, tier badge (P0 to P4 as plain words: Needs warmth, Prefers warmth, No preference), view badge (Front, Side, Over the shoulder, Back turned) with the score in tabular numerals, up to three reasons from the plan, and the Primary button 'View from this seat'.

### 8.7 Seat HUD (Seat view)

| Part | Position | Spec |
| --- | --- | --- |
| Seat chip | Top centre | Surface 86% blur, radius pill, 'Table 05, seat 1, Rajesh Sharma' in UI label, zone dot at the start |
| View badge | Top right | Pill: band name and score, e.g. 'Front, 90'. Colour by band: Front `--success-bg` with `--foliage` text, Side `--blush-wash` with `--maroon` text, Over the shoulder `--warning-bg` with `--warning` text, Back turned `--danger-bg` with `--danger` text |
| Bearing line | Under the chip | Caption: 'Mandap 10.2 m, 22 degrees right, 5 degrees up' |
| Minimap | Bottom left | 180 x 130, radius `--r-md`, surface 90%; tables as dots in zone colours; seat dot `--maroon` with a white ring; cone in `rgba(123,20,38,.20)` with a 1 px `--maroon` edge; mandap marker as a small stage glyph in `--gold` |
| D-pad | Bottom centre | Four 44 px round buttons (up, down, left, right) around a 36 px centre button (recentre). Surface 90%, `--maroon` glyphs. Hold to keep turning |
| Angle buttons | Row above the D-pad | Ghost pill buttons: Mandap, Left, Right, Up, Down, Table, Behind |
| Seat switcher | Bottom right | Two 40 px round buttons (previous and next seat) and a Ghost 'Back' button |

### 8.8 Solve stepper

A horizontal list of five stages: Validate, Score seats, Solve, Check, Save. Each is a 10 px node with a label below in Caption. Pending: `--line` node and `--ink-3` text. Running: `--maroon` node with a 2 px `--crimson` ring pulse (1.2 s, stops on reduced motion). Done: filled `--maroon` with a white check. Failed: `--danger`. A thin 2 px `--line` connector joins nodes and turns `--maroon` behind completed ones. The order is a true sequence, so the stage numbers may be shown on the home page version; the app version uses labels only.

### 8.9 Inputs and search

Height 44 px, radius `--r-sm`, 1 px `--line-strong`, white fill, placeholder `--ink-3`. Hover: `--ivory` fill. Focus: border `--maroon` plus the focus ring. Error: border `--danger`, message in Small `--danger` below with plain instructions. Search input has a 20 px leading icon. Labels sit above the field in UI label.

### 8.10 Chips and badges

Radius `--r-xs`, 24 px high, padding 0 8 px, Caption weight 600. Zone chip: 8 px dot plus name on `--ivory`. Status chips use the semantic pairs from section 3.2. Moved chip: `--moved-glow` dot on `#FFF6DD`.

### 8.11 Tabs (left panel)

Text tabs in UI label (`--maroon` when active, `--ink-2` otherwise) with a 2 px `--maroon` underline for the active tab, 24 px spacing, no boxes. Counts in a Caption badge on `--blush-mat` (for example Guests 400).

### 8.12 Data table (guest list, plan list)

Row height 44 px, header in UI label on `--ivory`, rows separated by `--line`, hover `--ivory`, selected `--blush-wash` with a 3 px `--maroon` bar on the left edge. Numbers right aligned with tabular numerals. Sticky header.

### 8.13 Toast

Bottom centre, `--surface`, radius `--r-md`, `--shadow-2`, 4 px left bar in the semantic colour, title in UI label, one line of Small text, optional text button. Auto-dismiss in 6 s (never for errors). The action name matches the button that caused it: the Solve button produces 'Seating solved'.

### 8.14 Dialog

`--surface`, radius `--r-md`, `--shadow-3`, max width 520 px, scrim `rgba(59,36,32,.45)`. Title, body, then the buttons right aligned with the primary last. Esc closes.

### 8.15 Tooltip

`--brown` fill, white Caption text, radius `--r-xs`, 8 px padding, 150 ms delay.

### 8.16 Empty and loading states

- Skeletons are `--line` blocks with no shimmer.
- Empty guest list: 'No guests yet. Import a CSV or load the demo wedding.' with two buttons.
- No plan: 'No seating plan yet. Press Solve seating to place 376 confirmed guests.' (the number comes from data).
- Infeasible: title 'This wedding does not fit as entered', then a list of reasons, each with the fix: 'Seats: 410 guests for 400 seats. Open another table or remove 10 guests.'

---

## 9. App workspace (after Open demo wedding)

### 9.1 Desktop layout

```text
┌──────────────────────────────────────────────────────────────────────────────────────────┐
│ Vivaha   Sharma wedding, 18 Dec                    [Add late RSVP] [Share] [Solve seating]│  56 px, surface, 1 px bottom line
├───────────────┬──────────────────────────────────────────────────────────────────────────┤
│ Guests Rules  │ [Mandap][Guest][Side angle][Top][Table]                      Quality: High │
│ Plan          │                                                                          │
│ ┌───────────┐ │                                                                          │
│ │ Search    │ │                       3D HALL CANVAS                                     │
│ └───────────┘ │                                                                          │
│ Rajesh S.  T05│                                    ┌───────────────┐                     │
│ Sunita S.  T05│                                    │ Legend / Table │                    │
│ Kamla D.   T05│                                    │ card (floating)│                    │
│ ...           │  ┌─ minimap ─┐                     └───────────────┘                     │
│ 320 px        │  └───────────┘     [Winter] [Zones] [Conflicts]   ▓▓▓▓▓░ Solving…       │
└───────────────┴──────────────────────────────────────────────────────────────────────────┘
```

- Top bar 56 px, `--surface`, 1 px `--line` bottom. Left panel 320 px, `--surface`, 1 px `--line` right border, collapsible to 0 (shortcut `[`). Page behind panels is `--ivory`.
- Canvas fills the rest. Background outside the hall (Top and Side views) is `--canvas-bg`.
- The bottom overlay bar holds overlay toggles (Ghost pills with a switch), the solve stepper while running, and the dev FPS readout.

### 9.2 Mobile layout (under 768 px)

```text
┌───────────────────────┐
│ Vivaha        [Solve] │  52 px
├───────────────────────┤
│ [Mandap][Guest][Side… │  scrolls sideways
│                       │
│     3D HALL CANVAS    │
│                       │
│   ┌ D-pad (in seat) ┐ │
├───────────────────────┤
│ ═══ drag handle       │  bottom sheet: Guests, Rules, Plan
│ Search guests         │
└───────────────────────┘
```

Bottom sheet (`--surface`) snaps at 96 px, 50% and 90% of the height. Seat HUD collapses: the minimap becomes a button that opens it as a sheet.

### 9.3 Guest share page (read only)

Single column, mobile first, on `--ivory`. Top: 'Your seat' as Title, guest name, 'Table 05, seat 1'. Then the seat view canvas at 4:5 with the D-pad and angle buttons. Below: a Top view minimap with the cone and a short sentence ('Your table is the fifth on the left, next to the red carpet.'). No organizer controls, no other guests' names.

---

## 10. Home page

Goal: in ten seconds a visitor understands the product, sees the real 3D hall, and opens the demo wedding. Judges and organizers are both the audience. The page has one primary action everywhere: **Open demo wedding**. Page background is `--ivory`; bands that need separation use `--surface`.

### 10.1 Page structure

1. Navigation
2. Hero (live 3D hall on a blush mat)
3. The problem (draught, warm tables, before and after)
4. Five views (sticky canvas that follows scroll)
5. Stand at any seat (live seat view and the view scale)
6. The solver (what it never breaks, what it balances)
7. Late RSVP (a real sequence)
8. Built on AWS (architecture and the live workflow)
9. Guest share link
10. Closing band
11. Footer

### 10.2 Navigation

- 68 px, `--surface` at 88% with blur, 1 px `--line` bottom, sticky.
- Left: mark and wordmark. Centre-left links in UI label (`--brown`, `--maroon` on hover): How it works, Views, Solver, AWS. Right: Ghost 'GitHub' with the icon, Primary compact 'Open demo wedding'.
- Mobile: wordmark, Primary compact button, and a menu button opening a full-height sheet.

### 10.3 Hero

**Layout.** Text on the left (5 columns), the 3D canvas on the right bleeding off the viewport edge (about 62% of the width, 640 to 720 px high). The canvas sits on a `--blush-mat` mat: a block offset 16 px down and left behind it, radius `--r-lg`, so the canvas looks matted like a framed print. The canvas has radius `--r-lg` on its left corners and none on the right where it bleeds.

```text
┌──────────────────────────────────────────────────────────────────────────────────────────┐
│ ◯ Vivaha     How it works  Views  Solver  AWS                     [GitHub] [Open demo wedding]│
├──────────────────────────────────────────────────────────────────────────────────────────┤
│                                                  ┌────────────────────────────────────────┤
│   A seating plan                                 │ [Mandap][Guest][Side angle][Top][Table]│
│   you can walk                                   │                                        │
│   through.                                       │            LIVE 3D BANQUET HALL        │
│                                                  │      (warm light, red carpet, mandap)  │
│   Solve who sits where for 400 guests,           │                              ┌────────┐│
│   keep Dadi warm and away from the door,         │                              │Table 05││
│   then stand at any seat and see what            │   ┌────────────┐             │Warm 0.72│
│   the guest will see.                            │   │ seat view  │             │...      ││
│                                                  │   │ picture    │             └────────┘│
│   [Open demo wedding]  [Watch the video]         │   └────────────┘  [Solve seating]      │
│                                                  └────────────────────────────────────────┘
│   Runs on AWS Amplify, Step Functions and Lambda.                                        │
│   Built for Winter Hacks 2026.                                                           │
└──────────────────────────────────────────────────────────────────────────────────────────┘
```

**Copy.**

| Element | Text |
| --- | --- |
| Headline (Display 1, `--maroon`) | A seating plan you can walk through. |
| Lead | Solve who sits where for 400 guests, keep Dadi warm and away from the door, then stand at any seat and see what the guest will see. |
| Primary button | Open demo wedding |
| Secondary button | Watch the video (3 min) |
| Note (Small, `--ink-3`) | Runs on AWS Amplify, Step Functions and Lambda. Built for Winter Hacks 2026. |

**Behaviour.**

- The canvas is the real `HallEngine` with the demo plan already loaded and the view pills active. A person can drag to orbit, click a chair to fly to its seat, or press Solve seating to watch the stepper.
- Load sequence: the single orchestrated motion in section 6. The picture-in-picture seat view (280 x 170, radius `--r-md`, 2 px `--surface` border, `--shadow-2`, bottom-left of the canvas) shows Dadi's seat; the Table 05 card (section 8.5, compact) sits on the right.
- Fallback when WebGL is unavailable or on very small devices: a pre-rendered screenshot of the same composition (same crop, same cards drawn over it) with a button 'Load the live hall'.
- Headline sits left aligned, three lines at Display 1; the lead is 56 characters wide.

### 10.4 The problem

**Layout.** A two-column block on `--ivory`. Left (4 columns): copy. Right (8 columns): a before and after Top view in one frame with a draggable divider.

```text
┌────────────────────────────────┬─────────────────────────────────────────────────────────┐
│ Everyone wants the same        │  By hand            ┃               With Vivaha          │
│ warm table.                    │ ┌─────────────────┐ ┃ ┌─────────────────────────────┐   │
│                                │ │ top view, T34   │ ┃ │ top view, T05               │   │
│ A winter hall has about 120    │ │ Dadi near door, │◀▶┃ │ Dadi warm, front, accessible │   │
│ warm seats and 180 requests.   │ │ draught arrows  │ ┃ │ heat decal                   │   │
│ Grandparents, a new mother,    │ └─────────────────┘ ┃ └─────────────────────────────┘   │
│ and two uncles who must never  │  Warm seats   ▓▓▓▓▓▓▓▓▓▓▓▓ 120                          │
│ share a table.                 │  Requests     ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓ 180                    │
└────────────────────────────────┴─────────────────────────────────────────────────────────┘
```

| Element | Spec |
| --- | --- |
| Headline (Display 2) | Everyone wants the same warm table. |
| Copy (Body) | A winter hall has about 120 warm seats and 180 requests. Grandparents, a new mother, two uncles who must never share a table, and a wheelchair that needs room: someone is always left in the draught unless the plan decides who goes first. |
| Before and after | The Top view with the winter overlay on, split by a draggable divider (handle 44 px, `--maroon` with a white arrow glyph). Left half: hand-made plan; right half: Vivaha plan. Pins explain two guests in plain words: 'Dadi, 78: Table 34, 1.9 m from the door, warmth 0.18' and 'Dadi, 78: Table 05, warmth 0.72, faces the mandap' |
| Supply and demand bars | Two horizontal bars: warm seats (`--heat-warm`) and warm requests (`--maroon`), values in tabular numerals, bound to the demo data |

The divider moves with the pointer or arrow keys; it is a responsive action, not an autoplay.

### 10.5 Five views

**Layout.** A scroll section with a sticky canvas on the right (7 columns, 560 px high, radius `--r-lg`, on a `--blush-mat` mat) and a list of five entries on the left (5 columns). The active entry is the one at 40% of the viewport; the canvas flies to the matching pose with the PRD flight rules.

| Entry | Heading | One-line description |
| --- | --- | --- |
| Mandap | See the stage as guests arrive | Stand on the red carpet and look at the mandap, the canopy and the chandeliers. |
| Guest | Sit where they sit | Pick any seat and see the table, the centrepiece and the mandap from eye height. |
| Side angle | Read the room | Look across the hall from a corner and check how tables, aisle and stage relate. |
| Top | Plan the floor | Every table in its zone colour, with wheelchair tables and live totals. |
| Table | Check one table | Placard, capacity and the first guests at the table, with the accessible badge. |

Each entry has a Title heading and one line of Body text, with the active one showing a 3 px `--gold` bar on its left edge and its heading in `--maroon` (inactive headings are `--brown`). The five entries are alternatives, not steps, so they carry no numbers. On mobile the section becomes a horizontally swipeable row of five screenshots with the same captions.

### 10.6 Stand at any seat

**Layout.** Left (7 columns): a live seat view canvas (16:10, radius `--r-lg`) with the HUD from section 8.7. Right (5 columns): the explanation and the view scale.

| Element | Spec |
| --- | --- |
| Headline | Stand at any seat. |
| Copy | Drag to look around. Use the arrow keys to turn, R to face the mandap again, and the comma and full stop keys to move to the next chair. |
| View scale | A horizontal bar 100% wide divided into four segments for the turn angle bands: Front (0 to 45 degrees, `--success-bg`), Side (46 to 100, `--blush-wash`), Over the shoulder (101 to 140, `--warning-bg`), Back turned (140 to 180, `--danger-bg`). Each segment is labelled. A 14 px `--maroon` marker with a white ring shows the current seat's angle and moves as the guest changes seat. The scale encodes data, so it is a structural device, not decoration |
| Seat comparison | Two small seats shown side by side: Table 05, seat 1 (Front, 90) and Table 05, seat 6 (Back turned, 47), each as a live thumbnail with the HUD badge |

### 10.7 The solver

**Layout.** Headline spanning 6 columns on the left; a two-column table on the right; a chart under both.

| Element | Spec |
| --- | --- |
| Headline | Some rules never bend. Others are balanced. |
| Table, left column: Never broken | Table capacity. Wheelchair users at accessible tables. Two uncles at different tables. Caregivers with their guests. Pinned seats stay |
| Table, right column: Balanced | Dadi and other grandparents warm and away from the draught. Families together. A good view of the mandap. Zones that match the guest list. Few moves after a late RSVP |
| Chart | A stacked horizontal bar per priority group (Needs warmth, Prefers warmth, Hosts and VIP, Asked for warmth) showing guests who got a warm table in `--heat-warm` and the rest in `--line`; values bound to the plan's scarcity report |
| Note (Small) | The same input and seed always produce the same plan, and the plan says why each guest sits where they do. |

The table is a real two-column data table (section 8.12 styling) with a header row; it is not a pair of cards.

### 10.8 Late RSVP

A true sequence, so numbers are allowed.

```text
┌──────────────────────────────────────────────────────────────────────────────────────────┐
│  A family RSVPs at 11 pm.                                                                │
│                                                                                          │
│  1  Add the family          2  The repair runs          3  See who moved                 │
│  Mehta family, six guests,  Step Functions keeps       ┌─────────────┐┌─────────────┐   │
│  Nani is 82.                every vulnerable guest      │ before      ││ after, moved │   │
│                             in place first.             │             ││ seats glow   │   │
│                                                         └─────────────┘└─────────────┘   │
│  Six seated. Three moved. None of the vulnerable guests moved.                           │
└──────────────────────────────────────────────────────────────────────────────────────────┘
```

- Three steps in a row, each with a 32 px `--blush-mat` circle holding the step number in UI label (`--maroon`).
- Two Top view thumbnails (before and after) in `--r-md` frames; moved seats glow `--moved-glow`.
- The result sentence is Title style and is bound to `movedGuests` from the real plan.
- Button: Secondary 'Run this repair in the demo'.

### 10.9 Built on AWS

**Layout.** A full-width `--surface` band with a horizontal architecture diagram, and under it the real workflow.

```text
 Browser        Amplify Hosting     API Gateway      Lambda          Step Functions                 DynamoDB
 ┌──────┐      ┌──────────────┐    ┌───────────┐   ┌──────────┐   ┌─────────────────────────┐    ┌────────┐
 │ 3D   │ ───▶ │ serves the   │ ─▶ │ REST API  │ ─▶│ API and  │ ─▶│ Validate ▸ Score ▸ Solve │ ─▶│ plans  │
 │ app  │      │ app, builds  │    │ throttled │   │ solver   │   │ ▸ Check ▸ Save           │    │ guests │
 └──────┘      │ from GitHub  │    └───────────┘   └──────────┘   └─────────────────────────┘    └────────┘
               └──────────────┘
```

| Element | Spec |
| --- | --- |
| Headline | Built on AWS, and you can see it work. |
| Copy | Amplify hosts the 3D app. API Gateway and Lambda run the API and the solver. Step Functions runs the steps in order, retries them and records every run. DynamoDB keeps guests and plans. |
| Diagram | Nodes are rounded rectangles (`--r-md`, `--ivory` fill, 1.5 px `--blush` border); the Step Functions node is larger with a `--blush-mat` fill and the five stages inside. Lines are 1.5 px `--maroon`. Labels in UI label and Caption |
| Live replay | When the diagram enters the viewport it plays the five stages once, filling each node `--maroon` in order over 2.5 s. This is the only autoplay below the hero, and it shows the workflow doing real work |
| Badge | A small chip 'Built for Winter Hacks 2026 with AWS Builder Center' near the diagram, on `--blush-mat` with `--maroon` text |

### 10.10 Guest share link

**Layout.** Left (6 columns): copy and the Primary button. Right (6 columns): a phone frame (`--r-lg`, 10 px `--brown` border) showing the guest share page (section 9.3) with the seat view and a QR code beside it.

| Element | Text |
| --- | --- |
| Headline | Send each guest their own view. |
| Copy | One link or QR code per guest. They see their table, their seat and the view of the mandap, and nothing about anyone else. |
| Button | Open a sample guest link |

### 10.11 Closing band

Full width, `--maroon` background, 128 px vertical padding. Headline (Display 2, `--ivory`): 'See your wedding before it happens.' One button on this dark band uses `--ivory` fill with `--maroon` text: 'Open demo wedding'. Beside it a Ghost-on-dark button 'Read the architecture' (`--ivory` text, 1 px `--ivory` 40% border). A 2 px `--gold` rule, 64 px wide, sits above the headline. Behind the text, a very low contrast screenshot of the Top view at 12% opacity is allowed; no gradients.

### 10.12 Footer

`--surface`, 1 px `--line` top, 64 px padding. Three columns: product links (How it works, Views, Solver, AWS), build links (GitHub, README, Architecture, Asset credits), event line ('Built for Winter Hacks 2026, WeMakeDevs and AWS Builder Center'). Below: the tagline and a small line 'Hall models and textures are credited in the asset list.' Small type in `--ink-3`; links `--maroon`.

---

## 11. Responsive behaviour

| Breakpoint | Width | Changes |
| --- | --- | --- |
| Desktop XL | 1280 and up | Layout as specified |
| Desktop | 1024 to 1279 | Container 960 px; hero canvas 56% of width |
| Tablet | 768 to 1023 | Hero stacks: text first, canvas below at full width and 560 px high; sticky views section becomes a tab row with one canvas; left panel in the app becomes a drawer |
| Mobile | under 768 | Single column; hero canvas below the CTAs at 4:5; Display 1 at 44 px; views section is swipeable screenshots; app panels are bottom sheets; quality defaults to Low |

The hero canvas on mobile is only interactive after a tap on 'Explore the hall', so page scrolling is never trapped by the canvas.

---

## 12. Accessibility

- Contrast: body 4.5:1 or better, large text 3:1, UI boundaries 3:1. The approved pairs are in section 3.3; check any new pairing. The two zone label exceptions are explained in section 3.4.
- Keyboard: every control reachable; visible focus ring on all interactive elements; the canvas is focusable and documents its keys in a Help dialog (`?`).
- The 3D view always has a non-3D equivalent: the Guests list opens any seat, and the Plan tab lists tables and guests.
- Live regions announce solve stages and results ('Solve finished: 376 guests seated, 0 conflicts').
- Reduced motion: section 6.
- Targets 44 by 44 px minimum on touch. No information by colour alone: zone colours always come with a label, band colours with a name, status with an icon or text, the active view pill with a gold bar.
- Language attribute set; fonts support Devanagari if guest names use it.

---

## 13. Content and microcopy

Voice: calm, plain, specific. Sentence case. Active voice. The name of an action stays the same through the flow.

| Moment | Text |
| --- | --- |
| Primary actions | Open demo wedding. Solve seating. Add late RSVP. View from this seat. Share seat link |
| Solve started | Solving seating for 376 guests |
| Solve finished (toast) | Seating solved. 376 guests seated, no conflicts |
| Repair finished (toast) | Repair finished. 6 seated, 3 moved |
| Infeasible | This wedding does not fit as entered. Seats: 410 guests for 400 seats. Open another table or remove 10 guests |
| Not seated | Not seated yet. Solve seating to place this guest |
| Seat view hint (first visit, once) | Drag to look around. Press R to face the mandap |
| Back-turned seat | This seat faces away from the mandap. Guests can turn their chair |
| Empty guests | No guests yet. Import a CSV or load the demo wedding |
| Error | Could not reach the server. Your plan is saved on this device. Try again |
| Wheelchair table | Accessible table, room for a wheelchair beside seat 4 |

Avoid: 'Oops', 'Something went wrong', 'Submit', 'Click here', 'Awesome', exclamation marks, and system terms such as 'execution' or 'payload' in user-facing text (the AWS section may name services).

---

## 14. Implementation

### 14.1 CSS variables (`apps/web/src/styles/tokens.css`)

```css
:root {
  /* core palette (PRD section 3.1) */
  --maroon: #7B1426;   --crimson: #A31C2E;
  --ivory: #F5ECDD;    --surface: #FBF4E8;
  --gold: #C9A24B;     --blush: #E8A5A5;
  --foliage: #3F6B3A;  --brown: #3B2420;   --white: #FFFFFF;

  /* derived tints */
  --blush-mat: #F0D3C9;  --blush-wash: #F7E4DB;
  --line: #E6D5BC;       --line-strong: #9C8160;
  --ink-2: #6B4A42;      --ink-3: #7A5B52;
  --maroon-pressed: #5C0F1D;  --pill-hover: #52352F;

  /* semantic */
  --success: #3F6B3A;  --success-bg: #E5EDDF;
  --warning: #6B4A00;  --warning-bg: #F4E6BF;
  --danger:  #D32F2F;  --danger-bg:  #FBE3E3;

  /* zones (PRD) */
  --zone-family: #2F5BD8;  --zone-friends: #4C8C2B;
  --zone-relatives: #9B2FB3;  --zone-vip: #C8660F;

  /* scene overlays (PRD) */
  --heat-warm: #E8782A;  --heat-cold: #3B6FB6;
  --moved-glow: #E7B84A;  --canvas-bg: #E6D5BC;

  /* radius */
  --r-xs: 6px;  --r-sm: 10px;  --r-md: 16px;  --r-lg: 28px;  --r-pill: 999px;

  /* elevation */
  --shadow-1: 0 1px 2px rgba(59,36,32,.08), 0 4px 12px rgba(59,36,32,.08);
  --shadow-2: 0 8px 24px rgba(59,36,32,.18);
  --shadow-3: 0 24px 64px rgba(59,36,32,.28);

  /* type */
  --font-display: 'Young Serif', Georgia, 'Times New Roman', serif;
  --font-ui: 'Hanken Grotesk', system-ui, -apple-system, 'Segoe UI', sans-serif;

  /* motion */
  --ease-out: cubic-bezier(.2,.7,.2,1);
  --ease-camera: cubic-bezier(.65,0,.35,1);
}

html { background: var(--ivory); color: var(--brown); font-family: var(--font-ui); }
h1, h2 { font-family: var(--font-display); font-weight: 400; color: var(--maroon); }
:focus-visible { outline: 3px solid var(--crimson); outline-offset: 2px; }
@media (prefers-reduced-motion: reduce) { * { animation: none !important; transition-duration: 0.01ms !important; } }
```

### 14.2 Tailwind extension (`tailwind.config.ts`)

```ts
import type { Config } from 'tailwindcss';

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        maroon: { DEFAULT: '#7B1426', pressed: '#5C0F1D' },
        crimson: '#A31C2E',
        ivory: '#F5ECDD',
        surface: '#FBF4E8',
        gold: '#C9A24B',
        blush: { DEFAULT: '#E8A5A5', mat: '#F0D3C9', wash: '#F7E4DB' },
        foliage: '#3F6B3A',
        brown: { DEFAULT: '#3B2420', hover: '#52352F' },
        ink: { 2: '#6B4A42', 3: '#7A5B52' },
        line: { DEFAULT: '#E6D5BC', strong: '#9C8160' },
        success: { DEFAULT: '#3F6B3A', bg: '#E5EDDF' },
        warning: { DEFAULT: '#6B4A00', bg: '#F4E6BF' },
        danger: { DEFAULT: '#D32F2F', bg: '#FBE3E3' },
        zone: { family: '#2F5BD8', friends: '#4C8C2B', relatives: '#9B2FB3', vip: '#C8660F' },
        heat: { warm: '#E8782A', cold: '#3B6FB6' },
      },
      fontFamily: {
        display: ['"Young Serif"', 'Georgia', 'serif'],
        ui: ['"Hanken Grotesk"', 'system-ui', 'sans-serif'],
      },
      borderRadius: { xs: '6px', sm: '10px', md: '16px', lg: '28px' },
      boxShadow: {
        1: '0 1px 2px rgba(59,36,32,.08), 0 4px 12px rgba(59,36,32,.08)',
        2: '0 8px 24px rgba(59,36,32,.18)',
        3: '0 24px 64px rgba(59,36,32,.28)',
      },
    },
  },
} satisfies Config;
```

### 14.3 Font loading

```html
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Hanken+Grotesk:wght@400;500;600;700&family=Young+Serif&display=swap" rel="stylesheet">
```

### 14.4 Notes for the implementing agent

- Build the tokens file first and import it before any component CSS. Components read variables; no hex values inside components.
- The 3D scene keeps its own palette from the PRD; the UI now uses the same palette, so labels and overlays use the same tokens as the rest of the interface.
- CSS 2D labels over the canvas (table labels, tooltips) use the pill style: `--surface` at 90%, `--brown` text, `--r-pill`, 13 px, `--shadow-1`.
- Table discs in Top view: 26 px circles in the zone colour with a 1.5 px white ring, label in Caption weight 700 and white (section 3.4).
- Avoid specificity clashes: use one utility or one component class per property; do not combine a section-level selector with an element-level selector that sets padding or margin on the same node.
- Keep section spacing in one place (a `Section` wrapper) so padding is never set twice.

---

## 15. Design QA checklist

- [ ] Every colour in the UI comes from section 3. The core palette matches PRD section 3.1; derived tints are only those listed in 3.2.
- [ ] The home page hero shows the real 3D hall, not a screenshot, on desktop; the fallback screenshot matches the crop.
- [ ] Only one non-user-triggered animation runs on load (the hero move); the AWS diagram replay runs once on entering the viewport.
- [ ] No gradients, no uppercase labels, no trailing arrows, no emoji, no middle-dot strings, no monospace labels.
- [ ] Gold is never used for text and never as the only signal.
- [ ] Radius, shadow and spacing tokens only; no one-off values.
- [ ] Every text and boundary colour pair meets the contrast targets in section 3.3 (zone label exceptions: section 3.4).
- [ ] Focus ring (`--crimson`) visible on every interactive element, on both ivory and surface backgrounds.
- [ ] Zone, band and status information is never conveyed by colour alone.
- [ ] Numbers in the legend, HUD and tables use tabular numerals.
- [ ] The five views, the legend card and the table card match the PRD (section 6 and section 9) in content.
- [ ] Mobile: no horizontal page scroll, canvas does not trap scrolling, targets are 44 px or larger.
- [ ] Reduced motion setting removes the hero move, drift, replay and pulses.

---

## Amendment 1: home page motion

Replaces the section 6 line "No other entrance animations" with exactly these allowed moves, and nothing else:

- **M1 Logo cutout reveal (intro, plays once per session):** A full-screen maroon (`#7B1426`) panel covers the page while assets load with an SVG mask cut-out of the Vivaha mark (ring of 10 dots around a central disc) and a thin ivory byte-progress bar (`scaleX` only). When the hero engine is ready and at least 900 ms have elapsed, the mark cut-out scales around the viewport centre with `--ease-camera` over 1.1 s until the panel is gone.
- **M2 Letter-grid reveal (Display 1 and Display 2 headlines only):** Split headings into clipped character cells (`aria-label` keeps the full text; character spans are `aria-hidden`). Each glyph slides up from 100% with diagonal stagger (`(col + row) * 14 ms`, total at most 900 ms, `--ease-out`). Starts when M1 ends for the hero Display 1 headline, and on entering the viewport once for Display 2 headlines.
- **M3 Mask wipe (media frames):** The hero canvas frame, before-and-after frame, and phone frame reveal once from `clip-path: inset(0 0 100% 0)` to `clip-path: inset(0)` over 700 ms (`--ease-out`).
- **M4 Scroll-linked camera and smooth scrolling:** The sticky views camera in section 10.5 follows scroll progress with `dt`-based lerp smoothing (about 0.1 per frame at 60 fps) using the shared camera flight functions, paired with Lenis smooth inertial scrolling on non-touch desktops inside one shared `requestAnimationFrame` loop. Never traps scrolling inside any canvas.
- **M5 Hover and press:** Colour and shadow only, 150 ms (unchanged).

Rules:
- All moves animate only `transform`, `opacity`, and `clip-path` (never `width`, `height`, `top`, or `left`).
- No gradients, no new colours, and no motion on body text.
- Reduced motion (`prefers-reduced-motion: reduce`): M1, M2, and M3 are skipped (all content is visible immediately), M4 becomes instant cuts, and smooth scrolling is disabled.
- Every other rule in DESIGN.md remains unchanged.
