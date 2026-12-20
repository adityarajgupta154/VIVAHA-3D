# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Organizer (Priya, 28, primary):** Planning her sister's December wedding for 400 guests. Loads guest lists and seating rules, runs the solver, inspects and overrides the plan in 3D, handles last-minute RSVPs (such as three families confirming the night before while Dadi, 78, still needs a spot away from the door), and shares seat links.
- **Vulnerable / Elder Guest (Dadi Kamla, 78, persona):** Feels the winter cold, walks slowly, and wants to see the mandap without turning around.
- **Guest (Arjun, 24, secondary, read-only):** Opens a share link or QR code on his phone to find his table and see the first-person view of the mandap from his seat, with no organizer controls.
- **Hackathon Judges (evaluators):** Watch a demo video under 3 minutes and must immediately see the problem, a working product, and where AWS fits.

## Product Purpose

VIVAHA 3D seats 400 guests for a winter wedding using an AWS-orchestrated optimizer and renders the result as an interactive 3D banquet hall where every seat has a first-person view of the mandap.

**Success criteria (PRD Section 1):**
- Hard-constraint violations in any returned plan: `0`
- Full solve (400 guests, 40 tables): `10 s` or less (p95)
- Priority-0 guests (age 75+ or medical flag) at warm tables: `95%` or more when warm supply allows
- Late RSVP of one party of 6: `8` guests moved or fewer, `0` priority-0 guests moved if avoidable, `5 s` or less
- 3D frame rate: `60 fps` on a mid laptop; `30 fps` or more on a phone (Low preset)
- Demo video: `3:00` or less

## Positioning

Instead of manual reshuffling or opaque AI guesses, VIVAHA 3D uses an explicit, deterministic, AWS Step Functions + Lambda constraint solver paired with a unified 3D banquet hall where every guest seat renders its exact sightline to the mandap.

## Operating Context

Primary end-to-end organizer flow (PRD 4.4):
1. Open the app and load the demo event (hall + 400 sample guests, 376 confirmed / 24 pending) or import a CSV guest list.
2. Press **Solve** and follow live progress across the Step Functions stages.
3. Inspect the 40 coloured tables and stats in **Top View**, inspect a table card and open **Table View**, then click a seat to fly into **Seat View** and look around or toggle the **Winter overlay**.
4. Handle a late RSVP with incremental repair (moving as few guests as possible, protecting P0 guests, and highlighting moved seats).
5. Copy a per-guest share link or QR code for read-only mobile **Seat View**.

## Capabilities and Constraints

- **Must-ship (P0):** Config-driven hall (`hall.config.yaml`), CSV guest import with row-level error reporting, constraints (`cannotSitWith`, `mustSitWith`, `pinned`, `wheelchair`, warmth need, age), Step Functions solve with progress and plain-language infeasibility report, 5 animated 3D views (Mandap, Guest, Side Angle, Top, Table), first-person Seat View with look controls, Top View with legend and stats, Table View with placard and info card, and incremental Late RSVP repair.
- **Should-ship (P1):** Winter overlay (heaters, draught arrows, warmth heat-map, per-table warmth), conflict rings and warnings, per-guest read-only share link and QR, manual override with live validation, per-seat view quality badge and view cone.
- **Stretch (P2):** Scenario compare, CSV/PDF table-card export, 360° seat panorama, mobile gyroscope look.
- **Non-goals:** Payments, multi-venue editor, ray tracing, native apps, real-time multi-user editing, multi-language UI, LLM-generated seating.

## Brand Commitments

- **Product name:** VIVAHA 3D
- **Tagline:** Every Guest Matters. Every Seat Has a Purpose.

## Product Principles

1. A working end-to-end flow beats extra features.
2. Deterministic: the same input and seed produce the same plan.
3. Data-driven: hall layout, weights, and thresholds live in config files, never in code.
4. Honest failure: never report success while a hard constraint is violated; return plain-language infeasibility reasons instead of a fake plan.
5. Every number marked default in the PRD is a tunable constant under `config/`.

## Accessibility & Inclusion

- Wheelchair users require accessible tables and designated clear seat indices (`H2`).
- Priority tiers (`P0` age 75+ or medical, `P1` age 65–74 / infants / pregnant) protect vulnerable guests from winter draughts and unnecessary moves during late-RSVP repairs.
- Read-only share links must expose only the individual guest's own table, seat, and mandap view.
