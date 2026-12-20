# VIVAHA 3D — Product Requirements Document

Dec 13, 2026 · @aditya

VIVAHA 3D seats 400 wedding guests with an AWS-orchestrated solver, then shows the plan in an interactive 3D banquet hall where every seat has its own view of the mandap.

## 1. Product summary

**VIVAHA 3D** is a web app that (1) solves seating for a 400-guest winter wedding using an AWS-orchestrated optimizer and (2) renders the result as an interactive 3D banquet hall in which every seat has a first-person view of the mandap.

**Tagline:** Every Guest Matters. Every Seat Has a Purpose.

**Problem.** In winter, grandparents must sit away from the draught and near a heater, wheelchair users need clear space, two feuding uncles must not share a table, and every guest wants the same few warm tables. When one family RSVPs late, a manual planner reshuffles half the room.

**Solution.** The organizer loads guests and rules. A Step Functions workflow runs a Lambda-based solver that returns either a valid plan or an honest 'infeasible, and here is why'. The plan appears in a 3D hall styled after the reference image. A late RSVP triggers an incremental repair that moves as few guests as possible, and never the most vulnerable guests first.

### Users

- **Organizer (primary):** loads data, runs the solver, inspects and edits the plan, shares links.
- **Guest (secondary, read-only):** opens a link or QR code and sees their table and the view from their seat.
- **Hackathon judges:** watch a video under 3 minutes. They must see the problem, a working product, and where AWS fits.

### Success metrics

| Metric | Target | Measured by |
| --- | --- | --- |
| Hard-constraint violations in a returned plan | 0 | Validator Lambda and unit tests |
| Full solve, 400 guests, 40 tables | 10 s or less (p95) | Step Functions execution duration |
| Priority-0 guests (age 75+ or medical flag) at warm tables | 95% or more, when warm supply allows | scoreBreakdown in the plan |
| Late RSVP of one party of 6 | 8 guests moved or fewer; 0 priority-0 guests moved if avoidable; 5 s or less | movedGuests in the plan |
| 3D frame rate | 60 fps on a mid laptop; 30 fps or more on a phone (Low preset) | Built-in FPS readout |
| Demo video | 3:00 or less | Recording |

### Non-goals

Payments, a multi-venue editor, ray tracing, native apps, real-time multi-user editing, multi-language UI, and LLM-generated seating. The seating algorithm is explicit and testable, not a model call.

### Principles for the implementer

1. A working end-to-end flow beats extra features. The cut order is in section 13.
2. Deterministic: the same input and seed produce the same plan.
3. Data-driven: hall layout, weights and thresholds live in config files, never in code.
4. Honest failure: never report success while a hard constraint is violated.
5. Every number marked default in this document is a tunable constant under `config/`.

### Glossary

| Term | Meaning |
| --- | --- |
| Party | Guests that must or should sit together (a family). Unit of placement for the solver. |
| Priority tier P0 to P4 | P0 age 75+ or medical; P1 age 65 to 74, infants, pregnant; P2 hosts' family and VIP; P3 asked for warmth; P4 no preference. |
| Warmth | Table score from 0 to 1: heater coverage minus draught exposure. |
| Draught | Cold air exposure from doors and open sides, scored per table. |
| View score | Seat score from 0 to 100 for how well that seat sees the mandap. |
| Turn angle | Signed angle a seated guest must turn from the chair's facing direction to face the mandap. |
| Mandap focal point (M) | World point the guest should see: (0, 2.0, -12.5), the sofa on the stage. |
| Plan | One complete assignment of guests to tables and seats, with score, violations and explanations. |
| Delta | A late change: new parties, cancellations, or a party-size change. |
| Locked guest | A guest the organizer pinned or that an incremental repair must not move. |

## 2. Hackathon brief, rules and traceability

The product is built for **Winter Hacks 2026** (WeMakeDevs x AWS Builder Center), idea **Shaadi Seating Solver**.

### 2.1 The brief, as given

- **Idea:** Seat 400 guests at a winter wedding. Give grandparents a spot away from the draught, leave space for wheelchairs, and keep those two uncles at separate tables.
- **The hard part:** Finding a workable seating plan when everyone wants the same warm tables, then adjusting it when a family RSVPs at the last minute.
- **Suggested AWS stack:** Amplify, Step Functions, Lambda.
- **Theme:** Winter and the festive season. Start with one person and one moment in their winter. Pick one thing you can get working by Sunday.

### 2.2 Event rules

- **Dates:** Dec 17 to 20, 2026, online, all times IST. The clock starts Dec 17 at 8 AM. The submission form closes Dec 20 at midnight.
- **Student verification is mandatory** and must be complete before Dec 17, 8 AM IST, on AWS Builder Center (profile, student form, proof if asked). Without it a person cannot take part. If it fails: SheerID support, then contact@wemakedevs.org.
- **Team:** 1 to 4 people, free to enter.
- **Submission:** repository, writeup, and a demo video under 3 minutes. There is no live demo; the video is what judges see, and it must show where AWS fits.
- **AWS usage:** using an AWS open-source project or AWS services is mandatory to win a prize. Local and deployed projects are judged with the same care.
- **Credits:** a new AWS account gets up to $200 in free credits; more can be requested.
- **Rewards:** eight best projects share prizes worth 10 lakh rupees in AWS credits (1st $3,000; 2nd to 8th $1,000 each); everyone who submits gets a certificate; top 10 students get Amazon fast-track interviews (pre-final year 2028 and final year 2027 projects are put forward; terms apply, so read the official terms).

### 2.3 Judging criteria and how this product answers them

| Criterion | What judges look for | Our answer |
| --- | --- | --- |
| Idea and impact | Who it is for and why they use it this season | An organizer protecting grandparents from draughts; late-RSVP stress removed |
| Built on AWS | Open-source tools or AWS services; mandatory for prizes | Amplify Hosting, API Gateway, Step Functions (Standard), Lambda, DynamoDB, built with SAM |
| Design and usability | Clear to pick up without training | Five labelled views, a legend, a table card, one Solve button |
| Execution | Does it work; one feature that runs beats five | Solve, 3D plan, seat view, late RSVP: one tested flow |
| Demo video | 3 minutes: what it does, who for, where AWS fits | Script in section 13 with an on-screen Step Functions graph |

### 2.4 Requirement traceability

| ID | Requirement | Satisfied by | Verified by |
| --- | --- | --- | --- |
| R-01 | 400 guests at a winter wedding | Hall of 40 tables x 10 seats; sample dataset of 400 guests (376 confirmed, 24 pending) | Test T-SOLVE-01 |
| R-02 | Grandparents away from the draught | Warmth and draught model; P0/P1 priority weights (section 7) | Test T-SOLVE-03 |
| R-03 | Space for wheelchairs | Accessible tables and seat indices; hard constraint H2 | Test T-SOLVE-02 |
| R-04 | Two uncles at separate tables | cannotSitWith pair; hard constraint H3 | Test T-SOLVE-04 |
| R-05 | Workable plan when everyone wants warm tables | Priority-tier allocation with regret insertion and annealing; scarcity report | Test T-SOLVE-05 |
| R-06 | Adjust when a family RSVPs late | Incremental repair with move penalty and locked guests | Test T-SOLVE-06 |
| R-07 | AWS Amplify | Amplify Hosting with CI/CD from GitHub | Live URL |
| R-08 | AWS Step Functions | Standard workflow: validate, score, solve, check, persist | Execution graph shown in demo |
| R-09 | AWS Lambda | Eight Lambda functions (section 8) | CloudWatch logs |
| R-10 | AWS usage is mandatory to win | R-07 to R-09 are all in the critical path | Architecture diagram in README |
| R-11 | Student verification before Dec 17, 8 AM IST | Pre-event checklist (section 13) | Builder Center profile shows verified |
| R-12 | Repo, writeup, video under 3 minutes | Submission checklist (section 13) | Form submitted before midnight IST Dec 20 |
| R-13 | Video shows where AWS fits | Demo segment 2:05 to 2:40 | Video review |
| R-14 | Working beats polished | Cut order protects the core flow | Section 13 |
| R-15 | Winter and festive theme | Winter overlay: heaters, draught, warm tables; wedding setting | Visual check |

### 2.5 Open items to confirm with organizers on Discord

- Whether coding or asset preparation before Dec 17 is allowed, and whether building on open-source repos (such as the MIT-licensed stadium-seat-view) is allowed if disclosed in the README.
- The exact eligibility terms for the Amazon fast-track interview.

## 3. Reference image analysis

The reference is a five-panel composite: three perspective panels on top (Mandap View, Guest View, Side Angle View) and two below (Top View with a seating plan, Table View). Every panel has a dark-brown rounded pill in its top-left corner (icon + white label); these pills become the view switcher in the app. The 3D scene must reproduce the layout, palette, object set and lighting mood of these panels. It cannot be pixel-identical to a photoreal render; the closest achievable look in WebGL is described in section 5.

### 3.1 Style tokens

| Token | Value (estimated from the image) |
| --- | --- |
| Maroon | #7B1426 (napkins, chair bows, carpet shadow) |
| Crimson | #A31C2E (carpet, flowers) |
| Ivory | #F5ECDD (table cloths, chair covers, walls) |
| Antique gold | #C9A24B (urns, chargers, lantern frames, moulding) |
| Blush pink | #E8A5A5 (roses, cushions) |
| Foliage green | #3F6B3A (palms, leaves) |
| UI pill | #3B2420 background, #FFFFFF text |
| UI card | #FBF4E8 background, 16 px radius, soft shadow |
| Light colour | Warm amber, about 2700 K, soft haze, glossy marble reflections |

### 3.2 Panel 1: Mandap View

- Camera is low (eye about 1.7 m) on the red carpet, centred, with the stage at the vanishing point.
- **Stage:** raised platform with 3 steps covered in red carpet. A flat floral canopy (dense red, white and pink roses with green leaves) spans the top with hanging garlands. Four cream-gold pillars carry flower urns at the base. White sheer drapes are tied back on both sides. Behind the sofa hangs a fairy-light curtain. A carved cream-and-gold loveseat with pink cushions sits at centre. A crystal chandelier hangs over the stage.
- **Carpet:** red with a gold patterned border, flanked by small gold lanterns and flower bowls.
- **Foreground:** round ivory tables and white chairs with maroon bows on both sides; tall palms and floral stands at the walls.

### 3.3 Panel 2: Guest View

- Seated eye height (about 1.2 m). The table fills the foreground: ivory cloth, a large gold urn with a red, white and green bouquet, gold charger plates, maroon folded napkins, wine and water glasses, cutlery, gold lanterns with tea-lights.
- Background: the mandap appears small and distant under its floral canopy, five or six chandeliers, wall sconces, cream paneled walls with gold moulding, and many more centrepieces.
- Purpose: answer 'what will I see from my seat'.

### 3.4 Panel 3: Side Angle View

- Elevated (about 4 to 5 m) at a side corner, looking diagonally across the hall. The mandap is at the back; the red carpet forms a diagonal line; marble reflects the lights.

### 3.5 Panel 4: Top View (Seating Plan)

- Stage at the top with a label pill **Mandap (Stage)**. A vertical red carpet runs from the stage to the entrance at the bottom.
- **40 round tables in two blocks of 4 rows x 5 columns**, 20 on each side of the carpet. Each table is a coloured circle labelled T01 to T40 with a ring of about 10 chairs.
- **Zones by colour (from the map, not the legend):**
  - Family, blue: T01-T05 and T11-T15 (left, front)
  - Friends, green: T06-T10 and T16-T20 (right, front)
  - Relatives, purple: T21-T25 and T31-T35 (left, back)
  - VIP / Guests, orange: T26-T30 and T36-T40 (right, back)
- **Legend card** (cream, left): four colour dots, a wheelchair icon labelled Wheelchair Access, then three stats: Total Guests 400, Total Tables 40, Seats per Table 10.
- Potted plants along the walls; a threshold at the entrance.

### 3.6 Panel 5: Table View

- Close-up of one table: gold urn bouquet, gold lanterns, charger plates, maroon napkins, bow chairs.
- **Table placard:** dark maroon-brown card with a gold border; 'Table' in small italic serif above a large '05'.
- **Info card** (cream, right): Table 05; Capacity: 10 Seats; Guests: Rajesh Sharma (Family), Sunita Sharma (Family), Arjun Sharma (Family), Meera Sharma (Family), + 6 more; a wheelchair icon with Accessible Table.

### 3.7 Inconsistencies in the image and the decision taken

| Issue in the image | Decision |
| --- | --- |
| The top row of the left block shows T04 twice | The fifth table is T05 (the info card also says Table 05 is Family and accessible) |
| Legend ranges (Family T01-T15, Friends T06-T20) disagree with the map colours | The map is the source of truth; the legend is generated from data |
| VIP tables sit at the back right, near the entrance, which is the coldest area | Keep this as the default demo layout; zones are soft preferences, so the organizer can move VIP to the front |
| No winter elements appear | Add a Winter overlay: heaters, draught sources, warmth heat-map (section 5.7) |
| Only T05 is marked accessible | Default accessible tables are the eight tables next to the carpet (section 5.2) |

## 4. Users, user stories and functional requirements

### 4.1 Personas (the one person and one moment the theme asks for)

- **Priya, organizer (28).** Planning her sister's December wedding for 400 guests. Her moment: the night before the event, when three families RSVP late and Dadi (78) is still not placed away from the door.
- **Dadi Kamla (78).** Feels the cold, walks slowly, wants to see the mandap without turning around.
- **Arjun, guest (24).** Opens a link on his phone to find his table and see what he will see.

