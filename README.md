# VIVAHA 3D

**Every guest matters. Every seat has a purpose.**

VIVAHA 3D is a winter wedding seating planner for 400 guests across 40 banquet tables, combining a deterministic AWS Step Functions and Lambda solver with an interactive Three.js 3D hall. Organizers keep vulnerable elders away from door draughts, reserve wheelchair spaces, enforce must-sit and cannot-sit rules, absorb late RSVPs with minimal disruption, and inspect every chair's first-person sightline to the mandap before sending read-only guest share links.

Built for **Winter Hacks 2026** (WeMakeDevs × AWS Builder Center). Submission writeup: [docs/WRITEUP.md](docs/WRITEUP.md). Demo rehearsal guide: [docs/DEMO_REHEARSAL.md](docs/DEMO_REHEARSAL.md).

---

## The Five Views

| Mandap View | Guest (Seat) View | Side Angle View |
| --- | --- | --- |
| ![Mandap View](apps/web/public/textures/view-mandap.png) | ![Guest View](apps/web/public/textures/view-guest.png) | ![Side Angle View](apps/web/public/textures/view-side.png) |

| Top View (Seating Plan) | Table View |
| --- | --- |
| ![Top View](apps/web/public/textures/view-top.png) | ![Table View](apps/web/public/textures/view-table.png) |

---

## AWS Architecture

![VIVAHA 3D AWS Architecture](docs/architecture.png)

- **AWS Amplify Hosting:** Builds `apps/web` from `main` via [amplify.yml](amplify.yml) and serves the React + Three.js application over HTTPS.
- **Amazon API Gateway (HTTP API):** Exposes the throttled REST endpoints with CORS configured for the frontend origin.
- **AWS Lambda (8 Node.js 20 `arm64` functions bundled with esbuild):** `ApiFn` and `StartSolveFn` serve HTTP routes; `ValidateInputFn`, `ComputeSeatScoresFn`, `SolveFn`, `RepairFn`, `CheckConstraintsFn`, and `PersistPlanFn` execute workflow steps using `@vivaha/shared` and `@vivaha/solver`.
- **AWS Step Functions (Standard — `SeatingWorkflow`):** Orchestrates `ValidateInput → ComputeSeatScores → FullSolve / IncrementalRepair → CheckConstraints → PersistPlan`, retrying invalid attempts up to 3 reseeds before marking `INFEASIBLE` or `FAILED` ([seating.asl.yaml](backend/statemachine/seating.asl.yaml)).
- **Amazon DynamoDB:** Single-table design (`vivaha`) with `PK`/`SK` items for events, guests, plan requests, compact assignments (`< 300 KB`), cached seat scores, and `GSI1` (`TOKEN#<token>`) for read-only guest links.

---

## Quick Start (Local Mock Mode)

Prerequisites: **Node 20+**, **npm** (`AWS SAM CLI` and `Docker` optional for backend deployment and `sam local`).

```bash
npm i
npm run dev
```

When `VITE_USE_MOCK` is not set to `false` (or `VITE_API_URL` is blank), the browser runs `@vivaha/solver` directly in a Web Worker with in-memory state so every planning, winter-overlay, seat-view, and late-RSVP flow works locally without AWS credentials.

---

## AWS Deployment Steps

1. Configure your AWS CLI profile (`aws configure`) and deploy the SAM stack (`backend/template.yaml`):

   ```bash
   cd backend
   sam build
   sam deploy --guided
   ```

   Use stack name `vivaha-dev` and record the `ApiUrl` output (and set `FrontendOrigin` to match your Amplify URL).

2. Connect this repository in **AWS Amplify Hosting** (branch `main`, [amplify.yml](amplify.yml)) with:
   - `AMPLIFY_MONOREPO_APP_ROOT=apps/web`
   - `VITE_API_URL=<ApiUrl from sam deploy>`
   - `VITE_USE_MOCK=false`
3. Ensure the Amplify SPA rewrite rule (Type `200`) redirects paths without file extensions to `/index.html` while excluding `css`, `js`, `mjs`, `json`, `png`, `svg`, `glb`, `gltf`, `hdr`, `ktx2`, `wasm`, `bin`, and `webp`.

---

## How the Solver Works

`packages/solver` is pure, deterministic TypeScript (`mulberry32` PRNG; zero `Math.random`, `Date.now`, or AWS SDK imports):

