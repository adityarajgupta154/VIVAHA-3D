# VIVAHA 3D — Project Writeup

## Problem and Person

Priya is organizing her sister's 400-guest December wedding reception in North India. Everyone wants the same few heated tables away from the winter entrance and side-door draughts, yet warm supply is scarce: roughly 100–120 warm seats for 180 warm requests. Dadi Kamla (78, uses a wheelchair) needs warmth, room beside the aisle, her caregiver beside her, and a direct sightline to the mandap; meanwhile two feuding uncles must never share a table. When a family of six RSVPs at 11 PM, manual spreadsheet edits reshuffle half the banquet hall.

## What VIVAHA 3D Does

VIVAHA 3D pairs a deterministic constraint solver with an interactive Three.js banquet hall sharing one ivory, maroon, and antique-gold editorial aesthetic. An organizer imports guest CSVs, inspects scarcity, runs the solver, and explores the room across five views (Mandap, Guest, Side Angle, Top, Table). Toggling the Winter overlay reveals floor-standing heaters, animated draught chevrons, and table warmth scores. Selecting any chair launches a smooth camera flight to seated eye height so Priya can turn left, right, up, and down with a live `Front / Side / Over-shoulder / Back-turned` sightline score. Late RSVPs run incremental repair that leaves `P0` elders untouched and glows moved seats for 8 seconds. Each guest also receives a read-only share link or QR code showing only their table, seat, and personal view.

## How the Solver Works

Our pure TypeScript solver models hard rules that never bend (table capacity, wheelchair table indices, `cannotSitWith`, `mustSitWith`, one seat per guest, pins, closed tables) alongside weighted soft terms: priority-tiered warmth (`P0` 75+ and medical first), draught avoidance, mandap sightline score computed from 3D pillar/palms ray checks, family cohesion, zone affinity, and late-RSVP stability. Regret insertion builds an initial layout, simulated annealing refines table assignments via incremental delta updates, and a per-table 10×10 Hungarian assignment places individuals into specific seats. Impossible inputs fail honestly with exact constraint diagnostics before search begins.

## How AWS Powers It

- **Amplify Hosting** builds and serves the 3D frontend on every push to `main`.
- **API Gateway + 8 Lambda Functions** expose throttled REST routes (`ApiFn`, `StartSolveFn`) and isolate compute steps (`ValidateInput`, `ComputeSeatScores`, `Solve`, `Repair`, `CheckConstraints`, `PersistPlan`) on Node.js 20 `arm64`.
- **Step Functions (Standard)** makes validation, scoring, solving, constraint checking, and retry reseeding inspectable and resilient with ID-only state payloads.
- **DynamoDB** stores events, guests, compact plans, cached scores, and `GSI1` public share tokens in one table.

## Challenges and What Is Next

Balancing warm-seat scarcity against family cohesion while keeping solves fast inside Lambda required incremental delta scoring and a deterministic seeded PRNG (`mulberry32`). Matching WebGL lighting and marble reflections to mobile draw-call budgets pushed us to use `InstancedMesh`, procedural geometry, and adaptive pixel ratios. Next, we plan compressed Tier-B glTF props, printable PDF table cards, and multi-scenario comparisons.