### 4.2 User stories with acceptance criteria

| ID | Story | Acceptance (Given / When / Then) |
| --- | --- | --- |
| US-01 | As Priya, I load my guest list. | Given a CSV with the columns in section 10.4, when I import it, then every row appears in the guest list and invalid rows are listed with a reason. |
| US-02 | As Priya, I mark rules. | Given two guests, when I mark them cannot-sit-with, then no plan ever places them at the same table. |
| US-03 | As Priya, I solve the seating. | Given the demo event (376 confirmed guests), when I press Solve, then within 10 s I see a plan or an infeasibility report with reasons. |
| US-04 | As Priya, I see the plan in 3D. | Given a plan, when it loads, then the hall shows 40 coloured tables and Top View lists correct stats. |
| US-05 | As Priya, I check Dadi's seat. | Given a plan, when I search Dadi and click her seat, then the camera flies to her seat and I can look up, down, left and right. |
| US-06 | As Priya, I handle a late RSVP. | Given a plan and a new party of 6, when I add it, then a repair runs and shows the moved guests highlighted; no priority-0 guest moves unless unavoidable. |
| US-07 | As Priya, I see why the plan is cold or warm. | Given the Winter overlay, then draught areas and heater coverage show on the floor and each table shows its warmth. |
| US-08 | As Arjun, I open my seat link. | Given a share link, then I see my table, my seat and the view from it, with no organizer controls. |
| US-09 | As Priya, I override the solver. | Given a plan, when I move a guest to another seat, then violations update immediately and the move is marked as manual. |

### 4.3 Functional requirements

Priority: **P0** must ship, **P1** should ship, **P2** if time allows.

| ID | Priority | Requirement |
| --- | --- | --- |
| FR-01 | P0 | Load a hall from `hall.config.yaml` (dimensions, stage, tables, zones, heaters, doors) and build the 3D scene from it. |
| FR-02 | P0 | Guest management: CSV import, list with search and filters (category, RSVP, needs), add, edit, delete. |
| FR-03 | P0 | Constraint entry: cannotSitWith, mustSitWith, pinned guest, wheelchair, warmth need, age. |
| FR-04 | P0 | Solve: start the Step Functions workflow, show progress, return a plan with score, violations and explanations. |
| FR-05 | P0 | Infeasibility report: a list of broken necessary conditions in plain words, never a fake plan. |
| FR-06 | P0 | 3D hall with five views (Mandap, Guest, Side Angle, Top, Table) and animated transitions between them. |
| FR-07 | P0 | Seat View: click a seat or guest and fly in; look up, down, left, right; change seat, table; recentre; leave. Spec in section 6. |
| FR-08 | P0 | Top View: coloured table discs and labels, legend card, live stats, wheelchair icons, click for table card. |
| FR-09 | P0 | Table View: orbit around a table with a placard and an info card listing guests, capacity and accessibility. |
| FR-10 | P0 | Late RSVP: add, remove or resize a party; incremental repair; highlight moved guests; show a move count. |
| FR-11 | P1 | Winter overlay: heaters, draught arrows, warmth heat-map, per-table warmth value. |
| FR-12 | P1 | Conflict markers: red ring on tables with violations and a warnings list that links to the table. |
| FR-13 | P1 | Share link and QR per guest, opening Seat View read-only. |
| FR-14 | P1 | Manual override with live validation (US-09). |
| FR-15 | P1 | Per-seat view quality badge and view cone in Top View. |
| FR-16 | P2 | Scenario compare (two plans side by side with score deltas). |
| FR-17 | P2 | Export plan as CSV and a printable table-card PDF. |
| FR-18 | P2 | Panorama: automatic 360 degree sweep from a seat. |
| FR-19 | P2 | Gyroscope look-around on phones. |

### 4.4 Primary flow

1. Priya opens the app and the demo event loads (hall plus 400 sample guests).
2. She presses **Solve**. A progress bar follows the Step Functions states.
3. Top View shows the coloured plan, stats and warnings.
4. She clicks table T05, sees the info card, then opens Table View.
5. She clicks Dadi's seat; the camera flies in. She looks around, then checks the Winter overlay.
6. She adds a late party of 6. The repair runs, 6 new guests are seated and 3 existing guests move; the moved guests glow.
7. She copies a guest share link and opens it on a phone.

## 5. 3D scene specification

Stack: Three.js (vanilla, wrapped by a `HallEngine` class), TypeScript, Vite. All dimensions are metres and are defaults loaded from `hall.config.yaml`; every value below is an estimate from the reference image and can be tuned.

### 5.1 Coordinate system and hall dimensions

- Origin: centre of the hall floor. **X** runs left to right as seen from the entrance, **Y** is up, **Z** runs from the stage (negative) to the entrance (positive). Angles: yaw 0 looks toward the stage (-Z); positive yaw turns right (+X).
- Hall: **42 m wide (x -21 to +21), 30 m deep (z -15 to +15), 8.5 m high.**
- Stage platform: 14 m wide, 5.5 m deep, 0.9 m high; front edge at z = -9.5; back wall at z = -15. Three steps (tread 0.35 m, rise 0.3 m) centred on x = 0.
- Main entrance: 4 m wide, centred at x = 0, z = +15. Two side doors at x = -21 and x = +21, z = +10.
- Red carpet: 2.4 m wide, centred x = 0, from the stage steps (z = -9.5) to the entrance (z = +15). Clear aisle on both sides: 4.5 m wide.

### 5.2 Table layout and accessibility

Table centres: columns at x = -18.2, -14.6, -11.0, -7.4, -3.8 (left block) and +3.8, +7.4, +11.0, +14.6, +18.2 (right block); rows at z = -4.0, 0.2, 4.4, 8.6. Pitch is 3.6 m by 4.2 m. Table diameter 1.8 m; ring of chairs radius 1.15 m. Distance from stage front to row 1 is 5.5 m.

| Row | z | Left block, left to right (zone) | Right block, left to right (zone) |
| --- | --- | --- | --- |
| 1 | -4.0 | T01 T02 T03 T04 T05 (Family) | T06 T07 T08 T09 T10 (Friends) |
| 2 | 0.2 | T11 T12 T13 T14 T15 (Family) | T16 T17 T18 T19 T20 (Friends) |
| 3 | 4.4 | T21 T22 T23 T24 T25 (Relatives) | T26 T27 T28 T29 T30 (VIP / Guests) |
| 4 | 8.6 | T31 T32 T33 T34 T35 (Relatives) | T36 T37 T38 T39 T40 (VIP / Guests) |

Formula: for row r (0 to 3) and column c (0 to 4), left block id = 10r + c + 1; right block id = 10r + 5 + c + 1; x = -18.2 + 3.6c (left) or 3.8 + 3.6c (right); z = -4.0 + 4.2r.

**Accessible tables (default, 8):** T05, T06, T15, T16, T25, T26, T35, T36, the eight tables beside the carpet. Each allows at most 2 wheelchair users. Wheelchair seat indices: 2 and 3 on left-block tables (carpet side), 7 and 8 on right-block tables. A chair is not rendered at an occupied wheelchair index; a wheelchair-user marker is shown instead.

### 5.3 Seat geometry

Each table has 10 seats, index i = 0 to 9, angle phi\_i = 36 degrees x i.

```ts
const R_CHAIR = 1.15, R_EYE = 0.98, EYE_Y = 1.2;
const seatPos = (t, i) => ({ x: t.x + R_CHAIR * Math.sin(rad(36 * i)), y: 0, z: t.z + R_CHAIR * Math.cos(rad(36 * i)) });
const seatFacingYaw = (i) => -rad(36 * i);              // yaw (0 = toward -Z) of a guest looking at the table centre
const eyePos = (t, i) => ({ x: t.x + R_EYE * Math.sin(rad(36 * i)), y: EYE_Y, z: t.z + R_EYE * Math.cos(rad(36 * i)) });
```