1. **Preprocess & Scarcity:** Groups guests into parties (`<= 10`), assigns each party its most vulnerable tier (`P0` age 75+ or medical, `P1` age 65–74 / infant / pregnant, `P2` hosts & VIP, `P3` warmth requested, `P4` standard), computes per-table warmth and draught from `config/hall.config.yaml`, and reports warm supply vs. warm demand.
2. **Necessary-Condition Checks:** Rejects impossible inputs up front (`INFEASIBLE` with plain reasons — never returns a fake plan).
3. **Regret Insertion Construction:** Places pinned and wheelchair parties first, then inserts highest-regret parties.
4. **Simulated Annealing:** Runs incremental delta-utility moves (55% relocate, 40% swap parties, 5% swap equal-size guests) over configurable temperature and restart schedules (`config/weights.yaml`).
5. **Hungarian Seat Assignment:** Assigns seats `0..9` within each table via a 10×10 cost matrix balancing sightlines (`viewScore`), wheelchair seat indices, couple/caregiver adjacency, aisle side preference for `P0`, and avoiding back-turned `P0` seats.
6. **Incremental Repair:** On a late RSVP, applies cancellations, zero-move placement, bounded ejection searches (budgets `1, 2, 3, 5, 8`), neighbourhood annealing, or stability-weighted full re-solve while locking `P0` guests by default.

### Hard Constraints (`H1`–`H7`)

- **H1:** Table load never exceeds 10 guests.
- **H2:** Wheelchair users sit only at accessible tables (`T05, T06, T15, T16, T25, T26, T35, T36`) on wheelchair seat indices (`2, 3` left; `7, 8` right), max 2 per table.
- **H3:** Every `cannotSitWith` pair (e.g., Ramesh & Suresh Verma) is at different tables.
- **H4:** Every `mustSitWith` pair (e.g., caregiver and elder) shares a table.
- **H5:** Every confirmed guest holds exactly one seat; no seat holds two guests.
- **H6:** Pinned guests keep their organizer-assigned table and seat.
- **H7:** Closed tables receive zero guests.

---

## Demo Data and Deltas

Generated deterministically via a planted hidden valid solution (`npm run gen:data`):

- [data/demo-guests.csv](data/demo-guests.csv): 400 guests in ~150 parties (`376` confirmed, `24` pending; `100` each of Family, Relatives, Friends, VIP; `P0` 14, `P1` 22, `P2` 40, `P3` 104, `P4` 220; `8` wheelchair users; `6` `cannotSitWith` pairs; `3` `mustSitWith` pairs; `4` pinned seats). Only `100` warm seats (`>= 0.6`) are available against `180` warm requests.
- `data/deltas/late-01.json`: Mehta family of 6 (with Nani, age 82, tier `P0`) — tests minimal disruption (`<= 3` moved, `0` P0 moved).
- `data/deltas/late-02.json`: Two warm-table cancellations — produces unmet `P0`/`P1` upgrade suggestions.
- `data/deltas/late-03.json`: Standard party of 4 — `0` moves.
- `data/deltas/late-04.json`: Stress test with all 24 pending guests confirming (`400/400` seats).
- `data/deltas/infeasible-01.json`: 30 extra confirmed guests (`410` total) — returns `INFEASIBLE` naming `seats`.

---

## Tests & Benchmarks

```bash
npm run typecheck
npm test
npm run solve:demo
npm run bench:solver
```

- Covers geometry & camera test vectors (`packages/shared`, `apps/web/tests/camera.test.ts`), the solver acceptance suite `T-SOLVE-01`–`T-SOLVE-09` including a 100-instance safety property test (`packages/solver/tests/t-solve.test.ts`), backend contract/workflow tests (`backend/tests/`), and UI/performance/accessibility tests (`apps/web/tests/`).

---

## Credits & Licences

- **Three.js** (`0.187.0`, MIT) powers the 3D scene; architectural inspiration and camera/picking/store/preset patterns were studied from **`stadium-seat-view`** (MIT, `github.com`, open-source architectural inspiration only — zero ODbL venue files were copied).
- All textures and captures currently shipped in `apps/web/public/textures/` (`carpet.png`, `hero-fallback.png`, `view-*.png`) are self-made; no external CC-BY assets are bundled in the repository. See [docs/ASSETS.md](docs/ASSETS.md) for full details and Tier B CC0/CC-BY candidate credits.
- `docs/reference/reference.png` served strictly as an internal visual guide and is not shipped in the built application.
