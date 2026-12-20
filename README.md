<div align="center">

# VIVAHA 3D

**Every guest matters. Every seat has a purpose.**

A deterministic **400-guest winter wedding seating planner** orchestrated on **AWS Step Functions, Lambda, API Gateway, DynamoDB, and Amplify Hosting**, paired with an interactive **Three.js 3D banquet hall** where organizers inspect every seat's real sightline before sending private guest share links.

[![Live Demo](https://img.shields.io/badge/Live_Demo-vivaha--3d.amplify.app-7B1426?style=for-the-badge)](https://vivaha-3d.amplify.app)
[![Built on AWS](https://img.shields.io/badge/AWS-Amplify_%7C_Step_Functions_%7C_Lambda-C9A24B?style=for-the-badge)](#aws-architecture)
[![Winter Hacks 2026](https://img.shields.io/badge/Winter_Hacks_2026-WeMakeDevs_%C3%97_AWS-3B2420?style=for-the-badge)](#credits--licences)
[![Tests](https://img.shields.io/badge/Tests-38_Files_%7C_154_Passed-3F6B3A?style=for-the-badge)](#tests-performance--benchmarks)

[Live App](https://vivaha-3d.amplify.app) · [Architecture](#aws-architecture) · [Step Functions Workflow](#step-functions-seating-workflow) · [Solver Design](#how-the-solver-works) · [Quick Start](#quick-start-local-mock-mode) · [Writeup](docs/WRITEUP.md) · [Demo Script](docs/DEMO_REHEARSAL.md)

</div>

---

## Table of Contents

- [Overview & Problem](#overview--problem)
- [The Five Views](#the-five-views)
- [Key Features](#key-features)
- [AWS Architecture](#aws-architecture)
- [Step Functions Seating Workflow](#step-functions-seating-workflow)
- [API Endpoints, Sequence Flow & DynamoDB Model](#api-endpoints-sequence-flow--dynamodb-model)
- [How the Solver Works](#how-the-solver-works)
- [3D Banquet Hall, Camera Rig & Quality Presets](#3d-banquet-hall-camera-rig--quality-presets)
- [Project Structure](#project-structure)
- [Quick Start (Local Mock Mode)](#quick-start-local-mock-mode)
- [AWS Deployment Steps](#aws-deployment-steps)
- [Demo Data & Scenario Deltas](#demo-data--scenario-deltas)
- [Tests, Performance & Benchmarks](#tests-performance--benchmarks)
- [Credits & Licences](#credits--licences)

---

## Overview & Problem

Seating 400 guests at a winter wedding is a constrained optimization problem wrapped in human moments:

- **Warmth scarcity:** In our 42 × 30 m banquet hall, only **100 seats** sit at warm tables (`warmth >= 0.6` near heaters, away from entrance draughts), while **180 guests** request warmth.
- **Accessibility & relationships:** 8 wheelchair users need dedicated spaces on accessible tables; feuding relatives (`cannotSitWith`, e.g., *Ramesh & Suresh Verma*) must never share a table; caregivers and elders (`mustSitWith`) must sit together.
- **Last-minute RSVPs:** When a family of 6 arrives late (such as the Mehta family with 82-year-old Nani), a naive re-solve scrambles everyone's place cards. VIVAHA 3D runs **bounded incremental repair** that locks `P0` elders by default and minimizes moved guests.
- **Sightline anxiety:** Static 2D spreadsheets never show whether a seat faces away from the mandap or behind a pillar. VIVAHA 3D flies the camera smoothly into **any of 400 seats** at real eye height (`1.20 m` seated, `1.15 m` wheelchair).

Built for **Winter Hacks 2026** (WeMakeDevs × AWS Builder Center).

---

## The Five Views

| Mandap View | Guest (Seat) View | Side Angle View |
| :---: | :---: | :---: |
| ![Mandap View](apps/web/public/textures/view-mandap.png) | ![Guest View](apps/web/public/textures/view-guest.png) | ![Side Angle View](apps/web/public/textures/view-side.png) |

| Top View (Seating Plan) | Table View |
| :---: | :---: |
| ![Top View](apps/web/public/textures/view-top.png) | ![Table View](apps/web/public/textures/view-table.png) |

---

## Key Features

- **Config-driven hall geometry:** Dimensions (`42 × 30 × 8.5 m`), stage, red carpet, 12 heaters, 3 doors, 6 occluders, and calibrated 2700 K appearance settings live in [config/hall.config.yaml](config/hall.config.yaml).
- **Deterministic multi-stage solver:** Pure TypeScript engine (`mulberry32` PRNG — zero `Math.random`, `Date.now`, or AWS SDK calls inside `packages/solver` and `packages/shared`). Same seed always produces the same plan hash.
- **Late-RSVP incremental repair:** Handles additions, cancellations, and party resizes with `P0` locking, ejection search budgets (`1, 2, 3, 5, 8`), neighbourhood annealing, and gold glow highlights on moved seats.
- **Never fakes feasibility:** Rejects impossible events (e.g., 410 confirmed guests for 400 seats) with `INFEASIBLE` status and plain-English reasons; never renders a broken plan.
- **Interactive winter overlay:** Toggle (`W`) the 64 × 40 floor warmth heatmap, 12 glowing heaters, animated door draught chevrons (paused under `prefers-reduced-motion`), and per-table warmth labels.
- **First-person seat view:** Smooth Catmull-Rom + quaternion-slerp camera flights, `getCoalescedEvents()` drag look with inertia, 7 angle shortcuts, bearing line, 180 × 130 minimap with view cone, and automatic clipping of the seated guest's own chair and `±1` adjacent backs within `0.8 m`.
- **Read-only guest share links & QR codes:** 128-bit random tokens indexed via DynamoDB `GSI1` expose **only** that guest's name, table, seat, and wheelchair flag — zero organizer controls or other guest names.
- **Dual execution mode:** Runs against the live **AWS Step Functions + Lambda** stack (`VITE_USE_MOCK=false`) or offline in a browser **Web Worker** mock (`VITE_USE_MOCK=true`).
- **Accessibility & motion discipline:** Keyboard-only workflow with crimson focus rings, `tabular-nums`, mobile bottom sheets (`< 768 px`), SVG Top-view fallback if WebGL2 is unavailable, and Amendment 1 motion system (`M1`–`M5`) respecting `prefers-reduced-motion`.

---

## AWS Architecture

![VIVAHA 3D AWS Architecture](docs/architecture.png)

### End-to-End Architecture Diagram

```mermaid
flowchart LR
  subgraph Client["Browser (React 18 + Three.js + Zustand)"]
    UI["Organizer Workspace & Guest Share Page"]
    Engine["HallEngine (WebGL2, single rAF loop)"]
    Worker["Local Solver Worker (mock mode)"]
    UI <--> Engine
    UI -. "VITE_USE_MOCK=true" .-> Worker
  end

  subgraph Hosting["AWS Amplify Hosting"]
    Amplify["Amplify Gen 3 Hosting\n(HTTPS, main branch, dist/)"]
  end

  subgraph ApiLayer["Amazon API Gateway"]
    HttpApi["HTTP API\n(CORS + 50 burst / 25 rps)"]
  end

  subgraph Compute["AWS Lambda (Node.js 20, arm64, esbuild)"]
    ApiFn["ApiFn (512 MB, 10 s)\nCRUD, Override, Public Seat"]
    StartSolveFn["StartSolveFn (256 MB, 10 s)\nPOST /events/{e}/plans"]
    Workers["6 Workflow Worker Lambdas\nValidate · Score · Solve · Repair · Check · Persist"]
  end

  subgraph Orchestration["AWS Step Functions"]
    SFN["SeatingWorkflow\n(STANDARD State Machine)"]
  end

  subgraph Data["Amazon DynamoDB"]
    DDB[("VivahaTable (PAY_PER_REQUEST)\nPK / SK + GSI1 (TOKEN#)")]
  end

  Amplify -->|Serves SPA| UI
  UI -->|REST JSON| HttpApi
  HttpApi -->|"/{proxy+}"| ApiFn
  HttpApi -->|"POST /events/{e}/plans"| StartSolveFn
  StartSolveFn -->|StartExecution| SFN
  SFN -->|Invoke| Workers
  ApiFn <--> DDB
  StartSolveFn --> DDB
  Workers <--> DDB
```

### AWS Services Breakdown (`backend/template.yaml`)

| Service | Resource / Sizing | Responsibility |
| --- | --- | --- |
| **AWS Amplify Hosting** | Gen 3 hosting (`main` branch, `https://vivaha-3d.amplify.app`) | Builds `@vivaha/web` and serves the SPA over HTTPS without login. |
| **Amazon API Gateway** | HTTP API (`CorsConfiguration` locked to `FrontendOrigin`, throttle `50` burst / `25` rate) | Routes REST traffic to `ApiFn` and `StartSolveFn`. |
| **AWS Lambda** | 8 functions · Node.js 20 · `arm64` · pre-bundled with `esbuild` | `ApiFn` (512 MB, 10 s), `StartSolveFn` (256 MB, 10 s), `ValidateInputFn` (256 MB, 10 s), `ComputeSeatScoresFn` (512 MB, 30 s), `SolveFn` (1769 MB, 60 s), `RepairFn` (1769 MB, 30 s), `CheckConstraintsFn` (512 MB, 10 s), `PersistPlanFn` (512 MB, 15 s). |
| **AWS Step Functions** | `SeatingWorkflow` (`STANDARD`) | Coordinates the 5-stage solve/repair pipeline with retry, reseed loop, and failure handling. |
| **Amazon DynamoDB** | `VivahaTable` (`PAY_PER_REQUEST`) | Single-table storage for events, guests, plan metadata, compact assignments (`< 300 KB`), and `GSI1` (`TOKEN#<token>`) public lookups. |

---

## Step Functions Seating Workflow

Exact state graph from [backend/statemachine/seating.asl.yaml](backend/statemachine/seating.asl.yaml) (all 12 ASL states):

```mermaid
flowchart TD
  Start([StartExecution]) --> ValidateInput["ValidateInput\n(Retry: 3x, exp backoff 2s)"]
  ValidateInput -->|Catch States.ALL| MarkFailed["MarkFailed\n(outcome: FAILED)"]
  ValidateInput --> IsInputValid{"IsInputValid\nvalidation.ok == false?"}

  IsInputValid -->|false| MarkInfeasible["MarkInfeasible\n(outcome: INFEASIBLE)"]
  IsInputValid -->|Default| ComputeSeatScores["ComputeSeatScores\n(warmth, draught, viewScores)"]
  ComputeSeatScores -->|Catch States.ALL| MarkFailed
  ComputeSeatScores --> SelectMode{"SelectMode\nmode == incremental?"}

  SelectMode -->|incremental| IncrementalRepair["IncrementalRepair\n(RepairFn, 1769 MB)"]
  SelectMode -->|Default: full| FullSolve["FullSolve\n(SolveFn, 1769 MB)"]

  IncrementalRepair -->|Catch States.ALL| MarkFailed
  FullSolve -->|Catch States.ALL| MarkFailed
  IncrementalRepair --> CheckConstraints["CheckConstraints\n(re-verify H1–H7)"]
  FullSolve --> CheckConstraints
  CheckConstraints -->|Catch States.ALL| MarkFailed

  CheckConstraints --> IsFeasible{"IsFeasible\nhardViolations == 0?"}
  IsFeasible -->|0 violations| PersistPlan["PersistPlan\n(outcome: SUCCEEDED)"]
  IsFeasible -->|"> 0 && attempt < 3"| Reseed["Reseed (Pass)\nseed += 7919, attempt += 1"]
  Reseed --> SelectMode
  IsFeasible -->|Default| MarkInfeasible

  PersistPlan --> Done([End])
  MarkInfeasible --> Done
  MarkFailed --> Done
```

> **Note:** After `Reseed`, `validation` and `scores` are intentionally dropped from the execution state payload so payloads stay compact; worker steps re-read what they need directly from DynamoDB.

---

## API Endpoints, Sequence Flow & DynamoDB Model

### REST API Endpoints (`backend/src/handlers/api.ts`, `startSolve`)

| Method | Path | Handler | Purpose |
| --- | --- | --- | --- |
| `POST` | `/events` | `ApiFn` | Create an event (optionally seeding the 400 demo guests). |
| `GET` | `/events/{e}` | `ApiFn` | Fetch event metadata, hall config, weights, closed tables, and guests. |
| `PUT` | `/events/{e}/guests` | `ApiFn` | Batch upsert validated guests (`ajv`, 1 MB body cap); returns rejected rows. |
| `PATCH` | `/events/{e}/guests/{g}` | `ApiFn` | Patch guest fields, rules, or pins with reference integrity validation. |
| `POST` | `/events/{e}/plans` | `StartSolveFn` | Create plan request record and start `SeatingWorkflow` execution. |
| `GET` | `/events/{e}/plans/{p}` | `ApiFn` | Poll plan status, stage (`Validate` → `Save`), progress %, score, and summary. |
| `GET` | `/events/{e}/plans/{p}/assignments` | `ApiFn` | Fetch full plan & assignments (`[]` when `INFEASIBLE`). |
| `POST` | `/events/{e}/plans/{p}/override` | `ApiFn` | Pin & manually move a guest; immediately re-validates `H1`–`H7`. |
| `GET` | `/public/seat/{token}` | `ApiFn` | `GSI1` lookup returning **only** `{ guestName, tableId, seatIndex, wheelchair }`. |

### Async Solve & Share-Link Sequence

```mermaid
sequenceDiagram
  actor Org as Organizer Browser
  actor Guest as Guest (Private Window)
  participant API as API Gateway
  participant Start as StartSolveFn
  participant SFN as SeatingWorkflow (SFN)
  participant ApiFn as ApiFn
  participant DDB as DynamoDB (VivahaTable)

  Org->>API: POST /events/{e}/plans (full or incremental)
  API->>Start: Invoke
  Start->>DDB: Write PLAN#{p}#REQ (RUNNING)
  Start->>SFN: StartExecution(eventId, planId, mode, seed)
  Start-->>Org: 202 { planId, status: RUNNING }

  loop Every 700 ms until terminal state
    Org->>API: GET /events/{e}/plans/{p}
    API->>ApiFn: Read PLAN#{p} meta
    ApiFn->>DDB: GetItem
    DDB-->>Org: { status, stage, progress, score }
  end

  SFN->>DDB: PersistPlan writes compact PLAN#{p}#ASSIGN (< 300 KB)
  Org->>API: GET /events/{e}/plans/{p}/assignments
  API-->>Org: Full Plan (coloured 3D hall + Seat view)

  Guest->>API: GET /public/seat/{128-bit token}
  API->>ApiFn: Query GSI1 (GSI1PK = TOKEN#{token})
  ApiFn->>DDB: Read guest + latest SUCCEEDED plan
  ApiFn-->>Guest: { guestName, tableId, seatIndex, wheelchair }
```

### DynamoDB Single-Table Keys

| Item | `PK` | `SK` | `GSI1PK` | Notes |
| --- | --- | --- | --- | --- |
| Event metadata | `EVENT#<eventId>` | `META` | — | Hall config, weights, closed tables, config hash |
| Guest record | `EVENT#<eventId>` | `GUEST#<guestId>` | `TOKEN#<shareToken>` | 128-bit random token for public share lookup |
| Plan metadata | `EVENT#<eventId>` | `PLAN#<planId>` | — | Status, stage, progress %, score, infeasible reasons |
| Plan request | `EVENT#<eventId>` | `PLAN#<planId>#REQ` | — | Mode, seed, optional delta & locked guests |
| Assignments | `EVENT#<eventId>` | `PLAN#<planId>#ASSIGN` | — | Compact lossless encoding (`< 300 KB` for 400 guests) |

---

## How the Solver Works

`packages/solver` is pure, deterministic TypeScript (`mulberry32` PRNG; zero `Math.random`, `Date.now`, network, or AWS SDK imports):

```mermaid
flowchart LR
  A["1. Preprocess\nParties (<=10), Tiers P0–P4,\nWarmth/Draught & Scarcity"] --> B["2. Necessary Checks\nSeats, Wheelchair, Cliques,\nPinned Conflicts"]
  B -->|Fail| X["INFEASIBLE\n(with exact reasons)"]
  B -->|Pass| C["3. Regret Insertion\nPinned & wheelchair first,\nthen highest-regret parties"]
  C --> D["4. Simulated Annealing\n55% relocate · 40% swap parties\n5% swap guests (delta utility)"]
  D --> E["5. Hungarian Algorithm\n10×10 seat assignment per table\n(view, aisle, adjacency, WC)"]
  E --> F["6. Validate & Finalize\nRe-check H1–H7, explanations,\nweakest decisions"]
```

- **Priority tiers:** Parties inherit their most vulnerable member's tier: `P0` (age 75+ or medical), `P1` (age 65–74, infant, or pregnant), `P2` (hosts & VIP), `P3` (warmth requested), `P4` (standard).
- **Weights & annealing schedule:** Configured in [config/weights.yaml](config/weights.yaml) (no hard-coded magic numbers in code).
- **Incremental repair (`repair.ts`):** Applies cancellations → zero-move placement → bounded ejection search (budgets `1, 2, 3, 5, 8` up to `maxMoves`) → neighbourhood anneal → stability-weighted full re-solve fallback while keeping `P0` guests locked by default.

### Hard Constraints (`H1`–`H7`)

| Code | Rule | Enforcement |
| --- | --- | --- |
| **H1** | Table capacity never exceeds `10` guests | Construction, annealing, ejection, validator |
| **H2** | Wheelchair users sit only on accessible tables (`T05, T06, T15, T16, T25, T26, T35, T36`) at wheelchair indices (`2, 3` left; `7, 8` right), max 2/table | Preprocessing, construction, Hungarian cost `∞` |
| **H3** | Every `cannotSitWith` pair sits at different tables (e.g., *Ramesh & Suresh Verma*) | Construction, SA move filter, validator |
| **H4** | Every `mustSitWith` pair shares the same table | Party merging, SA move filter, validator |
| **H5** | Every confirmed guest holds exactly 1 seat; no double-booked seats | Bijective seat assignment, validator |
| **H6** | Pinned guests keep their organizer-assigned table (and seat if specified) | Locked placement, repair, validator |
| **H7** | Closed tables receive zero guests | Excluded from available tables, validator |

---

## 3D Banquet Hall, Camera Rig & Quality Presets

### Camera State Machine (`apps/web/src/camera/CameraRig.ts`)

```mermaid
stateDiagram-v2
  [*] --> SIDE
  SIDE --> FLIGHT: SELECT_VIEW / OPEN_TABLE / OPEN_SEAT
  MANDAP --> FLIGHT: SELECT_VIEW / OPEN_TABLE / OPEN_SEAT
  TOP --> FLIGHT: SELECT_VIEW / OPEN_TABLE / OPEN_SEAT
  TABLE --> FLIGHT: SELECT_VIEW / OPEN_SEAT / BACK
  SEAT --> FLIGHT: NEXT_SEAT / PREV_SEAT / NEXT_TABLE / BACK
  FLIGHT --> SIDE: Arrival (dist -> 0)
  FLIGHT --> MANDAP: Arrival
  FLIGHT --> TOP: Arrival
  FLIGHT --> TABLE: Arrival
  FLIGHT --> SEAT: Arrival / pointer snap
  [*] --> SEAT: LOAD_SHARE_LINK (#G0001)
```

### Rendering & Motion Highlights

- **Single-clock render loop:** One `requestAnimationFrame` drives `HallEngine` and `CameraRig` with `dt` clamped to **`50 ms`** (`0.05 s`). Telemetry emits to React at **`<= 10 Hz`**, hover raycasting is skipped during `FLIGHT`/drag and coalesced to `<= 1/frame`.
- **Smooth orientation & flights:** Pure quaternion slerp (shortest arc across `±π`, zero Euler flip) with centripetal Catmull-Rom swoops and C1 velocity-preserving interruptions; `0.15 s` cut under `prefers-reduced-motion`.
- **Calibrated warm 2700 K look (`config/hall.config.yaml` → `appearance:`):** Single ACES Filmic + sRGB `OutputPass` (`RenderPass → Bloom → Vignette → OutputPass → AA`), linear floor reflector (double tonemapping removed, skipped while camera moves fast), `fogDensity: 0.0035`, `bloomThreshold: 0.98`, draped superellipse chairs (`0.92 m` top, below `1.20 m` eye height; `±1` adjacent backs clip inside `0.8 m`), elevated matte crimson carpet (`y = 0.012 m`, `polygonOffset`, `roughness: 0.85`, antique-gold trims), and blob contact shadows under tables, chairs, and stage.
- **Home WebGL budget:** Capped at **`<= 2` live WebGL2 contexts** simultaneously (down from 7) with poster fallback while booting, `IntersectionObserver` lazy mounting & visibility pause, Lenis smooth scrolling on non-touch desktops, and Amendment 1 motion moves (`M1` logo cutout intro, `M2` letter-grid headlines, `M3` mask wipes, `M4` scroll-linked camera, `M5` colour/shadow hover).

### Quality Presets (`apps/web/src/engine/quality.ts`)

| Preset | Pixel Ratio Cap | Bloom | Floor Reflector | Flower Density | Fairy Lights | Place Settings | AA | Texture Size |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **High** | `2.0` *(real DPR capped at `1.5`)* | On | On (half-res) | `100%` | `1,200` | All `400` | SMAA | `2048` |
| **Medium** | `1.5` | On | Off | `60%` | `600` | All `400` | FXAA | `1024` |
| **Low** | `1.0` | Off | Off | `30%` | `200` | Near `12 m` | None | `512` |

Adaptive resolution drops pixel ratio by `0.1` (down to `0.7`) after 2 s below `55 fps` and steps back up after 5 s at `>= 58 fps`.

---

## Project Structure

```text
VIVAHA/
├── amplify.yml                  # Amplify monorepo build spec & SPA rewrite notes
├── DESIGN.md                    # Design system tokens, layout rules & Amendment 1 motion
├── config/
│   ├── hall.config.yaml         # Hall dimensions, tables, heaters, doors, occluders, appearance
│   └── weights.yaml             # Solver weights, stability penalties & annealing schedule
├── data/
│   ├── demo-guests.csv          # 400-guest planted-solution demo dataset
│   ├── demo-event.json          # Pre-parsed event payload
│   ├── manual-plan.json         # Fixed "by hand" comparison fixture for Home section
│   └── deltas/                  # late-01..late-04.json & infeasible-01.json
├── apps/web/                    # React 18 + Vite + TypeScript + Tailwind + Three.js + Lenis
│   ├── public/textures/         # Self-made carpet.png, hero-fallback.png, view-*.png
│   └── src/
│       ├── api/                 # Typed REST client (AWS polling) + Web Worker mock client
│       ├── camera/              # Pure CameraRig, flight (Catmull-Rom + slerp), lookController
│       ├── engine/              # HallEngine, hall shell/chairs/mandap/lights, overlays, picking
│       ├── state/               # Zustand store, actions, strict CSV importer
│       ├── styles/              # tokens.css & tailwind.css (no raw hex in components)
│       └── ui/                  # Home page, motion/ (M1–M4), OrganizerWorkspace, SeatHud, GuestSharePage
├── packages/
│   ├── shared/                  # Pure config parser (ajv), layout, warmth, viewScore, math, types
│   └── solver/                  # Pure deterministic solver, Hungarian, repair, diagnose, bench
├── backend/                     # AWS SAM backend (Node 20, arm64, pre-bundled esbuild dist)
│   ├── template.yaml            # VivahaTable, HttpApi, 8 Lambdas, SeatingWorkflow (Standard)
│   ├── statemachine/            # seating.asl.yaml (12-state Step Functions definition)
│   ├── functions/               # 8 Lambda entry points
│   ├── src/                     # DynamoDB single-table repo, compact plan encoder, ajv schemas
│   └── scripts/build.mjs        # Bundles all 8 Lambdas into backend/dist/*/index.mjs
└── docs/                        # PRD.md, WRITEUP.md, ASSETS.md, DEMO_REHEARSAL.md, architecture.png
```

---

## Quick Start (Local Mock Mode)

**Prerequisites:** Node.js `20+`, npm (`AWS CLI` + `SAM CLI` only required for cloud deployment).

```bash
git clone https://github.com/adityarajgupta154/VIVAHA-3D.git
cd VIVAHA-3D
npm ci
npm run dev
```

- **Home page:** `http://localhost:5173/`
- **Organizer workspace:** `http://localhost:5173/?workspace=1`

When `VITE_USE_MOCK` is not `false` (or `VITE_API_URL` is blank), the app executes `@vivaha/solver` inside a local **Web Worker** with in-memory data so every feature works offline without AWS credentials.

---

## AWS Deployment Steps

1. **Bundle and deploy the backend (`vivaha-dev`, `ap-south-1`):**

   ```bash
   aws login   # or: aws configure
   npm run build -w @vivaha/backend
   sam deploy --template-file backend/template.yaml \
     --stack-name vivaha-dev \
     --region ap-south-1 \
     --capabilities CAPABILITY_IAM \
     --resolve-s3
   ```

   Record the `ApiUrl` output from CloudFormation.

2. **Deploy the frontend on AWS Amplify Hosting:**
   - Connect `main` branch of your GitHub repository.
   - Add these environment variables:
     - `AMPLIFY_MONOREPO_APP_ROOT=apps/web`
     - `VITE_API_URL=<ApiUrl from sam deploy>`
     - `VITE_USE_MOCK=false`
   - The root `npm run build` script runs `npm ci` safely if Amplify restores an incomplete cache, builds `@vivaha/web`, and copies `apps/web/dist` → `./dist`.
   - Ensure the SPA rewrite rule (`Type 200`) redirects extensionless routes to `/index.html` while excluding static assets (`css`, `js`, `mjs`, `json`, `png`, `svg`, `glb`, `gltf`, `hdr`, `ktx2`, `wasm`, `bin`, `webp`).

3. **Lock CORS to your live Amplify origin:**

   ```bash
   sam deploy --template-file backend/template.yaml \
     --stack-name vivaha-dev \
     --region ap-south-1 \
     --capabilities CAPABILITY_IAM \
     --resolve-s3 \
     --parameter-overrides FrontendOrigin=https://<your-app>.amplifyapp.com
   ```

---

## Demo Data & Scenario Deltas

Regenerate deterministically anytime with `npm run gen:data`:

| File | Description | Expected Result |
| --- | --- | --- |
| [data/demo-guests.csv](data/demo-guests.csv) | 400 guests (~150 parties): `376` confirmed, `24` pending; `100` each Family / Relatives / Friends / VIP; `P0` 14, `P1` 22, `P2` 40, `P3` 104, `P4` 220; `8` wheelchair users; `6` `cannotSitWith` pairs; `3` `mustSitWith` pairs; `4` pinned seats; `100` warm seats vs `180` warm requests | `SUCCEEDED`, 0 hard violations |
| `data/deltas/late-01.json` | Mehta family of 6 (with Nani, age 82, tier `P0`) | `<= 3` moved, `0` P0 moved, Mehta seated together at warm table |
| `data/deltas/late-02.json` | Two warm-table cancellations | Surfaces unmet `P0`/`P1` upgrade suggestions |
| `data/deltas/late-03.json` | Standard party of 4 | `0` moves |
| `data/deltas/late-04.json` | All 24 pending guests confirm (`400/400` full hall) | Feasible full-capacity assignment |
| `data/deltas/infeasible-01.json` | 30 extra confirmed guests (`410` total) | `INFEASIBLE` naming `seats` (no fake plan drawn) |

---

## Tests, Performance & Benchmarks

Run the full verification suite:

```bash
npm run typecheck
npm run lint
npm test -- --no-file-parallelism
npm run build -w apps/web
npm run solve:demo
npm run bench:solver
```

### Verified Measurements

| Check | Result | Target / Budget |
| --- | --- | --- |
| TypeScript strict (`@vivaha/web`, `shared`, `solver`, `backend`) | **0 errors** | 0 errors, no `any` |
| ESLint | **0 errors** | 0 errors |
| Vitest suite (`T-SOLVE-01..09`, 100-instance property tests, PRD 6.10 vectors, backend workflow, UI/motion/P2/P4/P5 tests) | **38 / 38 files · 154 / 154 tests passed** | All green |
| Solver benchmark (`10` seeds, `400` guests) | **median `334.8 ms` · p95 `397.3 ms`** | `<= 8,000 ms` |
| Draw calls (High / Low) | **`89` / `89`** | `<= 250` / `<= 150` |
| Triangles (High / Low) | **`593,496` / `459,252`** | `<= 1,500,000` / `<= 500,000` |
| Low-preset flight `maxStepMs` (`T-27`) | **`0.376 ms`** | `< 50 ms` |
| Production JS bundle (`apps/web/dist`) | `397.84 kB` gzip (`index.css` `8.31 kB` gzip) | `<= 15 MB` total gz |
| Live Amplify production URL | **`HTTP 200 OK`** ([vivaha-3d.amplify.app](https://vivaha-3d.amplify.app)) | Public, no login |

---

## Documentation

- [docs/WRITEUP.md](docs/WRITEUP.md) — Hackathon submission writeup (`472` words)
- [docs/DEMO_REHEARSAL.md](docs/DEMO_REHEARSAL.md) — Timed 2:55 demo video script (Step Functions segment `2:10–2:40`)
- [docs/ASSETS.md](docs/ASSETS.md) — Complete asset & licence register
- [docs/FINAL_AUDIT.md](docs/FINAL_AUDIT.md) — Read-only pre-polish audit log
- [DESIGN.md](DESIGN.md) — Typography, tokens, layouts & Amendment 1 motion specification
- [docs/PRD.md](docs/PRD.md) — Full Product Requirements Document & frozen contracts

---

## Credits & Licences

- **Three.js** (`0.187.0`, MIT) powers the WebGL2 3D hall; **Lenis** (MIT) provides smooth inertial scrolling synced with the scroll-linked camera.
- Camera rig, raycast proxy picking, store slice, and quality-preset architecture patterns were studied from **`stadium-seat-view`** (MIT licence notice preserved — **zero** ODbL venue data copied).
- Typography: **Young Serif** and **Hanken Grotesk** via Google Fonts (SIL Open Font License 1.1).
- All shipped textures and captures (`apps/web/public/textures/carpet.png`, `hero-fallback.png`, `view-*.png`) and `docs/architecture.png` are **self-made**; zero external CC-BY assets are bundled in v1. See [docs/ASSETS.md](docs/ASSETS.md) for full details.
- `docs/reference/reference.png` was used strictly as an internal design reference and is never shipped in the production build.