- **Seat 0** is on the entrance side of the table and faces the stage: the best view. **Seat 5** is on the stage side and faces the entrance: the worst view (the guest's back is to the mandap).
- The chair mesh at a seat is oriented to face the table centre (yaw as above).
- Seat id format: `T05-S03`. Guest share links use the guest id: `#G0123`.

### 5.4 Object catalogue

| Object | Count | Size and position | Material and look | Method |
| --- | --- | --- | --- | --- |
| Floor | 1 | 42 x 30 | Cream marble, roughness 0.18, env reflection | One plane, PBR |
| Walls | 4 | height 8.5 | Ivory paneled with gold moulding frames | Normal-mapped planes; moulding as instanced boxes |
| Ceiling | 1 | y = 8.5 | Coffered, warm cove light strip | Planes + emissive strips |
| Stage | 1 | 14 x 5.5 x 0.9 | Ivory-gold, red carpet on steps | Box + steps |
| Mandap pillars | 4 | at (+-3.2, -10.6) and (+-3.2, -13.4), 4.6 m tall | Cream-gold columns, flower urn at base | Cylinders |
| Floral canopy | 1 | 6.8 x 3.6 at y = 5.5 | Dense red, white, pink roses, green leaves | Instanced flower clusters (about 1500) |
| Hanging garlands | 24 | 0.6 to 1.4 m | Same flowers on strings | Instanced |
| Sheer drapes | 4 | 1.2 x 4.5 each, tied at pillars | Translucent white, sway shader | Planes |
| Fairy-light curtain | 1 | 12 x 4.5 at z = -14.7 | 60 strands x 20 lights, twinkle | Instanced emissive points |
| Loveseat | 1 | 1.8 x 0.8 x 1.0 at (0, 0.9, -12.5) | Cream and gold, pink cushions | glTF or boxes |
| Flower stands | 4 | at (+-6.5, -10.2) and (+-8.5, -10.2), 1.6 m | Pink and white roses | Instanced |
| Palms | 14 | wall line x = +-20.6, every 6 m; corners | Foliage green, 2.2 m | glTF or instanced planes |
| Carpet | 1 | 2.4 x 24.5 | Crimson with a gold border and pattern | Canvas texture |
| Carpet lanterns | 24 | x = +-1.5, every 2 m | Gold frame, warm glow | Instanced + emissive |
| Tables | 40 | dia 1.8, h 0.76 | Ivory cloth to 0.08 m above floor | Instanced cylinders |
| Chairs | 400 (392 shown) | per seat | White cover, maroon bow sash | Two InstancedMeshes (body, bow) |
| Centrepieces | 40 | urn 0.35 m + bouquet radius 0.28 m | Gold urn; red, white, green flowers | Instanced clusters (about 60 flowers each) |
| Table lanterns | 80 | 2 per table | Gold frame, tea-light glow | Instanced |
| Place settings | 400 | charger 0.32 m, plate 0.26 m, napkin, 2 glasses | Gold charger, white plate, maroon napkin | Instanced, 3 meshes |
| Table placards | 40 | 0.16 x 0.2 m | Dark maroon, gold border, text 'Table NN' | Texture atlas |
| Chandeliers | 8 | at (0,7,-12), (0,7,-3), (0,7,5), (0,7,12), (+-11,7,-2), (+-11,7,6) | Crystal, emissive | Lathe body + instanced crystals |
| Wall sconces | about 22 | every 3 m on side walls, 4 on the stage wall | Warm emissive + glow sprite | Instanced; no real light |
| Heaters (winter) | 12 | positions in section 5.7 | Floor-standing, glowing top | Instanced |

### 5.5 Lighting and look

- `HemisphereLight(0xFFF1DC, 0x6B4A3A, 0.55)` for fill; 3 `SpotLight`s on the stage (no shadows); at most 6 real point lights in total; everything else glows through emissive materials and bloom.
- Tone mapping `ACESFilmicToneMapping`, exposure 1.15; output colour space sRGB.
- Environment: a warm indoor HDRI converted with PMREM at 1K; floor `envMapIntensity` 0.6.
- Bloom (`UnrealBloomPass`): strength 0.55, radius 0.6, threshold 0.82 (High and Medium only).
- Haze: `FogExp2(0xF3D9B8, 0.012)`. Subtle vignette in the final pass.
- Floor reflection: a half-resolution `Reflector` mixed at 25% on High; otherwise environment reflection only.
- Shadows: none in real time. Use soft blob contact shadows under tables and chairs (one instanced plane mesh).

### 5.6 Quality presets and performance budget

| Setting | High | Medium | Low (phones default) |
| --- | --- | --- | --- |
| Pixel ratio cap | 2.0 | 1.5 | 1.0 |
| Bloom | on | on | off |
| Floor reflector | on | off | off |
| Flower density | 100% | 60% | 30% |
| Fairy lights | 1200 | 600 | 200 |
| Place settings | all | all | only within 12 m of camera |
| Antialiasing | SMAA | FXAA | none |
| Texture size | 2K | 1K | 512 |

Budgets: 250 draw calls or fewer on High, 150 or fewer on Low; 1.5 M triangles or fewer on High, 500 k or fewer on Low; asset payload 15 MB or less gzipped; first interactive view in 5 s or less on a fast connection. Use adaptive resolution: if the frame rate stays under 55 fps for 2 s, lower the pixel ratio by 0.1 down to 0.7, and raise it again when stable. Show an FPS readout in dev mode.

### 5.7 Winter overlay

- **Heaters (default 12):** stage-front pair (+-7.0, -8.4) power 1.0 radius 7; aisle pairs (+-2.6, -1.9) power 1.0 radius 6.5 and (+-2.6, 6.5) power 0.8 radius 6; mid pairs (+-9.2, -1.9) power 1.0 radius 6.5 and (+-9.2, 6.5) power 0.8 radius 6; side-wall pair (+-20.5, 2.0) power 0.8 radius 6.
- **Draught sources:** main entrance (0, 15) strength 1.0 radius 12; side doors (-21, 10) and (21, 10) strength 0.7 radius 8.
- **Warmth of a table:** `warmth = clamp(0.25 + sum_h power_h * f(d, r_h) - sum_d strength_d * f(d, r_d), 0, 1)` where `f(d, r) = max(0, 1 - d / r)^2` and d is the distance from the table centre. A table is **warm** at 0.6 or more and **cold** below 0.35. Tune heater power so that 10 to 14 tables are warm: warm supply is deliberately scarce (about 120 seats), because that is the hard part of the brief.
- **Rendering:** a floor decal at y = 0.02 sampling a 64 x 40 data texture of warmth (cold blue #3B6FB6 to warm orange #E8782A, 35% opacity); animated chevrons flowing from doors for draught; orange glow on heaters; a floating label per table such as `0.72 Warm` in Top View. Toggle with key **W** or the Winter button.

### 5.8 Assets, quality tiers and licences

- **Tier A (must):** everything procedural (boxes, cylinders, lathe, instanced flowers) with the lighting above.
- **Tier B (target):** glTF for chair, chandelier, loveseat, palm, heater; compress with `gltf-transform` (Draco or meshopt).
- **Tier C (stretch):** a Blender-baked hall shell with a light map for a more photoreal result.
- Free sources: Poly Haven and ambientCG (CC0 HDRI, marble, fabric); Quaternius, Kenney, Poly Pizza (CC0 or CC-BY). Record every asset, source and licence in `ASSETS.md`.
- Reuse from the MIT-licensed `stadium-seat-view` repo: camera controller, picking, store, quality presets, mobile layout. Keep its licence notice. Do not copy its venue files (OpenStreetMap data, ODbL).

## 6. Camera system and seat view

This section defines exactly how the camera moves, what happens when a guest or seat is clicked, and how a seated guest looks up, down, left and right. Implement it as a `CameraRig` class (`src/camera/`) with a pure-function core so it can be unit tested without WebGL.

### 6.1 The five views

| View | Camera | Start pose | Controls and limits |
| --- | --- | --- | --- |
| Mandap | Perspective, FOV 55 | position (0, 1.7, -0.5), target (0, 2.6, -13) | Dolly along the carpet between z = +12 and z = -6 (wheel, W/S); yaw within 60 degrees of straight ahead; pitch from -25 to +35 degrees |
| Side Angle | Perspective, FOV 50 | position (-20, 4.5, 10), target (4, 1.2, -2) | Orbit around the hall centre; azimuth free; polar angle 20 to 85 degrees; distance 10 to 45 m; pan limited to hall bounds; damping 0.08 |
| Top | Orthographic | position (0, 40, 0) looking down, up vector (0, 0, -1) so the stage is at the top | Pan inside hall bounds; zoom 0.6 to 3.0; no rotation. Chair dots appear at zoom 1.8 or more |
| Table (table id) | Perspective, FOV 50 | target (tx, 0.9, tz); distance 2.6; polar 65 degrees; azimuth 0, so the camera is on the entrance side looking toward the stage | Orbit around the table; distance 1.8 to 4.5; polar 35 to 80 degrees; azimuth free |
| Guest / Seat (seat id) | Perspective, vertical FOV 62 | eye position of the seat (section 5.3), looking at the mandap | Look controls in 6.5; FOV 40 to 95 |

### 6.2 State machine

```text
States:  SIDE | MANDAP | TOP | TABLE(tableId) | SEAT(seatId) | FLIGHT(from, to)
Events:  SELECT_VIEW(view), OPEN_TABLE(tableId), OPEN_SEAT(seatId),
         NEXT_SEAT, PREV_SEAT, NEXT_TABLE, PREV_TABLE, BACK, LOAD_SHARE_LINK(guestId)
Rules:
  1. Every change of state except look-around inside SEAT runs a FLIGHT, then enters the target state.
  2. Entering SEAT or TABLE pushes the previous non-seat pose on returnStack.
  3. BACK / Esc in SEAT flies to the pose on top of returnStack (or TABLE of the same table if opened from it).
  4. A new event during FLIGHT starts a new flight from the current interpolated pose.
  5. Pointer input during a FLIGHT to SEAT snaps to the end of the flight; during other flights it is ignored.
  6. LOAD_SHARE_LINK enters SEAT directly with a 400 ms fade, no flight.
```

### 6.3 Conventions

```ts
// yaw 0 looks toward the stage (-Z); positive yaw turns right (+X); pitch positive looks up.
const forward = (yaw, pitch) => ({
  x: Math.sin(yaw) * Math.cos(pitch),
  y: Math.sin(pitch),
  z: -Math.cos(yaw) * Math.cos(pitch),
});
// three.js: camera.rotation.set(pitch, -yaw, 0, 'YXZ');
const yawTo = (from, to) => Math.atan2(to.x - from.x, -(to.z - from.z));
const pitchTo = (from, to) => Math.atan2(to.y - from.y, Math.hypot(to.x - from.x, to.z - from.z));
const wrapPi = (a) => Math.atan2(Math.sin(a), Math.cos(a)); // result in (-pi, pi]
```

### 6.4 What happens when a seat or guest is clicked

Trigger: a click on a chair (then a second click or Enter, or the **View from this seat** button), a guest in the guest list or search, a seat in the table card, or a share link.

1. **Select (0 ms).** The seat is highlighted. A seat card shows: table, seat number, guest name and category, view quality and score, and the button **View from this seat**. In the guest list a single click flies immediately.
2. **Flight (about 1.2 to 2.4 s).** The camera follows a smooth curve from the current pose to the eye position of the seat (details in 6.7). In the first 40% the camera looks at the table; in the last 60% it swings to the mandap. Field of view eases to 62.
3. **Hand-off.** Yaw and pitch are set to the **default gaze**:
   - `yaw0 = yawTo(eye, M)` where M = (0, 2.0, -12.5), the loveseat on the stage;
   - `pitch0 = -7 degrees` (slightly down so the tabletop with the centrepiece is in the lower third of the frame, as in the Guest View panel of the reference image).
4. **HUD appears** (6.6) and the look controls are active (6.5). The guest's own chair back is hidden (render layer) so it never blocks the view; other guests are not rendered as avatars in the MVP.
5. **Leave.** Esc or Back flies to the previous view.

If the clicked guest has no seat yet, show a toast 'Not seated yet' and highlight the guest in the list; do not move the camera.

### 6.5 Looking up, down, left and right

From every seat the guest can turn through the full horizontal circle and look from almost straight down to almost straight up.

| Input | Action |
| --- | --- |
| Mouse drag or one-finger drag | Look around, Street View style (drag right turns the view left). `yaw -= dx * s`, `pitch += dy * s`, s = 0.22 deg/px mouse, 0.28 deg/px touch. Option `invertLook`. |
| Arrow Left / Right (or A / D) | Turn left / right at 70 deg/s (Shift: 140 deg/s) |
| Arrow Up / Down (or W / S) | Look up / down at 70 deg/s |
| Mouse wheel, pinch, + / - | FOV 40 to 95 (3 degrees per wheel notch) |
| `R` | Recentre on the mandap (default gaze) |
| `T` | Toggle gaze between mandap and own table |
| `,` and `.` (or Q / E, on-screen arrows) | Previous / next seat at the same table |
| `[` and `]` | Same seat index at the previous / next table |
| `V` | Show or hide the view cone on the minimap |
| Esc | Leave the seat |

Limits and smoothing:

- Pitch is clamped to -70 to +80 degrees. Yaw is unlimited and wrapped with `wrapPi`.
- Smoothing: `angle += (target - angle) * (1 - exp(-dt / 0.08))`. After a drag ends, the velocity decays with a half-life of 0.15 s.
- On-screen **D-pad** (touch and mouse): four arrows (hold to turn) and a centre dot (recentre).
- **Angle explorer** buttons, each animating yaw and pitch in 0.6 s (`easeInOutCubic`):

| Button | Target |
| --- | --- |
| Mandap | yaw0, pitch -7 degrees |
| Left | current yaw - 60 degrees, pitch unchanged |
| Right | current yaw + 60 degrees, pitch unchanged |
| Up | pitch +55 degrees: coffered ceiling and chandeliers |
| Down | pitch -55 degrees: place setting and tablecloth |
| Table | yaw toward the table centre, pitch -25 degrees: centrepiece |
| Behind | current yaw + 180 degrees |
| Panorama (P2) | 360 degree sweep in 12 s, then return to the mandap |

Mobile: with reduced-motion preference on, all animations become cuts of 150 ms. Gyroscope look (FR-19) is optional and uses `DeviceOrientationEvent` after an explicit permission tap.

### 6.6 Per-seat angle information and HUD

**Turn angle.** For a seat, `facingYaw = -rad(36 * i)` and `alpha = wrapPi(yawTo(eye, M) - facingYaw)`. A positive alpha means the guest must turn right to face the mandap.

| Band | Turn angle | Meaning |
| --- | --- | --- |
| Front | 45 degrees or less | Mandap is in front |
| Side | 46 to 100 degrees | Turn the head or chair to the side |
| Over-shoulder | 101 to 140 degrees | Uncomfortable |
| Back-turned | more than 140 degrees | Back is to the mandap |

**View score (0 to 100), used by the solver and the HUD:**

```ts
angleScore = 1 - Math.abs(alpha) / Math.PI;                 // 1 when facing the mandap
distScore  = clamp(1 - (D - 6) / 30, 0, 1);                  // D = 3D distance eye to M, metres
clearScore = unblockedRays / 3;                              // rays eye -> M, M+(1.5,0,0), M-(1.5,0,0) vs occluders
viewScore  = 100 * (0.6 * angleScore + 0.2 * distScore + 0.2 * clearScore);
```

Occluders are the mandap pillars, flower stands, palms and any tall centrepiece; model them as vertical cylinders. The same function lives in `packages/shared` and is used by the frontend and by the `ComputeSeatScores` Lambda, so the 3D view and the solver always agree.

**HUD (Seat View):**

- Top centre chip: `T05 - Seat 1 - Rajesh Sharma (Family)`.
- Right chip: view quality badge (Front / Side / Over-shoulder / Back-turned) and the score, e.g. `Front - 90`.
- Line under the chip: `Mandap 10.2 m - 22 deg right - 5 deg up` computed from the current eye and M.
- Bottom left: a 180 x 130 px **minimap** (top-down hall, table dots coloured by zone, this seat as a bright dot, the mandap marker, and a translucent **view cone** whose angle equals the current horizontal FOV and whose direction equals the current yaw).
- Bottom centre: D-pad and the angle explorer buttons.
- Bottom right: previous / next seat arrows, **Back** button.
- In Top View, selecting a seat draws the same view cone from the seat toward the mandap.

### 6.7 Flights

```ts
flyTo(target: Pose, opts?: { kind: 'seat' | 'view' }) {
  const dist = start.position.distanceTo(target.position);
  const duration = clamp(0.9 + 0.05 * dist, 1.2, 2.4);           // seconds
  const ease = easeInOutCubic;
  // Position path: Catmull-Rom (centripetal) through P0 = current, P1 = swoop point, P2 = target
  // P1 for a seat: 2.2 m outside the chair ring on the seat side, 2.8 m high:
  //   P1 = (t.x + 2.2*sin(phi), 2.8, t.z + 2.2*cos(phi)); skip P1 if P0 is already within 3 m of it.
  // Look-at path: current look point -> table centre (t.x, 0.95, t.z) at u = 0.45 -> M at u = 1.
  // FOV: lerp to target.fov. Up vector: (0, 1, 0), or (0, 0, -1) when the target is the orthographic Top view.
  // Clearance: keep y >= 0.6 and inside hall bounds with 0.5 m margin;
  //            if the path passes within 1.0 m of a table centre below y = 1.0, raise P1 by 1 m (max 3 times).
}
```

- Seat to next seat at the same table: move on the eye circle (radius 0.98 m) along the shorter arc in 0.6 s; yaw follows to the default gaze unless the guest has turned (then keep the relative offset).
- Seat to next table (`[` / `]`): standard flight, 1.2 s.
- Top to Table, Table to Seat and other view changes use the same function with the poses from section 6.1.
- Reduced motion: replace the flight with a 150 ms cross-fade cut.

### 6.8 Click behaviour by view

| View | Click or tap | Double-click or Enter | Hover |
| --- | --- | --- | --- |
| Mandap, Side | Chair: select seat. Table cloth: select table | Seat: fly to Seat view. Table: open Table view | Tooltip: table, guest, category |
| Top | Disc: select table, card appears. Chair dot (zoom 1.8 or more): select seat | Disc: open Table. Dot: fly to Seat | Table highlight and guest count |
| Table | Chair: select seat | Fly to Seat | Guest name |
| Seat | Chair of another seat is not clickable; use arrows | n/a | n/a |

Picking uses invisible proxy meshes: 40 table cylinders always, and 400 small chair cylinders as one `InstancedMesh` (instance id to seat id map). No per-triangle raycast on the visible meshes.

### 6.9 Edge cases

- Wheelchair seat: eye height 1.15 m; no chair mesh is rendered at that index, so nothing needs hiding; the view cone and score are computed the same way.
- Portrait phone: keep the horizontal FOV at least 60 degrees by raising the vertical FOV up to 85.
- WebGL context lost or unsupported: show the Top View as a 2D SVG with the same table card and seat list (P1 fallback).
- The seat is selected from a share link while the plan is still loading: show a skeleton and enter the seat when the plan arrives.

### 6.10 Test vectors (unit tests with these exact numbers)

| Case | Eye position (x, y, z) | Expected |
| --- | --- | --- |
| T05-S00 | (-3.8, 1.2, -3.02) | yaw0 = +21.84 degrees (right); pitch to M = +4.5 degrees; D = 10.25 m; turn angle +21.8; Front; viewScore 89.9 plus or minus 0.5 |
| T05-S05 | (-3.8, 1.2, -4.98) | yaw to M = +26.8 degrees; facingYaw = -180; turn angle -153.2; Back-turned; viewScore 47.3 plus or minus 0.5 |
| T06-S00 | (3.8, 1.2, -3.02) | yaw0 = -21.84 degrees (left) |
| T40-S00 | (18.2, 1.2, 9.58) | yaw0 = -39.5 degrees; horizontal distance 28.6 m; distScore 0.25 |

Acceptance for the camera: (a) clicking T05-S00 in Top View ends in Seat View with the default gaze from the table above within 2.5 s; (b) pressing Left four times and Up once never lets pitch leave -70 to +80; (c) Esc returns to the previous view pose within 0.1 m; (d) the unit tests above pass; (e) 30 fps or more on the Low preset on a mid-range phone.

## 7. Seating solver specification

The solver is a pure TypeScript module in `packages/solver`, with no AWS imports, so it can be unit tested locally and called by Lambda. It is a constraint-based construction heuristic followed by simulated annealing and an exact seat-level assignment. It is deterministic for a given seed.

### 7.1 Problem statement

Given confirmed guests G, tables T (40 tables, capacity 10, each with warmth, draught, accessibility and zone) and constraints, produce an assignment `guest -> (table, seat)` that satisfies every hard constraint and maximizes the soft objective. If no such assignment exists, return `INFEASIBLE` with reasons. Never return a plan with a hard violation as a success.

### 7.2 Preprocessing

1. **Parties.** Group guests by `groupId`. A guest with no group is a singleton party. A party larger than 10 is split into chunks of 10 or fewer, keeping couples and parent-child pairs together; sibling chunks get a cohesion penalty by distance.
2. **Priority tiers.** `P0`: age 75 or more, or `medical` flag. `P1`: age 65 to 74, infant under 3, or pregnant. `P2`: host family or VIP. `P3`: asked for warmth. `P4`: no preference. A party takes the lowest-numbered (most vulnerable) tier among its members.
3. **Warmth need** `need(g)`: P0 1.0, P1 0.8, P2 0.4, P3 0.3, P4 0.
4. **Table features:** `warmth`, `draught` (section 5.7), `accessible`, `zone`, `viewBase` (mean of the best 5 seat view scores at that table).
5. **Seat features:** `viewScore(t, i)` from section 6.6, precomputed by the `ComputeSeatScores` Lambda.
6. **Scarcity report:** warm seats (tables with warmth 0.6 or more, times 10) versus warm demand (guests with need above 0). Reported in the plan even when feasible. With the demo dataset the demand (about 180) is deliberately larger than the supply (about 120).

### 7.3 Hard constraints

| ID | Rule |
| --- | --- |
| H1 | Table load is at most 10 guests. |
| H2 | A wheelchair user sits only at an accessible table, at a wheelchair seat index (section 5.2); at most 2 per table. |
| H3 | Each `cannotSitWith` pair is at different tables. This covers the two uncles. |
| H4 | Each `mustSitWith` pair (for example a caregiver and the guest) is at the same table. |
| H5 | Every confirmed guest has exactly one seat; no seat holds two guests. |
| H6 | A pinned guest keeps the table and seat the organizer fixed. |
| H7 | Closed tables receive no guests. |

### 7.4 Soft objective (maximize U)

All weights are defaults in `config/weights.yaml`. Tier weights fall steeply so that one vulnerable guest's warmth outweighs several low-priority preferences.

| Term | Formula | Defaults |
| --- | --- | --- |
| Warmth | + sum over guests of `Ww[tier] * need * warmth(table)` | Ww: P0 100, P1 60, P2 25, P3 15 |
| Draught | - sum of `Wd[tier] * draught(table)` for guests with need 0.8 or more | Wd: P0 80, P1 50 |
| View | + sum of `Wv * viewScore / 100` (table-level `viewBase` during search, seat-level after phase D) | Wv: P0 40, P1 25, VIP 30, others 5 |
| Cohesion | - for each party `Csplit * (tables used - 1) + Cfar * (max table distance in metres / 10)` | Csplit 200, Cfar 40 |
| Zone | + `Wz` when the table zone matches the guest category | Wz 20 |
| Apart | + `Wa` for each cannotSitWith pair seated 3 or more table pitches apart (10.8 m) | Wa 15 |
| Stability | - `lambda * movePenalty` per moved guest (repair only) | lambda 40; x3 for P0; x2 for P1 |

**Fairness under scarcity.** Warmth is allocated by tier first (weights), then within a tier by the tie-break `(age descending, party size descending, id)`, so the result is explainable. The plan states how many guests of each tier got a warm table.

### 7.5 Algorithm

```ts
export function solve(input: SolveInput, cfg: SolverConfig): SolveResult {
  const rng = mulberry32(input.seed);
  const pre = preprocess(input);                         // parties, tiers, table and seat features
  const infeasible = necessaryChecks(pre);               // 7.8
  if (infeasible.length) return { status: 'INFEASIBLE', reasons: infeasible };

  let best: Assignment | null = null;
  for (let attempt = 0; attempt < cfg.restarts; attempt++) {         // default 3
    let a = construct(pre, rng);                                      // phase B
    a = anneal(pre, a, rng, cfg);                                     // phase C
    if (hardViolations(pre, a).length === 0 && (!best || utility(pre, a) > utility(pre, best))) best = a;
  }
  if (!best) return { status: 'INFEASIBLE', reasons: diagnose(pre) };

  const seats = assignSeats(pre, best);                               // phase D
  return finalize(pre, best, seats);                                  // phase E: violations[], score breakdown, explanations
}
```

**Phase B: construction with regret insertion.** Repeat until all parties are placed: for every unplaced party compute its feasible tables and the utility gain of each; take the party with the largest *regret* (best gain minus second-best gain; infinite when only one table is feasible); place it at its best table. Pinned parties and wheelchair parties are placed first. Complexity O(P^2 \* T) with P about 150 parties and T = 40.

**Phase C: simulated annealing at party level.**

```ts
T0 = 60; T1 = 0.4; N = 150_000 iterations or cfg.timeLimitMs (default 6000), whichever comes first.
for k in 0..N:
  temp = T0 * (T1 / T0) ** (k / N)
  move = pick(rng, [relocate 55%, swapParties 40%, swapGuestsInSameSizeParties 5%])
  if (!feasible(move)) continue;                       // hard constraints are never violated
  delta = deltaUtility(move);                          // incremental: only the affected parties and tables
  if (delta >= 0 || rng() < Math.exp(delta / temp)) apply(move)
  track best
```

**Phase D: seat assignment inside each table (exact).** For each table build a 10 x 10 cost matrix `guest x seat` and solve it with the Hungarian algorithm. Cost terms: negative `Wv * viewScore(seat)`; hard infinity for wheelchair guests on non-wheelchair seats; a bonus for couples and parent-child pairs on adjacent indices (i and i plus or minus 1); a penalty for placing a P0 guest on a back-turned seat (turn angle over 140 degrees) while a better seat is free; a small bonus for P0 guests next to the aisle side.

**Phase E: validation and explanation.** Re-check H1 to H7 on the final plan; compute score breakdown by term; for each guest write `reasons[]` such as `P0, warm table T05 (0.72)`, `seat S00 view 90 front`, `with family F012`. Include the scarcity report and a list of the weakest decisions (guests with the lowest utility) so the organizer knows where to look.

### 7.6 Late RSVP: incremental repair

Input: a baseline plan, a delta `{ addParties, removeGuestIds, resize }`, `lockedGuestIds`, `maxMoves` (default 10).

1. Apply cancellations; free their seats.
2. Place each new party, ordered by tier then size. **Zero-move step:** choose the feasible table with the best utility gain. If every new party fits, stop.
3. **Ejection search** for parties that do not fit. For budgets k = 1, 2, 3, 5, 8 (up to maxMoves): for each table that would satisfy the new party's hard constraints once space is freed, find the cheapest set of non-locked parties to move to other tables with free seats (depth-limited best-first search, depth at most 2, so a moved party may displace one more). Cost = sum of stability penalties plus the utility loss. Take the cheapest plan within budget k.
4. If still unplaced: run phase C only on the **neighbourhood** (tables within 2 pitches of the candidate tables) with every other guest locked, using the stability term.
5. If still unplaced: full re-solve with a stability weight of 20 per moved guest, and mark the result `REPAIRED_WITH_FULL_RESOLVE`.
6. **Upgrade pass:** if cancellations freed warm seats, offer them (as suggestions, not automatic moves) to unmet P0 and P1 guests when the move penalty is lower than the utility gain.
7. Output `movedGuests[] { guestId, from, to, reason }`, `movedByTier`, and a stability score. P0 guests are locked by default; if one must move, `movedP0 > 0` is flagged in red.

### 7.7 Manual override

When the organizer moves a guest, run `validateAssignment` immediately (client-side with the shared module, then server-side on save). Show violations at once and mark the guest `manual`. Manual placements are treated as pinned in later solves unless the organizer clears them.

### 7.8 Necessary-condition checks and the infeasibility report

Return `INFEASIBLE` before searching when any of these hold, with the guest or table ids and a suggested fix:

- Confirmed guests exceed open seats (suggest opening more tables).
- Wheelchair users exceed accessible capacity (16 by default).
- A `mustSitWith` group of more than 10 guests that cannot be split.
- A pair that is both `mustSitWith` and `cannotSitWith`.
- Two pinned guests on one seat, or a pinned wheelchair user at a non-accessible table.

If the search itself finds no feasible plan after all restarts, return `diagnose()`: the smallest set of constraints that conflicts (relax hard constraints one at a time, report which relaxation makes it feasible).

### 7.9 Determinism and performance

- Seeded PRNG `mulberry32`; iteration over arrays sorted by id; no `Math.random`, no `Date.now` inside the solver.
- Target 3 to 8 s for 400 guests on Lambda with 1769 MB (about one vCPU). If the time limit hits, return the best feasible plan with `timeLimited: true`.
- Expected sizes: P about 150 parties, 400 guests, 40 tables, state under 100 KB; keep Step Functions payloads to ids only (256 KB limit).

### 7.10 Solver tests

| Test | Check | Requirement |
| --- | --- | --- |
| T-SOLVE-01 | Demo set (376 confirmed): status SUCCEEDED, every confirmed guest seated once, zero hard violations | R-01 |
| T-SOLVE-02 | All 8 wheelchair users at accessible tables on wheelchair seat indices | R-03 |
| T-SOLVE-03 | At least 95% of P0 guests at tables with warmth 0.6 or more | R-02 |
| T-SOLVE-04 | The two uncles at different tables, and 3 or more pitches apart when feasible | R-04 |
| T-SOLVE-05 | Demand 180 versus supply 120: all P0 and P1 warm; scarcity report present and its counts correct | R-05 |
| T-SOLVE-06 | Late party of 6: 8 or fewer guests moved, 0 P0 moved, under 5 s | R-06 |
| T-SOLVE-07 | Same seed gives an identical plan hash; different seed may differ | Determinism |
| T-SOLVE-08 | 410 guests: status INFEASIBLE with reason `seats` | Honest failure |
| T-SOLVE-09 | Property test, 100 random instances: SUCCEEDED always means zero hard violations | Safety |

## 8. AWS architecture

Services: **AWS Amplify Hosting** (frontend), **Amazon API Gateway** (HTTP API), **AWS Lambda** (API and solver steps), **AWS Step Functions** (Standard workflow), **Amazon DynamoDB** (data). Infrastructure is defined with **AWS SAM** (an AWS open-source tool) in `backend/template.yaml`. Cognito is optional (P1).

### 8.1 Diagram

```text
 Browser: React + Three.js ---HTTPS---> AWS Amplify Hosting (static app, CI/CD from GitHub)
    |
    | REST (JSON)
    v
 Amazon API Gateway (HTTP API, CORS, throttling, optional Cognito JWT authorizer)
    |
    +--> Lambda ApiFn        (events, guests, plans: read and CRUD)
    +--> Lambda StartSolveFn (writes request item, starts execution, returns 202 + planId)
    |                              |
    |                              v
    |            AWS Step Functions (Standard): SeatingWorkflow
    |              ValidateInput -> IsInputValid -> ComputeSeatScores -> SelectMode
    |                 SelectMode --full--------> FullSolve ----------+
    |                 SelectMode --incremental-> IncrementalRepair --+
    |                                                                v
    |                                                         CheckConstraints -> IsFeasible
    |                       IsFeasible --0 violations--------------> PersistPlan -> end
    |                       IsFeasible --violations, attempt < 3---> Reseed -> SelectMode
    |                       IsFeasible --otherwise-----------------> MarkInfeasible -> end
    v                                      (any Lambda error)----> MarkFailed -> end
 Amazon DynamoDB: single table 'vivaha' (events, guests, plans, assignments, share tokens)
```

The browser polls `GET /plans/{planId}` every 700 ms for `status` and `progress`. Each Lambda step writes its stage name and percentage to the plan item.

### 8.2 Why each service is in the critical path (for judges)

| Service | Role | If removed |
| --- | --- | --- |
| Amplify Hosting | Serves the 3D app, builds from GitHub on every push, gives the live URL | No public link |
| API Gateway + Lambda | Public REST API; 8 functions | No backend |
| Step Functions | Orchestrates validate, score, solve, check, retry, persist; the execution graph is shown in the demo | Retries and branching become hidden code |
| DynamoDB | Stores events, guests, plans, share tokens | No persistence |

### 8.3 Lambda functions

All use Node.js 20 on arm64, TypeScript bundled with esbuild, and import `packages/shared` and `packages/solver`.

| Function | Memory | Timeout | Purpose |
| --- | --- | --- | --- |
| ApiFn | 512 MB | 10 s | Router for event, guest and plan reads and CRUD, override, public seat lookup |
| StartSolveFn | 256 MB | 10 s | Validate body, write `PLAN#p#REQ`, start execution, return 202 |
| ValidateInputFn | 256 MB | 10 s | Schema and necessary-condition checks (section 7.8); sets `validation.ok` |
| ComputeSeatScoresFn | 512 MB | 30 s | Seat view scores and table warmth from hall config; cache by config hash |
| SolveFn | 1769 MB | 60 s | Full solve (phases A to E) |
| RepairFn | 1769 MB | 30 s | Incremental repair (section 7.6) |
| CheckConstraintsFn | 512 MB | 10 s | Independent re-validation of H1 to H7 on the produced assignment |
| PersistPlanFn | 512 MB | 15 s | Write `ASSIGN` item, set final status (`SUCCEEDED`, `INFEASIBLE`, `FAILED`) |

State payload carries ids only (Step Functions limit is 256 KB): `{ eventId, planId, mode, seed, attempt }`. Lambdas read and write the large items in DynamoDB.

### 8.4 State machine (Amazon States Language in YAML, used as `DefinitionUri`)

```yaml
Comment: VIVAHA seating workflow
StartAt: ValidateInput
States:
  ValidateInput:
    Type: Task
    Resource: ${ValidateInputArn}
    ResultPath: $.validation
    Retry:
      - ErrorEquals: [Lambda.ServiceException, Lambda.TooManyRequestsException]
        IntervalSeconds: 2
        MaxAttempts: 3
        BackoffRate: 2
    Catch:
      - ErrorEquals: [States.ALL]
        ResultPath: $.error
        Next: MarkFailed
    Next: IsInputValid
  IsInputValid:
    Type: Choice
    Choices:
      - Variable: $.validation.ok
        BooleanEquals: false
        Next: MarkInfeasible
    Default: ComputeSeatScores
  ComputeSeatScores:
    Type: Task
    Resource: ${ComputeSeatScoresArn}
    ResultPath: $.scores
    Catch: [{ ErrorEquals: [States.ALL], ResultPath: $.error, Next: MarkFailed }]
    Next: SelectMode
  SelectMode:
    Type: Choice
    Choices:
      - Variable: $.mode
        StringEquals: incremental
        Next: IncrementalRepair
    Default: FullSolve
  FullSolve:
    Type: Task
    Resource: ${SolveArn}
    ResultPath: $.solve
    Catch: [{ ErrorEquals: [States.ALL], ResultPath: $.error, Next: MarkFailed }]
    Next: CheckConstraints
  IncrementalRepair:
    Type: Task
    Resource: ${RepairArn}
    ResultPath: $.solve
    Catch: [{ ErrorEquals: [States.ALL], ResultPath: $.error, Next: MarkFailed }]
    Next: CheckConstraints
  CheckConstraints:
    Type: Task
    Resource: ${CheckConstraintsArn}
    ResultPath: $.check
    Catch: [{ ErrorEquals: [States.ALL], ResultPath: $.error, Next: MarkFailed }]
    Next: IsFeasible
  IsFeasible:
    Type: Choice
    Choices:
      - Variable: $.check.hardViolations
        NumericEquals: 0
        Next: PersistPlan
      - And:
          - Variable: $.check.hardViolations
            NumericGreaterThan: 0
          - Variable: $.attempt
            NumericLessThan: 3
        Next: Reseed
    Default: MarkInfeasible
  Reseed:
    Type: Pass
    Parameters:
      eventId.$: $.eventId
      planId.$: $.planId
      mode.$: $.mode
      seed.$: States.MathAdd($.seed, 7919)
      attempt.$: States.MathAdd($.attempt, 1)
    Next: SelectMode
  PersistPlan:
    Type: Task
    Resource: ${PersistPlanArn}
    Parameters: { eventId.$: $.eventId, planId.$: $.planId, outcome: SUCCEEDED }
    End: true
  MarkInfeasible:
    Type: Task
    Resource: ${PersistPlanArn}
    Parameters: { eventId.$: $.eventId, planId.$: $.planId, outcome: INFEASIBLE }
    End: true
  MarkFailed:
    Type: Task
    Resource: ${PersistPlanArn}
    Parameters: { eventId.$: $.eventId, planId.$: $.planId, outcome: FAILED, error.$: $.error }
    End: true
```

Note: after `Reseed` the `validation` and `scores` fields are dropped from the state, which is intended; later steps re-read what they need from DynamoDB.

### 8.5 DynamoDB single-table design (table `vivaha`, on-demand billing)

| PK | SK | Content |
| --- | --- | --- |
| `EVENT#<e>` | `META` | name, hall config hash, created time |
| `EVENT#<e>` | `GUEST#<g>` | guest attributes (section 10), share token |
| `EVENT#<e>` | `PLAN#<p>` | status, progress, mode, baselinePlanId, score, counts, execution ARN, created time |
| `EVENT#<e>` | `PLAN#<p>#REQ` | request: mode, delta, lockedGuestIds, weights override, seed |
| `EVENT#<e>` | `PLAN#<p>#ASSIGN` | assignments, violations, explanations, scarcity report (under 300 KB) |
| `EVENT#<e>` | `SCORES#<hash>` | cached seat view scores and table warmth |

GSI1: `GSI1PK = TOKEN#<token>` returns the guest's event and id for share links. Item size limit is 400 KB; keep `ASSIGN` compact (ids as short strings).

### 8.6 REST API

| Method and path | Purpose | Response |
| --- | --- | --- |
| `POST /events` | Create an event (optionally from the demo dataset) | 201 `{ eventId }` |
| `GET /events/{e}` | Event meta and hall config reference | 200 |
| `PUT /events/{e}/guests` | Bulk upsert guests (400 max per call) | 200 `{ upserted, rejected[] }` |
| `PATCH /events/{e}/guests/{g}` | Edit one guest or RSVP | 200 |
| `POST /events/{e}/plans` | Start a solve. Body `{ mode, delta?, lockedGuestIds?, seed? }` | 202 `{ planId, executionArn }` |
| `GET /events/{e}/plans/{p}` | Status, stage, progress, summary | 200 |
| `GET /events/{e}/plans/{p}/assignments` | Full assignments and explanations | 200 |
| `POST /events/{e}/plans/{p}/override` | Move one guest; returns validation result | 200 |
| `GET /public/seat/{token}` | Guest-safe lookup: the guest's own name, table, seat only | 200 |

Errors use `{ error: { code, message, details? } }` with HTTP 400 for validation, 404 not found, 409 conflict, 429 throttled.

### 8.7 Amplify Hosting

- Connect the GitHub repository; branch `main` builds on push; pull requests may get previews.
- Environment variables: `VITE_API_URL` (the SAM output `ApiUrl`), `VITE_USE_MOCK` (`false` in production).
- Build spec (verify against the current Amplify monorepo documentation; set `AMPLIFY_MONOREPO_APP_ROOT=apps/web`):

```yaml
version: 1
applications:
  - appRoot: apps/web
    frontend:
      phases:
        preBuild:
          commands:
            - cd ../.. && npm ci && cd apps/web
        build:
          commands:
            - npm run build
      artifacts:
        baseDirectory: dist
        files: ['**/*']
      cache:
        paths: ['../../node_modules/**/*']
```

- Rewrite rule for the single-page app: any path without a file extension to `/index.html` (200). Make sure `glb`, `gltf`, `hdr`, `ktx2`, `wasm`, `bin` and `webp` files are excluded from the rewrite so models and textures load.

### 8.8 SAM template skeleton (`backend/template.yaml`)

```yaml
AWSTemplateFormatVersion: '2010-09-09'
Transform: AWS::Serverless-2016-10-31
Parameters:
  FrontendOrigin: { Type: String, Default: 'http://localhost:5173' }
Globals:
  Function:
    Runtime: nodejs20.x
    Architectures: [arm64]
    Environment:
      Variables:
        TABLE_NAME: !Ref VivahaTable
        STATE_MACHINE_ARN: !Ref SeatingWorkflow
Resources:
  VivahaTable:
    Type: AWS::DynamoDB::Table
    Properties:
      BillingMode: PAY_PER_REQUEST
      AttributeDefinitions:
        - { AttributeName: PK, AttributeType: S }
        - { AttributeName: SK, AttributeType: S }
        - { AttributeName: GSI1PK, AttributeType: S }
      KeySchema:
        - { AttributeName: PK, KeyType: HASH }
        - { AttributeName: SK, KeyType: RANGE }
      GlobalSecondaryIndexes:
        - IndexName: GSI1
          KeySchema: [{ AttributeName: GSI1PK, KeyType: HASH }]
          Projection: { ProjectionType: ALL }
  HttpApi:
    Type: AWS::Serverless::HttpApi
    Properties:
      CorsConfiguration:
        AllowOrigins: [!Ref FrontendOrigin]
        AllowMethods: [GET, POST, PUT, PATCH, OPTIONS]
        AllowHeaders: [content-type, authorization]
      DefaultRouteSettings: { ThrottlingBurstLimit: 50, ThrottlingRateLimit: 25 }
  ApiFn:
    Type: AWS::Serverless::Function
    Properties:
      CodeUri: functions/api/
      Handler: index.handler
      MemorySize: 512
      Timeout: 10
      Policies: [{ DynamoDBCrudPolicy: { TableName: !Ref VivahaTable } }]
      Events:
        Any: { Type: HttpApi, Properties: { ApiId: !Ref HttpApi, Path: '/{proxy+}', Method: ANY } }
  # StartSolveFn, ValidateInputFn, ComputeSeatScoresFn, SolveFn, RepairFn,
  # CheckConstraintsFn, PersistPlanFn follow the same pattern (section 8.3 gives memory and timeout).
  # StartSolveFn also needs: StepFunctionsExecutionPolicy for the state machine.
  SeatingWorkflow:
    Type: AWS::Serverless::StateMachine
    Properties:
      Type: STANDARD
      DefinitionUri: statemachine/seating.asl.yaml
      DefinitionSubstitutions:
        ValidateInputArn: !GetAtt ValidateInputFn.Arn
        ComputeSeatScoresArn: !GetAtt ComputeSeatScoresFn.Arn
        SolveArn: !GetAtt SolveFn.Arn
        RepairArn: !GetAtt RepairFn.Arn
        CheckConstraintsArn: !GetAtt CheckConstraintsFn.Arn
        PersistPlanArn: !GetAtt PersistPlanFn.Arn
      Policies:
        - LambdaInvokePolicy: { FunctionName: !Ref ValidateInputFn }
        - LambdaInvokePolicy: { FunctionName: !Ref ComputeSeatScoresFn }
        - LambdaInvokePolicy: { FunctionName: !Ref SolveFn }
        - LambdaInvokePolicy: { FunctionName: !Ref RepairFn }
        - LambdaInvokePolicy: { FunctionName: !Ref CheckConstraintsFn }
        - LambdaInvokePolicy: { FunctionName: !Ref PersistPlanFn }
Outputs:
  ApiUrl: { Value: !Sub 'https://${HttpApi}.execute-api.${AWS::Region}.amazonaws.com' }
  StateMachineArn: { Value: !Ref SeatingWorkflow }
```

Deploy: `cd backend && sam build && sam deploy --guided` (stack name `vivaha-dev`). Local checks: `sam local invoke SolveFn -e events/solve-400.json`.

### 8.9 Security, cost and observability

- **Security:** least-privilege IAM through SAM policy templates; CORS limited to the Amplify domain; request body limit 1 MB and JSON-schema validation (ajv) on every write; share tokens are 128-bit random values; the public endpoint returns only the requesting guest's own data; no secrets in the frontend; throttling at API Gateway.
- **Cost:** everything runs inside the AWS free tier and the $200 new-account credit for a hackathon; a Standard workflow solve is about 8 state transitions.
- **Observability:** structured JSON logs with `planId` and stage; the Step Functions execution graph is the main demo exhibit; X-Ray is optional.
- **Offline and dev mode:** with `VITE_USE_MOCK=true` the frontend runs `packages/solver` in a Web Worker and stores data in memory, so UI work does not wait for AWS. Production and the demo video use the real AWS path.

## 9. Frontend architecture and UI specification

### 9.1 Repository layout (npm workspaces monorepo)

```text
vivaha-3d/
  apps/web/                      React + Vite + TypeScript app (hosted on Amplify)
    src/
      main.tsx, App.tsx
      engine/                    HallEngine: renderer, scene, post-processing, resize, quality
        hall/                    buildHall.ts, tables.ts, chairs.ts, mandap.ts, carpet.ts, lights.ts, plants.ts
        overlays/                winterOverlay.ts, conflictRings.ts, movedGlow.ts, viewCone.ts
        picking/                 proxies.ts, picker.ts
      camera/                    CameraRig.ts, presets.ts, flight.ts, lookController.ts, math.ts
      state/                     store.ts (zustand slices), actions.ts
      api/                       client.ts, mock.ts (Web Worker solver), types.ts
      ui/                        TopBar, ViewPills, LegendCard, TableCard, SeatCard, GuestPanel,
                                 ConstraintPanel, SolvePanel, LateRsvpDialog, Minimap, SeatHud, Toasts
      styles/                    tokens.css, tailwind.css
    public/models, public/textures, public/hdr
    tests/                       vitest (camera math, store), playwright smoke (optional)
  packages/shared/               types, geometry (seat positions), viewScore, warmth, validators, hall config loader
  packages/solver/               solve(), repair(), validate(), preprocess(), hungarian(), prng()
  backend/                       template.yaml, functions/*, statemachine/seating.asl.yaml, events/*.json
  config/                        hall.config.yaml, weights.yaml
  data/                          demo-guests.csv, generator script
  docs/                          architecture.png, README assets, ASSETS.md
```

Tooling: Node 20, Vite, React 18, TypeScript 5 (strict), three (pin one exact version), zustand, Tailwind CSS, vitest, ajv, esbuild for Lambda bundles. `packages/*` are imported by both `apps/web` and `backend` so geometry, view score and validation exist once.

### 9.2 Module responsibilities

| Module | Responsibility | Must not |
| --- | --- | --- |
| `HallEngine` | Owns the WebGL canvas, scene graph, render loop, quality presets; exposes `setPlan`, `setView`, `flyToSeat`, `setOverlay` | Know about React or the API |
| `CameraRig` | All camera poses, flights, look control, clamps (section 6) | Mutate scene objects |
| `picking` | Proxy meshes, hover and click events as plain callbacks | Read the plan directly |
| `store` | Single source of UI truth; actions are the only way UI and engine talk | Hold Three.js objects |
| `api/client` | Typed REST calls, polling, error mapping | Contain solver logic |
| `api/mock` | Same interface as the client, backed by `packages/solver` in a Web Worker | Be used when `VITE_USE_MOCK=false` |

Data flow: user action -> store action -> API or mock -> store update -> React renders panels and calls `HallEngine` methods through a thin `useEngine` hook. Engine events (hover, click) go back as store actions.

### 9.3 Store shape (zustand)

```ts
interface AppState {
  view: 'side' | 'mandap' | 'top' | 'table' | 'seat';
  selectedTableId: string | null;
  selectedSeatId: string | null;       // 'T05-S03'
  overlays: { winter: boolean; zones: boolean; conflicts: boolean; moved: boolean; cone: boolean };
  quality: 'high' | 'medium' | 'low';
  event: EventMeta | null;
  guests: Record<string, Guest>;
  plan: Plan | null;                    // latest successful plan
  solve: { status: 'idle' | 'running' | 'succeeded' | 'infeasible' | 'failed'; stage?: string; progress?: number; error?: string };
  movedGuestIds: string[];              // from the last repair, highlighted for 8 s
  returnStack: Pose[];
}
```

### 9.4 Screen layout

- **Top bar:** product name, event name, Solve button, Late RSVP button, quality selector, share.
- **Canvas (full area):** view pills at top-left (Mandap, Guest, Side Angle, Top, Table; icon + label, styled as defined in the separate DESIGN.md). Guest pill is enabled once a seat is selected or a guest is chosen.
- **Left panel (collapsible, 320 px):** tabs **Guests** (search, filters, list with table and seat, moved and conflict badges), **Rules** (cannotSitWith, mustSitWith, pins, closed tables), **Plan** (score breakdown, scarcity report, violations, infeasibility reasons).
- **Right cards (floating):** `LegendCard` (Top view only), `TableCard`, `SeatCard`.
- **Bottom bar:** overlay toggles (Winter, Zones, Conflicts), progress strip during a solve, FPS in dev.
- **Seat view HUD:** section 6.6.
- **Mobile (under 768 px):** panels become bottom sheets with a drag handle; view pills become a horizontally scrollable row; D-pad shown by default in Seat view; Low quality by default.

### 9.5 Key components

| Component | Content |
| --- | --- |
| LegendCard | Card styled per DESIGN.md. Title Legend. Four zone dots with names (generated from `hall.config.yaml`), a wheelchair icon and label Wheelchair Access, divider, then stats: Total Guests, Total Tables, Seats per Table, each with an icon. Values come from the plan, never hard-coded. |
| TableCard | Table N; Capacity: 10 Seats; Guests: first 4 names with category, then + N more (expandable); badges Accessible, Warm / Cold with value, conflict warning; buttons Open table, View from seat. |
| SeatCard | Table and seat, guest name and tier, view badge and score, reasons list from the plan, button View from this seat. |
| SolvePanel | Solve button, stage list (Validate, Score, Solve, Check, Save) with a live tick as `stage` changes, elapsed time, Cancel (stops polling), result summary. |
| LateRsvpDialog | Add party (names, ages, flags), remove guest, resize party; Run repair; result shows moved guests, moved by tier, stability, and a P0 moved warning in red. |
| Minimap | 180 x 130 canvas 2D drawing, tables, seat dot, cone. |

### 9.6 Visual design tokens

- Scene colours: section 3.1. App UI colours, fonts, cards and spacing: the separate DESIGN.md. Zone colours: Family #2F5BD8, Friends #4C8C2B, Relatives #9B2FB3, VIP #C8660F (estimated from the image). Conflict red #D32F2F. Moved-guest gold #E7B84A.
- Fonts: defined in DESIGN.md; the 3D table placard uses the display font from that file.
- Cards, buttons and panels: follow DESIGN.md.
- Table disc in Top view: 26 px circle with the label in white, a ring of chair dots at zoom 1.8 or more, a wheelchair glyph on accessible tables.

### 9.7 Interaction feedback

- Hover: table cloth emissive tint plus a floating label; chair hover: tooltip with guest name.
- Selected: a thin gold ring on the floor (a decal, not a post-process outline).
- Conflict: pulsing red ring around the table and an entry in Warnings that focuses the table when clicked.
- Moved guests after a repair: a gold ring on each moved seat for 8 s and a toast `6 seated, 3 moved`.
- Winter overlay toggle: 400 ms cross-fade of the decal.
- Toasts for errors, infeasibility, and 'Not seated yet'.

### 9.8 Accessibility

- Everything reachable in 3D is also reachable without it: the Guests list opens any seat; a table list view of the plan is available (Plan tab).
- All controls have visible labels or `aria-label`; focus rings visible; keyboard shortcuts documented in a Help dialog (`?`).
- Live region announces solve stages and results.
- `prefers-reduced-motion` turns flights into cuts; the animated draught chevrons stop.
- UI text contrast at least 4.5:1.

### 9.9 Loading and error states

- First load: a branded splash with a progress bar for assets (counts bytes of GLB and textures), then fade into the Side Angle view.
- API failure: toast with retry; mock mode available through a visible Dev toggle only in development builds.
- Plan still computing: the 3D hall is shown without colours, with a pulsing label on the Solve button.
- WebGL unavailable or context lost: fallback to the SVG Top View with the same cards (P1).

## 10. Data contracts

These types live in `packages/shared/src/types.ts` and are the contract between the solver, the Lambdas and the frontend. Do not change a field without updating this section.

### 10.1 TypeScript interfaces

```ts
export type Category = 'family' | 'relatives' | 'friends' | 'vip';
export type Rsvp = 'confirmed' | 'pending' | 'cancelled';
export type Tier = 'P0' | 'P1' | 'P2' | 'P3' | 'P4';

export interface Guest {
  id: string;                    // 'G0001'
  name: string;
  age: number;
  category: Category;
  groupId: string | null;        // party or family id, e.g. 'F012'
  rsvp: Rsvp;
  rsvpAt?: string;               // ISO time, used only for display
  wheelchair: boolean;
  medical: boolean;              // forces tier P0
  pregnant: boolean;
  wantsWarm: boolean;
  vip: boolean;
  hostFamily: boolean;
  cannotSitWith: string[];       // guest ids, hard (H3)
  mustSitWith: string[];         // guest ids, hard (H4)
  pinned?: { tableId: string; seatIndex?: number };   // H6
  shareToken?: string;
}

export interface TableDef {
  id: string;                    // 'T05'
  x: number; z: number;          // metres, section 5.1
  capacity: number;              // 10
  zone: Category;
  accessible: boolean;
  wheelchairSeats: number[];     // seat indices usable by wheelchair users
  warmth: number;                // 0..1, computed by shared/warmth.ts
  draught: number;               // 0..1
  closed?: boolean;              // H7
}

export interface SeatRef { tableId: string; index: number }          // index 0..9
export interface Assignment { guestId: string; tableId: string; seatIndex: number; manual?: boolean }

export interface NewParty { groupId: string; guests: Omit<Guest, 'id' | 'rsvp'>[] }
export interface Delta {
  addParties: NewParty[];
  removeGuestIds: string[];
  resize: { groupId: string; newSize: number }[];
}

export interface SolveRequest {
  mode: 'full' | 'incremental';
  seed?: number;                 // default 1
  baselinePlanId?: string;       // required for incremental
  delta?: Delta;
  lockedGuestIds?: string[];
  maxMoves?: number;             // default 10
  weights?: Partial<Weights>;
}

export interface Violation { code: 'H1' | 'H2' | 'H3' | 'H4' | 'H5' | 'H6' | 'H7'; guestIds: string[]; tableId?: string; message: string }
export interface Explanation { guestId: string; tier: Tier; reasons: string[] }
export interface MovedGuest { guestId: string; from: SeatRef; to: SeatRef; tier: Tier; reason: string }

export interface ScarcityReport {
  warmSeats: number;             // seats at tables with warmth >= 0.6
  warmDemand: number;            // guests with need > 0
  byTier: Record<'P0' | 'P1' | 'P2' | 'P3', { guests: number; warm: number }>;
}

export interface Plan {
  planId: string;
  eventId: string;
  status: 'RUNNING' | 'SUCCEEDED' | 'INFEASIBLE' | 'FAILED';
  mode: 'full' | 'incremental';
  seed: number;
  createdAt: string;
  stage?: string; progress?: number;                 // while RUNNING
  assignments: Assignment[];
  violations: Violation[];                           // empty when SUCCEEDED
  score: { total: number; breakdown: Record<string, number> };
  scarcity: ScarcityReport;
  explanations: Explanation[];
  movedGuests?: MovedGuest[];
  stats: { guests: number; tables: number; seatsPerTable: number; assigned: number; emptySeats: number };
  timeLimited?: boolean;
  infeasibleReasons?: string[];                      // when INFEASIBLE
}

export interface Pose { position: [number, number, number]; target: [number, number, number]; fov: number; ortho?: boolean }
```

### 10.2 Hall configuration (`config/hall.config.yaml`)

```yaml
hall: { width: 42, depth: 30, height: 8.5 }
stage: { width: 14, depth: 5.5, height: 0.9, frontZ: -9.5, steps: 3 }
carpet: { width: 2.4, fromZ: -9.5, toZ: 15 }
mandapFocal: { x: 0, y: 2.0, z: -12.5 }
eye: { chairRadius: 1.15, eyeRadius: 0.98, eyeHeight: 1.2, wheelchairEyeHeight: 1.15 }
tables:
  diameter: 1.8
  seatsPerTable: 10
  rows: [-4.0, 0.2, 4.4, 8.6]
  columnsLeft: [-18.2, -14.6, -11.0, -7.4, -3.8]
  columnsRight: [3.8, 7.4, 11.0, 14.6, 18.2]
  zones: { leftFront: family, rightFront: friends, leftBack: relatives, rightBack: vip }
  accessible: [T05, T06, T15, T16, T25, T26, T35, T36]
  wheelchairSeats: { left: [2, 3], right: [7, 8] }
doors:
  - { id: main,  x: 0,   z: 15, width: 4,   strength: 1.0, radius: 12 }
  - { id: sideL, x: -21, z: 10, width: 2.4, strength: 0.7, radius: 8 }
  - { id: sideR, x: 21,  z: 10, width: 2.4, strength: 0.7, radius: 8 }
heaters:
  - { x: -7.0,  z: -8.4, power: 1.0, radius: 7 }
  - { x: 7.0,   z: -8.4, power: 1.0, radius: 7 }
  - { x: -2.6,  z: -1.9, power: 1.0, radius: 6.5 }
  - { x: 2.6,   z: -1.9, power: 1.0, radius: 6.5 }
  - { x: -2.6,  z: 6.5,  power: 0.8, radius: 6 }
  - { x: 2.6,   z: 6.5,  power: 0.8, radius: 6 }
  - { x: -9.2,  z: -1.9, power: 1.0, radius: 6.5 }
  - { x: 9.2,   z: -1.9, power: 1.0, radius: 6.5 }
  - { x: -9.2,  z: 6.5,  power: 0.8, radius: 6 }
  - { x: 9.2,   z: 6.5,  power: 0.8, radius: 6 }
  - { x: -20.5, z: 2.0,  power: 0.8, radius: 6 }
  - { x: 20.5,  z: 2.0,  power: 0.8, radius: 6 }
warmth: { base: 0.25, warmThreshold: 0.6, coldThreshold: 0.35 }
occluders:                       # vertical cylinders used by the view score
  - { x: -3.2, z: -10.6, r: 0.18, h: 5.5 }
  - { x: 3.2,  z: -10.6, r: 0.18, h: 5.5 }
  - { x: -3.2, z: -13.4, r: 0.18, h: 5.5 }
  - { x: 3.2,  z: -13.4, r: 0.18, h: 5.5 }
  - { x: -6.5, z: -10.2, r: 0.3,  h: 1.6 }
  - { x: 6.5,  z: -10.2, r: 0.3,  h: 1.6 }
```

Calibration test: after loading this file, print the warmth of all 40 tables; adjust `power` until 10 to 14 tables are warm (0.6 or more).

### 10.3 Solver weights (`config/weights.yaml`)

```yaml
warmth:   { P0: 100, P1: 60, P2: 25, P3: 15 }
draught:  { P0: 80,  P1: 50 }
view:     { P0: 40,  P1: 25, vip: 30, other: 5 }
cohesion: { split: 200, far: 40 }
zone: 20
apart: 15
stability: { perMove: 40, p0Multiplier: 3, p1Multiplier: 2, fullResolve: 20 }
annealing: { t0: 60, t1: 0.4, iterations: 150000, timeLimitMs: 6000, restarts: 3 }
```

### 10.4 Guest CSV (import and demo data)

Columns, in order. Booleans are `true` or `false`; lists use `;` between ids; empty means none.

```csv
id,name,age,category,groupId,rsvp,wheelchair,medical,pregnant,wantsWarm,vip,hostFamily,cannotSitWith,mustSitWith
G0001,Rajesh Sharma,68,family,F001,confirmed,false,false,false,true,false,true,,
G0002,Sunita Sharma,64,family,F001,confirmed,false,false,false,true,false,true,,
G0147,Ramesh Verma,59,relatives,F031,confirmed,false,false,false,false,false,false,G0148,
G0148,Suresh Verma,61,relatives,F032,confirmed,false,false,false,false,false,false,G0147,
G0201,Kamla Devi,78,family,F009,confirmed,true,false,false,true,false,false,,G0202
G0202,Anita Joshi,41,family,F009,confirmed,false,false,false,false,false,false,,G0201
```

Validation on import: unique ids; known category; age 0 to 110; references in `cannotSitWith` and `mustSitWith` exist; invalid rows are returned with a row number and a reason, valid rows are still imported.

### 10.5 Demo dataset (`data/demo-guests.csv`, generated by `npm run gen:data`)

The generator uses the seeded PRNG and a **planted solution**: it first builds a hidden valid plan (so a solution is known to exist), then derives constraints that this plan satisfies. This guarantees every test is feasible when it should be.

| Item | Value |
| --- | --- |
| Guests on the list | 400, in about 150 parties; 376 confirmed and 24 pending at the start |
| Category mix | 100 family, 100 relatives, 100 friends, 100 VIP / guests |
| Warmth demand | P0: 14 (age 75 or more, or medical); P1: 22 (age 65 to 74, 6 infants, 4 pregnant); P2: 40 (host family and VIP); P3: 104 (asked for warmth); P4: 220. Total demand 180 versus a warm supply of about 120 seats |
| Wheelchair users | 8, spread over the accessible tables |
| cannotSitWith pairs | 6, including Ramesh Verma and Suresh Verma (the two uncles) |
| mustSitWith pairs | 3 (caregiver and guest) |
| Pinned guests | 4 (the couple's parents at T01 to T04) |
| Names | Indian given names and family names; each family shares a surname |

Scripted late changes (`data/deltas/*.json`):

- **late-01:** the Mehta family of 6, including Nani (age 82, tier P0) and a 4-year-old. Free seats exist only at cold tables, so the repair must move low-priority guests out of a warm table. Expected: 3 or fewer guests moved, no P0 moved, the Mehta family seated together at a warm table.
- **late-02:** two guests cancel at a warm table. Expected: upgrade suggestions for unmet P0 and P1 guests.
- **late-03:** a party of 4 with no special needs. Expected: 0 moves.
- **late-04 (stress):** all 24 pending guests confirm, so all 400 seats are used. Expected: success with moves, or `INFEASIBLE` with a precise reason.
- **infeasible-01:** 30 extra confirmed guests. Expected: `INFEASIBLE` with reason `seats`.

## 11. Agent build plan

This section turns the PRD into work an AI coding agent (Google Antigravity or any similar agent) can execute step by step. Every task has a single owner track, explicit inputs, and a check that can be run.

### 11.1 Rules for the agent

1. Read sections 5, 6, 7, 8 and 10 of this document before writing code; they are the specification. If code and document disagree, fix the code or ask; never silently change the contract.
2. TypeScript strict mode, no `any`, no default exports for modules under `packages/`. Files stay under 400 lines; split by responsibility.
3. The solver and the shared geometry are pure and deterministic: no `Math.random`, no `Date.now`, no network, no AWS SDK. Use the seeded PRNG.
4. All numbers that this document calls default live in `config/*.yaml` and are loaded through `packages/shared`. No magic numbers in engine, camera or solver code.
5. Write the test first for pure math (camera, view score, warmth, solver). The test vectors in section 6.10 are mandatory.
6. Do not add a dependency that is not named in section 9.1 without a one-line reason in the commit message.
7. One task per commit, message format `T-nn: short title`. Run `npm run typecheck && npm test` before each commit.
8. Never report a task as done without showing the acceptance check output.
9. Never fake success: if a hard constraint is violated the plan status must not be SUCCEEDED.
10. Record each external asset in `docs/ASSETS.md` with source and licence at the time it is added.

### 11.2 Parallel tracks

| Track | Owns | Needs from others |
| --- | --- | --- |
| A: Shared and solver | `packages/shared`, `packages/solver`, `data/` | Nothing (start first) |
| B: 3D and camera | `apps/web/src/engine`, `apps/web/src/camera` | Track A types and geometry (T-01) |
| C: App and AWS | `apps/web/src/ui`, `state`, `api`, `backend/` | Track A solver (T-09) and types |

Contracts between tracks are the interfaces in section 10 and the geometry functions in `packages/shared`. A track may use mock data until its dependency lands.

### 11.3 Task list

| ID | Task | Depends on | Acceptance check |
| --- | --- | --- | --- |
| T-00 | Scaffold the monorepo: workspaces, tsconfig (strict), eslint, vitest, vite app shell, `npm run dev/test/typecheck/build` | none | All four scripts run clean on an empty app |
| T-01 | `packages/shared`: types (10.1), config loader (10.2, 10.3), seat geometry (5.3), table layout (5.2), `warmth()`, `viewScore()` and turn angle (6.6) | T-00 | Section 6.10 test vectors pass; layout produces T01 to T40 at the section 5.2 coordinates; calibration script prints 10 to 14 warm tables |
| T-02 | Demo data generator with planted solution and the deltas (10.5) | T-01 | `npm run gen:data` writes `demo-guests.csv` (400 rows) and `deltas/*.json`; counts match the 10.5 table |
| T-03 | Solver preprocess: parties, tiers, scarcity report, necessary checks (7.2, 7.8) | T-01 | `infeasible-01` returns INFEASIBLE with reason `seats`; scarcity shows demand about 180 and supply about 120 |
| T-04 | Construction with regret insertion (7.5 phase B) | T-03 | On the demo set returns a complete assignment with zero hard violations |
| T-05 | Simulated annealing (7.5 phase C) with incremental delta utility | T-04 | Utility after annealing is at least 10% higher than after construction; same seed gives same hash |
| T-06 | Seat assignment with the Hungarian algorithm (7.5 phase D) | T-05 | Wheelchair users only on wheelchair seat indices; P0 guests never on back-turned seats while a better seat is free |
| T-07 | Validation, explanations, score breakdown (7.5 phase E, 7.3) | T-06 | Property test (T-SOLVE-09) over 100 random instances passes |
| T-08 | Incremental repair (7.6): zero-move, ejection search, neighbourhood anneal, upgrade pass | T-07 | `late-01`: 3 or fewer moved, 0 P0 moved, under 5 s; `late-03`: 0 moves |
| T-09 | Solver test suite T-SOLVE-01 to T-SOLVE-09 and a benchmark script | T-08 | `npm test -w packages/solver` green; `npm run bench:solver` prints solve time under 8 s |
| T-10 | HallEngine skeleton: renderer, resize, loop, quality presets, FPS readout | T-00 | Empty lit scene at 60 fps; preset switch works |
| T-11 | Hall shell: floor, walls, ceiling, stage, steps, carpet, doors | T-10, T-01 | Side Angle pose shows the hall to scale (42 x 30) |
| T-12 | Tables, chairs, place settings, centrepieces, placards as instanced meshes at the layout from 5.2 | T-11 | 40 tables and 392 chairs rendered; draw calls under 250 |
| T-13 | Mandap, canopy flowers, drapes, fairy lights, chandeliers, lighting, bloom, fog | T-11 | Mandap pose looks like reference panel 1 (side-by-side screenshot check) |
| T-14 | Camera core: math, poses, flights, look controller (6.1 to 6.3, 6.7) with unit tests | T-01 | Math tests pass; a flight from Top to T05-S00 ends within 1 cm and 0.1 degrees of the target pose |
| T-15 | Picking proxies and the five views with transitions (6.1, 6.8) | T-12, T-14 | Click a table in Top opens Table view; Esc returns to the previous pose within 0.1 m |
| T-16 | Seat view: default gaze, look controls, angle explorer, HUD, minimap, view cone (6.4 to 6.6) | T-15 | Acceptance (a) to (d) of section 6.10 |
| T-17 | Plan rendering: zone colours, wheelchair markers, empty seats, legend stats from the plan | T-12, T-01 | Legend shows Total Guests, Total Tables, Seats per Table from data |
| T-18 | Winter overlay: heat texture, heater models, draught chevrons, warmth labels (5.7) | T-12 | Toggle W fades the decal; warm tables match `warmth()` |
| T-19 | Conflict rings and moved-guest glow overlays | T-17 | A planted violation shows a red ring; moved seats glow for 8 s |
| T-20 | Store, panels, CSV import, guest search, constraint editing | T-00, T-01 | Importing `demo-guests.csv` fills the list; a bad row is reported |
| T-21 | Mock API with a Web Worker running `packages/solver`; Solve panel; Late RSVP dialog; Plan tab | T-09, T-20 | Solve in the browser (mock) gives a coloured plan; late-01 shows moved guests |
| T-22 | SAM template, Lambda handlers wrapping the solver, DynamoDB access layer | T-09 | `sam build` succeeds; `sam local invoke SolveFn -e events/solve-400.json` returns SUCCEEDED |
| T-23 | Step Functions definition (8.4), progress writes, retry and reseed | T-22 | Execution of `late-01` and `infeasible-01` in the console follows the expected branches |
| T-24 | Deploy backend with `sam deploy`; real API client and polling | T-23, T-21 | The app solves against AWS with `VITE_USE_MOCK=false` |
| T-25 | Amplify Hosting from GitHub with env vars and rewrite rule | T-24 | Live URL loads the 3D app; deep link `#G0001` works |
| T-26 | Share link and QR, public seat endpoint | T-24, T-16 | Opening a share link shows the seat view with no organizer controls |
| T-27 | Polish: loading splash, performance pass, mobile layout, accessibility pass | T-19, T-21 | Low preset 30 fps or more on a phone; keyboard-only path to seat view works |
| T-28 | README, architecture diagram, writeup, `ASSETS.md`, demo script rehearsal | T-25 | Checklist in section 13 complete |

### 11.4 Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the web app (mock mode when `VITE_USE_MOCK=true`) |
| `npm run typecheck` / `npm test` | Strict type check, all unit tests |
| `npm run gen:data` | Regenerate the demo dataset and deltas |
| `npm run solve:demo` | Solve the demo set from the command line and print the summary |
| `npm run bench:solver` | Time 10 solves with different seeds |
| `cd backend && sam build && sam deploy --guided` | Deploy the backend |
| `npm run build -w apps/web` | Production build of the frontend |

### 11.5 Prompt template for starting a task

```text
You are implementing task T-nn of the VIVAHA 3D PRD.
Read: sections <list>. Do not change any contract in section 10.
Deliver: <deliverable from the task table>.
Write tests first where the task says math or solver.
Run: npm run typecheck && npm test, then the acceptance check of T-nn, and paste the output.
Commit as 'T-nn: <title>'. Stop when the acceptance check passes; do not start the next task.
```

### 11.6 Definition of done (whole product)

- All P0 requirements in section 4.3 pass their checks in section 12.
- The solver test suite and the camera test vectors pass.
- The live Amplify URL works end to end against the AWS backend.
- README, writeup, architecture diagram, `ASSETS.md` and the demo video exist (section 13).

## 12. Testing and acceptance

### 12.1 Test layers

| Layer | Tool | Scope |
| --- | --- | --- |
| Unit: geometry and camera | vitest | Seat positions, view score, warmth, yaw and pitch math, flight endpoints, look clamps (section 6.10 vectors) |
| Unit: solver | vitest | T-SOLVE-01 to T-SOLVE-09, plus constraint validators one by one |
| Property | vitest with the seeded PRNG | 100 random instances: SUCCEEDED implies zero hard violations; same seed gives same hash |
| Contract | vitest + ajv | Every API request and response validates against the section 10 types |
| Integration (backend) | `sam local invoke`, then the real stack | Each Lambda with a fixture event; Step Functions executions for `late-01` and `infeasible-01` |
| End-to-end | Playwright (optional but recommended) | Load app, import CSV, solve, open Table, open seat, add late RSVP, check moved guests |
| Performance | Built-in FPS readout and `bench:solver` | Section 12.3 |
| Manual | Checklist 12.5 | Visual match with the reference image, mobile, accessibility |

### 12.2 Acceptance matrix for P0 and P1 requirements

| Requirement | Check | Pass condition |
| --- | --- | --- |
| FR-01 | Change a column x in `hall.config.yaml` and reload | The table moves; nothing is hard-coded |
| FR-02 | Import `demo-guests.csv`, then one file with a bad row | 400 guests listed; the bad row is reported with its number and reason |
| FR-03 | Add a cannotSitWith pair and solve | The pair is at different tables |
| FR-04 | Press Solve on the demo event | Progress follows Validate, Score, Solve, Check, Save; a plan appears in 10 s or less |
| FR-05 | Run `infeasible-01` | Status INFEASIBLE, reason names seats; no plan is drawn |
| FR-06 | Switch through the five views | Each pose matches section 6.1; transitions take 1.2 s or less (except seat flights) |
| FR-07 | Seat view acceptance (a) to (e) in section 6.10 | All pass |
| FR-08 | Open Top view | 40 coloured discs, labels T01 to T40, legend with stats from data, wheelchair icons on 8 tables |
| FR-09 | Click T05, press Open table | Placard, info card with capacity, first 4 guests and + N more, Accessible badge |
| FR-10 | Run `late-01` | 3 or fewer moved, 0 P0 moved, the Mehta family together at a warm table, gold glow on moved seats |
| FR-11 | Toggle Winter | Heat decal, heaters, draught chevrons, warmth labels; 10 to 14 warm tables |
| FR-12 | Force a violation through manual override | Red ring and an entry in Warnings that focuses the table |
| FR-13 | Open a share link in a private window | Seat view, only this guest's data, no organizer controls |
| FR-14 | Move a guest next to a forbidden guest at the same table | Violation shown immediately; guest marked manual |
| FR-15 | Select a seat in Top view | View cone drawn; badge and score shown |

### 12.3 Performance targets

- Solve: 400 guests in 8 s or less on the Lambda (p95 over 20 runs); the local benchmark prints median and p95.
- Repair: `late-01` in 5 s or less end to end, including polling.
- Rendering: 60 fps on a mid laptop at High; 30 fps or more on a mid-range phone at Low; draw calls and triangle counts per section 5.6.
- Load: first interactive view in 5 s or less on a fast connection; total assets 15 MB or less gzipped.
- Camera: seat flight finishes in 2.4 s or less; no frame over 50 ms during a flight on the Low preset.

### 12.4 Browser and device matrix

Chrome and Edge (latest), Firefox (latest), Safari 16 or newer on macOS and iOS, Chrome on Android (mid-range device). WebGL2 required; WebGL1 is not supported.

### 12.5 Manual QA checklist

- [ ] Compare Mandap, Guest, Side Angle, Top and Table views side by side with the five panels of the reference image: layout, palette, object set, lighting mood.
- [ ] Every table has 10 seats, except the 8 wheelchair seats rendered as a marker with no chair.
- [ ] Seat 0 of each table faces the stage and seat 5 faces the entrance.
- [ ] Looking up shows the coffered ceiling and chandeliers; looking down shows the place setting.
- [ ] Winter overlay legend explains colours; draught chevrons flow from the doors.
- [ ] Keyboard only: reach Solve, open a guest, enter Seat view, look around, leave.
- [ ] Reduced motion setting turns flights into cuts.
- [ ] Phone portrait: panels are bottom sheets and the D-pad works.
- [ ] No console errors in a 5 minute session; no memory growth after 20 view changes.

### 12.6 Release gate

Tag a release only when: all unit and property tests pass; the P0 rows of 12.2 pass on the live Amplify URL; the demo script in section 13 runs without a failure twice in a row on the live URL; README, writeup and `ASSETS.md` are complete.

## 13. Demo video, submission and schedule

### 13.1 Pre-event checklist (Dec 13 to 16)

- [ ] **Student verification complete on AWS Builder Center** (mandatory before Dec 17, 8 AM IST). Check that the profile shows verified.
- [ ] Team decided (1 to 4); roles from section 9.1 assigned. Join the WeMakeDevs Discord.
- [ ] Ask organizers whether coding or asset preparation before Dec 17 is allowed and whether building on an open-source repo is allowed when disclosed. Until answered, do only reading, planning, environment setup and account setup.
- [ ] AWS account created with the free tier; AWS CLI and SAM CLI installed and working (`sam --version`).
- [ ] Node 20 installed; run `stadium-seat-view` locally and read its camera, picking and store code for reuse (MIT licence).
- [ ] Shortlist free assets (section 5.8) and list them in `docs/ASSETS.md` as candidates.
- [ ] Re-read this PRD; fix any open item in section 14.

### 13.2 Schedule (all times IST)

| Day | Track A: solver | Track B: 3D and camera | Track C: app and AWS |
| --- | --- | --- | --- |
| Thu Dec 17 (from 8 AM) | T-00 to T-04: shared package, demo data, preprocess, construction | T-10 to T-12: engine, hall shell, tables and chairs | T-20: store, panels, CSV import; SAM skeleton |
| Fri Dec 18 | T-05 to T-09: annealing, seats, validation, repair, tests | T-13 to T-16: mandap, camera core, five views, seat view | T-21 to T-23: mock API, Solve panel, Lambdas, state machine |
| Sat Dec 19 | Tune weights; bench; help integrate | T-17 to T-19: plan colours, winter overlay, conflict and moved glow | T-24 to T-26: deploy, Amplify, share link. **Record the demo video in the evening.** |
| Sun Dec 20 (submit by midnight) | Bug fixes only | T-27 performance and mobile polish | T-28: README, diagram, writeup, `ASSETS.md`; submit well before midnight |

Solo participant: do Track A first, then the five views and seat view from Track B at Tier A quality, then Track C with the mock API replaced by AWS on Saturday. Skip T-18, T-19, T-26 first.

### 13.3 Cut order if time runs short

Cut in this order and never cut the items under 'Protect':

1. Tier C Blender-baked shell, panorama, gyroscope, scenario compare, PDF export.
2. Share link and QR (T-26), manual override (FR-14).
3. Conflict and moved-glow polish (T-19), view cone.
4. Side Angle orbit polish.

**Protect:** the solver with its tests; Step Functions plus Lambda plus Amplify plus DynamoDB deployed and working; Top view with legend; seat view with look controls; late RSVP repair; the demo video.

### 13.4 Demo video script (2:55 target, under 3:00 is mandatory)

Record on the live Amplify URL at 1080p, with a cursor highlight and short on-screen captions. Voice-over in simple English. No live demo is possible for judges, so the video is the product.

| Time | Shot | Narration (one idea per line) |
| --- | --- | --- |
| 0:00 to 0:15 | Mandap view slowly dollies in; caption 'Winter wedding, 400 guests' | 'Dadi is 78 and feels every draught. Seating her well, and 399 others, takes days. We built VIVAHA 3D.' |
| 0:15 to 0:35 | Guest list with rules: wheelchair icons, the two uncles pair, the scarcity banner 'warm seats 120, warm requests 180' | 'The hard part: everyone wants the same warm tables, and some people must never share one.' |
| 0:35 to 1:05 | Press Solve; split screen with the Step Functions execution graph lighting up; plan appears in Top view with legend | 'One click starts an AWS Step Functions workflow: validate, score the seats, solve, check, save. The solver is our own algorithm in Lambda.' |
| 1:05 to 1:40 | Winter overlay on; click T05; Table view with the info card; click Dadi's seat; flight into Seat view; look left, right, up, down with the D-pad; HUD shows 'Front, 90' | 'Every seat has a view. Dadi is at a warm table, away from the door, and sees the mandap straight ahead.' |
| 1:40 to 2:10 | Late RSVP: the Mehta family of 6 with an 82-year-old; repair runs; moved seats glow; toast '6 seated, 3 moved, 0 P0 moved' | 'A family RSVPs at the last minute. We do not reshuffle the room. Three guests move, none of the vulnerable ones.' |
| 2:10 to 2:40 | Architecture diagram; then console tabs: Amplify app, state machine execution, Lambda list, DynamoDB items | 'Amplify hosts the 3D app. API Gateway and Lambda run the API and the solver. Step Functions orchestrates retries. DynamoDB stores plans.' |
| 2:40 to 2:55 | A phone opens a guest share link into Seat view; closing card with the tagline and repo link | 'Every guest matters. Every seat has a purpose.' |

Rehearse twice. If the solver takes longer than 8 s on the day, trim the wait with a cut, but keep the Step Functions graph on screen so the judges see AWS working.

### 13.5 Submission package

- [ ] Public GitHub repository with a clear README.
- [ ] Live Amplify URL that works without login.
- [ ] Demo video under 3 minutes, showing where AWS fits.
- [ ] Writeup (under 500 words): problem and person, what it does, how the solver works in plain words, how AWS is used and why each service, challenges, what is next.
- [ ] Architecture diagram (`docs/architecture.png`) matching section 8.1.
- [ ] `docs/ASSETS.md` with every asset's source and licence, and credit to `stadium-seat-view` (MIT) if code was reused.
- [ ] Student verification confirmed.
- [ ] Submission form sent before Dec 20, midnight IST; send it at least 2 hours early.

**README outline:** one-paragraph pitch; screenshots of the five views; architecture diagram; quick start (`npm i`, `npm run dev`, mock mode); AWS deployment steps (`sam deploy`, Amplify variables); how the solver works with the constraint list; demo data and deltas; tests; credits and licences.

## 14. Risks, assumptions and open questions

### 14.1 Risks

| Risk | Likelihood | Impact | Mitigation |
| --- | --- | --- | --- |
| 3D polish consumes the time needed for the solver and AWS | High | High | Track A starts first; Tier A visuals only until the P0 flow works; cut order in 13.3 |
| Solver does not reach zero violations on tight inputs (400 of 400 seats) | Medium | High | Regret insertion plus restarts; honest INFEASIBLE with reasons; the planted-solution generator proves feasibility of the demo data |
| Photoreal gap versus the reference image | High | Medium | Expectation set in section 3; lighting, bloom, marble reflections and dense flowers prioritized over model detail |
| Mobile performance | Medium | Medium | Low preset, instancing, adaptive resolution, draw-call budget |
| AWS setup delay (IAM, SAM deploy, CORS) | Medium | High | Deploy a hello-world stack on Dec 13 to 16 if allowed; mock mode keeps the frontend moving; SAM template skeleton in section 8.8 |
| Step Functions payload or item-size limits | Low | Medium | Ids-only payloads; compact `ASSIGN` item; limits documented in section 8 |
| Asset licence problem | Low | Medium | Prefer CC0; log every asset; procedural fallback for each model |
| Rule about pre-event work or reusing open-source code | Medium | Medium | Ask on Discord now; disclose reused code in the README |
| Student verification not done in time | Low | Critical | First item of the pre-event checklist |
| Demo video over 3 minutes or unclear on AWS | Medium | High | Timed script in 13.4; rehearse twice; AWS segment fixed at 2:10 to 2:40 |

### 14.2 Assumptions

- The hall is a rectangular banquet hall as in the reference image; dimensions in section 5.1 are estimates from the image and the standard size of a 10-seat round table.
- Guests list size is 400 with 24 pending at the start; every seat can be filled only by the stress delta `late-04`.
- The mandap focal point is the loveseat on the stage; all view scores use it.
- Seat 0 faces the stage; guests can turn their chair, so a back-turned seat is a comfort penalty, not a prohibition.
- Warm supply is intentionally scarce (about 120 seats against about 180 requests) to reflect the brief's hard part.
- No payment, email or SMS sending is needed; share links are copied by the organizer.

### 14.3 Open questions

- Is coding or asset preparation before Dec 17, 8 AM IST allowed, and is reuse of an open-source repository allowed with disclosure?
- What are the exact eligibility terms for the Amazon fast-track interview for this team?
- Final team size and role assignment.
- Should VIP tables stay at the back right as in the reference image, or move to the front for the demo? (Default: as in the image.)
- Is a Cognito login needed for the submission, or is an unauthenticated demo event acceptable? (Default: unauthenticated demo event with throttling.)
- Is the hall layout exactly 4 rows by 5 columns per side in the final design, or should the config support other grids? (Default: config supports other grids; the demo uses 4 x 5.)

### 14.4 Credits and licences

- `stadium-seat-view` (MIT): reuse of camera, picking, store and quality-preset patterns only with the licence notice kept.
- Three.js (MIT). Free assets: Poly Haven and ambientCG (CC0), Quaternius, Kenney, Poly Pizza (CC0 or CC-BY). Any CC-BY asset needs credit in `ASSETS.md` and in the README.
- The reference image is used only as a visual guide for this project's scene; do not ship it inside the app.
