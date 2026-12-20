# VIVAHA 3D — Final Read-Only Audit

Audit timestamp: **2026-12-20 15:10 IST** (Winter Hacks 2026 deadline: **Dec 20, midnight IST**; target submission **by 22:00 IST**).
Scope: Read-only inspection + commands run against the current working tree (`0` commits yet on local `main`; `839` uncommitted paths via `git status --short`). No source file was changed; only this file (`docs/FINAL_AUDIT.md`) was created.

---

## 1. Requirements Status (PRD 4.3 & PRD 12.2)

### PRD 4.3 (`FR-01` to `FR-19`)

| ID | Priority | Status | Evidence (file path / line / command) |
| --- | --- | --- | --- |
| `FR-01` | P0 | **done** | `config/hall.config.yaml` parsed via `packages/shared/src/config.ts:149` and consumed by `HallEngine`, `buildTables`, `warmth`, `viewScore`; verified by `packages/shared/tests/shared.test.ts:34-59` and `apps/web/tests/buildHall.test.ts` (pass). |
| `FR-02` | P0 | **done** | CSV import (`apps/web/src/state/csvImport.ts:145-149`), search/filters (`apps/web/src/ui/GuestsTab.tsx:194-240`), add/edit/delete (`apps/web/src/state/actions.ts:68-94`); verified by `apps/web/tests/storeAndPanels.test.ts` (5/5 pass). Note: visual truncation on filter selects & `"Edit"` header (see Section 8). |
| `FR-03` | P0 | **done** | Rules UI (`apps/web/src/ui/RulesTab.tsx`), symmetric store actions (`apps/web/src/state/actions.ts:96-115`), solver H2–H6 (`packages/solver/src/preprocess.ts`, `construct.ts`, `repairEjection.ts`); verified by `packages/solver/tests/t-solve.test.ts` and `repair.test.ts` (pass). |
| `FR-04` | P0 | **partly** (mock done, AWS **needs-human**) | Workflow, Lambdas, and polling client exist (`backend/template.yaml`, `backend/statemachine/seating.asl.yaml`, `apps/web/src/api/client.ts:14`), mock solve passes (`apps/web/tests/mockApiAndUi.test.ts`). No deployed stack output or live `ApiUrl` exists in the repo, so live AWS Step Functions execution is **needs-human**. |
| `FR-05` | P0 | **done** | Necessary checks + `diagnose()` (`packages/solver/src/necessaryChecks.ts`, `diagnose.ts`), `infeasible-01` branch (`backend/tests/workflow.test.ts`), `INFEASIBLE` toast (`apps/web/src/api/solveRunner.ts:200-209`), no plan rendered (`apps/web/src/ui/OrganizerWorkspace.tsx:78`). |
| `FR-06` | P0 | **done** (code/tests; live look **needs-human**) | Five views & transitions `<= 1.2 s` (`apps/web/src/camera/CameraRig.ts:61-97`, `presets.ts`, `ViewPills.tsx:16-26`); `camera.test.ts` (7/7) and `pickingAndStore.test.ts` (4/4) pass. |
| `FR-07` | P0 | **partly** ((a)–(d) done, (e) **needs-human**) | Seat view gaze/controls/HUD/minimap (`apps/web/src/ui/SeatHud.tsx`, `camera/lookController.ts`); `seatView.test.ts` (6/6) and `shared.test.ts` pass. PRD 6.10 (e) (`>= 30 fps` on mid-range phone Low preset) is **needs-human**. |
| `FR-08` | P0 | **done** | Top view zone discs, labels `T01`–`T40`, 8 accessible icons, data-driven `LegendCard` (`apps/web/src/engine/hall/buildFurnishings.ts:203-209`, `ui/LegendCard.tsx`); `planRendering.test.ts` (4/4) passes. Note: static `view-top.png` asset is stale/fogged (Section 8). |
| `FR-09` | P0 | **done** | Table view orbit + placard + `TableCard` (`apps/web/src/ui/TableCard.tsx`, `engine/hall/centrepiecesAndPlacards.ts`); `pickingAndStore.test.ts` & `buildFurnishings.test.ts` pass. |
| `FR-10` | P0 | **done** (mock/unit; AWS **needs-human**) | `LateRsvpDialog.tsx`, `repair()` (`packages/solver/src/repair.ts`, `applyDelta.ts`), moved gold glow (`movedGlow.ts`), toast (`solveRunner.ts:218-225`); `repair.test.ts` (8/8) and `t-solve.test.ts` (`T-SOLVE-06`) pass. Note: `upgradeSuggestions` computed by `repair.ts` are not rendered in `LateRsvpDialog`. |
| `FR-11` | P1 | **done** (code/tests; live visual **needs-human**) | `winterOverlay.ts`, `WinterKey`, `W` shortcut, 12 heaters; `winterOverlay.test.ts` (4/4) passes. |
| `FR-12` | P1 | **done** | `conflictRings.ts`, `HallEngine.focusWarning` (`apps/web/src/engine/HallEngine.ts:237`), Plan tab warnings; `overlaysAndFocus.test.ts` (4/4) passes. |
| `FR-13` | P1 | **partly** (AWS **needs-human**) | 128-bit tokens (`backend/src/repo.ts:50`), `GSI1` lookup (`backend/src/handlers/api.ts:60-86`), `ShareSeatDialog.tsx`, `GuestSharePage.tsx`; `shareAndQr.test.ts` (3/3) passes. **Gap:** `ShareSeatDialog.tsx:50` falls back to `activeEntry.guest.id` when `shareToken` is absent (pre-synced demo guests); mock mode cannot resolve across private/new tabs. |
| `FR-14` | P1 | **partly** | `vivahaActions.moveGuestManual` (`apps/web/src/state/actions.ts:179`), backend `POST /override` persists `pinned` (`backend/src/handlers/api.ts:175-211`), tested in `storeAndPanels.test.ts` and `mockApiAndUi.test.ts`. **Gap:** grep across `apps/web/src/ui/*.tsx` shows **no UI control calls `moveGuestManual`**. |
| `FR-15` | P1 | **done** | View quality badge (`SeatHud.tsx:129-136`) and Top-view cone (`viewCone.ts`); `seatView.test.ts` and `overlaysAndFocus.test.ts` pass. |
| `FR-16` | P2 | **missing** | No scenario-compare module found (cut item 1, PRD 13.3). |
| `FR-17` | P2 | **missing** | No plan CSV/PDF export module found (cut item 1, PRD 13.3). |
| `FR-18` | P2 | **missing** | No panorama sweep (`SeatHud.tsx:185`: `"no Panorama"`, cut item 1, PRD 13.3). |
| `FR-19` | P2 | **missing** | No `DeviceOrientationEvent`/gyroscope handler found (cut item 1, PRD 13.3). |

### PRD 12.2 Acceptance Matrix (`FR-01` to `FR-15`)

| Req | Status | Evidence |
| --- | --- | --- |
| `FR-01` | **done** | `shared.test.ts:46-59` + `buildHall.test.ts` read `hall.config.yaml` directly; no hardcoded table coordinates. |
| `FR-02` | **done** | `storeAndPanels.test.ts` imports all 400 rows of `data/demo-guests.csv` and reports row numbers + reasons for duplicate/bad-category/blank-age/fractional-age/dangling-ref rows. |
| `FR-03` | **done** | `t-solve.test.ts` (`T-SOLVE-04`), `repair.test.ts` (cross-group `mustSitWith` & asymmetric `cannotSitWith`). |
| `FR-04` | **partly / needs-human** | Mock: passes in `mockApiAndUi.test.ts` (`< 10 s`). Live Step Functions AWS execution: **needs-human**. |
| `FR-05` | **done** | `t-solve.test.ts` (`T-SOLVE-08`), `mockApiAndUi.test.ts`, `workflow.test.ts`. |
| `FR-06` | **done / needs-human** | Unit/rig pass (`camera.test.ts`, `pickingAndStore.test.ts`); visual pose review on live browser **needs-human**. |
| `FR-07` | **partly / needs-human** | (a)–(d) pass (`shared.test.ts`, `camera.test.ts`, `seatView.test.ts`); (e) phone `>= 30 fps` **needs-human**. |
| `FR-08` | **done** | `planRendering.test.ts` (40 discs, `T01`–`T40`, 8 accessible icons, data-bound `LegendCard`). |
| `FR-09` | **done** | `pickingAndStore.test.ts` + `TableCard.tsx` (`Table N`, capacity, 4 guests + expand, Accessible badge). |
| `FR-10` | **done** | `t-solve.test.ts` (`T-SOLVE-06`), `repair.test.ts` (8/8), `mockApiAndUi.test.ts` (`late-01` `<= 3` moved, `0` P0 moved, Mehta at warm table, gold glow). |
| `FR-11` | **done / needs-human** | `winterOverlay.test.ts` (4/4); live decal cross-fade visual check **needs-human**. |
| `FR-12` | **done** | `overlaysAndFocus.test.ts` (4/4). |
| `FR-13` | **partly / needs-human** | Backend/unit tests pass (`shareAndQr.test.ts`); private-window end-to-end against live AWS + `ShareSeatDialog.tsx:50` `guest.id` fallback before sync are **needs-human / partly**. |
| `FR-14` | **missing** (in UI) | Logic & API exist (`actions.ts:179`, `api.ts:175`), tested in unit/mock tests, but no UI element triggers manual drag/seat-move. |
| `FR-15` | **done** | `seatView.test.ts` + `overlaysAndFocus.test.ts`. |

---

## 2. Tests, Benchmark & Build Output

Commands executed on **2026-12-20** (all exit `0`):

```text
npm run typecheck
  @vivaha/web     tsc --noEmit  -> 0 errors
  @vivaha/shared  tsc --noEmit  -> 0 errors
  @vivaha/solver  tsc --noEmit  -> 0 errors
  @vivaha/backend tsc --noEmit  -> 0 errors

npm test -- --no-file-parallelism
  Test Files  34 passed (34)
       Tests  133 passed (133)
    Duration  42.38s (transform 1.63s, setup 0ms, collect 17.49s, tests 9.65s)

npm run bench:solver
  seed= 1 status=SUCCEEDED score=11710.53 hash=9a31c740 time=449.3ms
  seed= 2 status=SUCCEEDED score=11685.10 hash=bd30af69 time=346.6ms
  seed= 3 status=SUCCEEDED score=11686.44 hash=85a76c70 time=350.2ms
  seed= 4 status=SUCCEEDED score=11680.87 hash=e0edd13f time=331.6ms
  seed= 5 status=SUCCEEDED score=11694.40 hash=66d9ffbb time=338.0ms
  seed= 6 status=SUCCEEDED score=11691.85 hash=2d526fa2 time=336.5ms
  seed= 7 status=SUCCEEDED score=11694.11 hash=8660fd5b time=327.9ms
  seed= 8 status=SUCCEEDED score=11697.88 hash=7514efde time=364.0ms
  seed= 9 status=SUCCEEDED score=11681.80 hash=29f44358 time=309.3ms
  seed=10 status=SUCCEEDED score=11687.35 hash=7ecf1838 time=329.4ms
  bench:solver runs=10 median=337.3ms (0.337s) p95=449.3ms (0.449s)

npm run build -w apps/web
  ✓ 304 modules transformed.
  dist/index.html                            0.70 kB │ gzip:   0.39 kB
  dist/assets/solver.worker-DpMor-Pu.js    172.04 kB
  dist/assets/index-Dcyizp6V.css            36.64 kB │ gzip:   7.89 kB
  dist/assets/index-Bw8jnFje.js          1,366.80 kB │ gzip: 379.71 kB
  ✓ built in 11.46s
```

### `T-SOLVE-01` to `T-SOLVE-09` (`packages/solver/tests/t-solve.test.ts` — 9/9 pass, `1794ms`)

| Test | Status | Evidence |
| --- | --- | --- |
| `T-SOLVE-01` | **pass** | Demo set (376 confirmed): `SUCCEEDED`, 0 violations, 376 assigned (`t-solve.test.ts:96`). |
| `T-SOLVE-02` | **pass** | All 8 wheelchair users on accessible tables & wheelchair indices (`t-solve.test.ts:106`). |
| `T-SOLVE-03` | **pass** | `>= 95%` of P0 guests at tables with warmth `>= 0.6` (`t-solve.test.ts:117`). |
| `T-SOLVE-04` | **pass** | Two uncles at different tables, `>= 3` pitches apart when feasible (`t-solve.test.ts:123`). |
| `T-SOLVE-05` | **pass** | Demand 180 vs warm supply; all P0 & P1 warm; scarcity report counts valid (`t-solve.test.ts:132`). |
| `T-SOLVE-06` | **pass** | Late party of 6: `<= 8` moved, `0` P0 moved, `< 5 s` (`t-solve.test.ts:140`). |
| `T-SOLVE-07` | **pass** | Same seed -> identical plan hash (`t-solve.test.ts:159`, `1139ms`). |
| `T-SOLVE-08` | **pass** | 410 guests -> `INFEASIBLE` with reason `seats` (`t-solve.test.ts:167`). |
| `T-SOLVE-09` | **pass** | 100 random instances: `SUCCEEDED` implies 0 hard violations (`t-solve.test.ts:190`, `632ms`). |

### PRD 6.10 Test Vectors (`packages/shared/tests/shared.test.ts` — 8/8 pass, `7ms`)

| Vector | Status | Evidence |
| --- | --- | --- |
| `T05-S00` | **pass** | `shared.test.ts:72` |
| `T05-S05` | **pass** | `shared.test.ts:98` |
| `T06-S00` | **pass** | `shared.test.ts:118` |
| `T40-S00` | **pass** | `shared.test.ts:127` |

*(Note: also passed `T-SOLVE-09` duplicate check inside `packages/solver/tests/solve.test.ts`.)*

---

## 3. AWS Evidence (PRD 2.3, 8.1, 8.2)

- **`backend/template.yaml` (verified):**
  - **8 Lambdas (Node 20, `arm64`, esbuild):** `ApiFn` (512 MB, 10 s, `/{proxy+}`), `StartSolveFn` (256 MB, 10 s, `POST /events/{e}/plans`), `ValidateInputFn` (256 MB, 10 s), `ComputeSeatScoresFn` (512 MB, 30 s), `SolveFn` (1769 MB, 60 s), `RepairFn` (1769 MB, 30 s), `CheckConstraintsFn` (512 MB, 10 s), `PersistPlanFn` (512 MB, 15 s).
  - **State Machine:** `SeatingWorkflow`, `Type: STANDARD` (`backend/template.yaml:233-236`), `DefinitionUri: statemachine/seating.asl.yaml`.
  - **ASL states (`backend/statemachine/seating.asl.yaml`):** All 12 states match PRD 8.4 verbatim (`ValidateInput`, `IsInputValid`, `ComputeSeatScores`, `SelectMode`, `FullSolve`, `IncrementalRepair`, `CheckConstraints`, `IsFeasible`, `Reseed`, `PersistPlan`, `MarkInfeasible`, `MarkFailed`).
  - **DynamoDB:** `VivahaTable`, `PAY_PER_REQUEST`, `PK`/`SK` + `GSI1` (`GSI1PK`, projection `ALL`).
  - **HTTP API:** `HttpApi` with `CorsConfiguration.AllowOrigins: [!Ref FrontendOrigin]` and throttling (`50` burst / `25` rate in template).
  - **Outputs declared:** `ApiUrl`, `StateMachineArn`, `TableName` (lines `254-259`).
- **`amplify.yml`:** Exists at repo root (`appRoot: apps/web`, `baseDirectory: dist`, cache `../../node_modules/**/*`, SPA rewrite regex documented in comment).
- **Deployed stack output / live URL:** **NONE FOUND.** No `samconfig.toml`, no `.env`, and no real `execute-api` or `amplifyapp.com` URL appear anywhere in the repo (only placeholder strings in unit tests). Therefore no `curl` check against a live URL could be executed.
- **Only you (human) can confirm:** `aws configure`, `sam build && sam deploy --guided` (`vivaha-dev`), Amplify Hosting app creation + env vars (`AMPLIFY_MONOREPO_APP_ROOT=apps/web`, `VITE_API_URL`, `VITE_USE_MOCK=false`) + active SPA rewrite rule in console, real Step Functions execution graphs (`late-01`, `infeasible-01`), and CloudWatch logs.

---

## 4. Code Health (PRD 11.1)

| Check | Result | Evidence |
| --- | --- | --- |
| Source files `> 400` lines | **NONE** | Max src file: `apps/web/src/engine/HallEngine.ts` (`399` lines). |
| Test files `> 400` lines | **1 file** | `backend/tests/workflow.test.ts` (`477` lines — test only). |
| Uses of `any` (`ts`/`tsx`) | **NONE** | Scanned all `.ts`/`.tsx` excluding `node_modules`/`dist`/`.agent`/`.archify`. |
| `export default` in `packages/*/src` | **NONE** | Zero hits. |
| `Math.random` / `Date.now` in `packages/solver` & `packages/shared` | **NONE** | Zero hits. |
| `TODO` / `FIXME` / `HACK` / `XXX` | **NONE** | Zero hits outside `docs/PRD.md`. |
| Uncommitted / git state | **WARN** | `git log --all` shows **0 commits** on local `main`; `839` paths in `git status --short`. |
| Dev runtime console errors | **TIMEOUT** | Live headless Chrome probe (`live-audit.mjs`) on `http://localhost:5173/` **timed out at `15,000 ms` inside `Runtime.evaluate`** (consistent with `HomePage` sync `solve()` + 7 WebGL2 contexts). Dev server itself responds `HTTP 200` on `http://localhost:5173/`. |

### Dependencies not explicitly named in PRD 9.1

| Package | Workspace | Reason added |
| --- | --- | --- |
| `@eslint/js`, `eslint`, `typescript-eslint` | root `devDependencies` | ESLint linting configured in `T-00` (`PRD 11.3`). |
| `@types/react`, `@types/react-dom`, `@types/three` | `apps/web` `devDependencies` | TypeScript strict-mode type declarations for React 18 & pinned `three@0.187.0`. |
| `@vitejs/plugin-react` | `apps/web` `devDependencies` | React JSX transform / Fast Refresh for Vite. |
| `autoprefixer`, `postcss` | `apps/web` `devDependencies` | Standard Tailwind CSS v3 PostCSS build pipeline. |

*(Runtime deps match PRD 9.1 exactly: `react`, `react-dom`, `three@0.187.0`, `zustand`, `ajv`, `esbuild`, `vitest`, `typescript`, `vite`, `tailwindcss`.)*

---

## 5. Security (PRD 8.9)

- **Secrets/keys/tokens scan (working tree):** **NONE** found across code and docs (`AKIA`/`ASIA`/private keys/`ghp_`/`Bearer`/AWS secret keys). Only `.env` file present is `apps/web/.env.example`.
- **Git history scan:** `git log --all` is empty (`0` commits exist locally), so no historical leaked secret exists in local git history.
- **Hard-coded ARNs / URLs:**
  - `apps/web/tests/httpClient.test.ts:36`: placeholder `'https://example-id.execute-api.ap-south-1.amazonaws.com/'`.
  - `apps/web/tests/shareAndQr.test.ts:17,125`: placeholder `'https://main.example.amplifyapp.com/...'`.
  - `backend/src/stepStarter.ts:13`: synthetic local fallback ARN (`arn:aws:states:local:000000000000:execution:SeatingWorkflow:...`).
  - `apps/web/src/ui/HomeShareSection.tsx:45`: demo QR encodes `'https://vivaha3d.demo/seat/${seatId}'` (non-resolving domain if scanned on a real phone).
  - `HomeNav.tsx:16`, `homeLowerData.ts:53,61-64`: public GitHub repo URL `https://github.com/adityarajgupta154/VIVAHA-3D`.
- **CORS:** `backend/template.yaml:39` restricts `AllowOrigins` to `[!Ref FrontendOrigin]` (no wildcard `*`). Default is `http://localhost:5173`; must be overridden to the Amplify origin at deploy time.
- **Body-size limit:** `backend/src/errors.ts:3,51` enforces `MAX_BODY_BYTES = 1_048_576` (1 MB) on every JSON write.
- **Public seat endpoint (`GET /public/seat/{token}`):** `backend/src/handlers/api.ts:60-86` queries `GSI1` by `TOKEN#<token>` (128-bit `randomBytes(16).toString('hex')` from `backend/src/repo.ts:50`) and returns **only** `{ guestName, tableId, seatIndex, wheelchair }` — no other guest's name, ID, rules, or organizer data.
- **Remaining gap:** `apps/web/src/ui/ShareSeatDialog.tsx:50` falls back to `activeEntry.guest.id` when `shareToken` is missing (predictable ID if user clicks Share on un-synced pre-solved demo guests).

---

## 6. Performance (PRD 5.6, 12.3)

| Metric | Measured | PRD Budget / Target | Status |
| --- | --- | --- | --- |
| Draw calls — High | `87` (`polishAndPerf.test.ts`) | `<= 250` | **pass** |
| Draw calls — Low | `87` (`polishAndPerf.test.ts`) | `<= 150` | **pass** |
| Triangles — High | `495,870` (`polishAndPerf.test.ts`) | `<= 1,500,000` | **pass** |
| Triangles — Low | `361,626` (`polishAndPerf.test.ts`) | `<= 500,000` | **pass** |
| Built asset size (`apps/web/dist`) | `5.66 MB` raw / **`4.58 MB` gz** (`index.js` `370.8 KB` gz, `solver.worker` `54.3 KB` gz, `index.css` `7.7 KB` gz, `index.html` `0.4 KB` gz, `textures/*.png` `4.16 MB` gz; `hero-fallback.png` alone is `1.48 MB`) | `<= 15 MB` gz | **pass** (`hero-fallback.png` can be shrunk) |
| Solver 10-seed benchmark | median `337.3 ms` / p95 `449.3 ms` (`bench:solver`) | `<= 8 s` | **pass** |
| Side angle CPU step (`200` samples) | median `0.0021 ms` / p99 `0.0253 ms` / max `0.2703 ms` (`perf-probe.mjs`) | `< 50 ms` | **pass (CPU only)** |
| Top -> `T05-S00` flight CPU step (`160` samples) | median `0.0036 ms` / p99 `0.1254 ms` / max `0.1707 ms` (`perf-probe.mjs`) | `< 50 ms` | **pass (CPU only)** |
| Live GPU FPS (laptop High / phone Low) | Headless Chrome probe timed out at `15 s` loading `/` (`HomePage` sync `solve()` + 7 `HallEngine` contexts) | `60 fps` laptop / `>= 30 fps` phone | **needs-human** |

*(Note: `apps/web/dist` contains zero `reference.png` files.)*

---

## 7. Hackathon Package (PRD 2.2, 13.5)

| Item | Status | Evidence |
| --- | --- | --- |
| `README.md` with PRD 13.5 outline | **done** | Pitch, 5-view screenshots, `docs/architecture.png`, quick start (`npm i`, `npm run dev`, mock mode), AWS deploy (`sam deploy`, Amplify vars), solver + `H1`–`H7`, demo data/deltas, tests, credits & licences (`Three.js 0.187.0` MIT, `stadium-seat-view` MIT). |
| `docs/architecture.png` matching PRD 8.1 | **done** | `418,894` bytes, generated via `archify` showing only Browser, Amplify Hosting, API Gateway, AWS Lambda, Step Functions, and DynamoDB. |
| `docs/ASSETS.md` complete w/ licences | **done** | Logs all self-made assets, `three@0.187.0` (MIT), `stadium-seat-view` (MIT pattern notice, zero ODbL data), Google Fonts (OFL 1.1), confirms 0 external CC-BY bundled, lists Tier B candidates. |
| `docs/WRITEUP.md` under 500 words | **done** | **`472` words raw / `462` words stripped** (`< 500` limit). Covers problem/person, solution, plain-English solver, AWS roles, challenges, what's next. |
| `docs/DEMO_REHEARSAL.md` (PRD 13.4) | **done** | Shot-by-shot script (`0:00`–`2:55`, AWS segment `2:10`–`2:40`). |

### Human-Only Items (cannot be done by agent)
1. **Commit & push to a public GitHub repo:** Local `main` has **0 commits** and `839` uncommitted paths (`git commit` blocked in sandbox by `.git/index.lock`). Push to `https://github.com/adityarajgupta154/VIVAHA-3D` and confirm visibility is **Public**.
2. **Live Amplify URL without login:** Run `sam build && sam deploy --guided` (`vivaha-dev`), deploy `apps/web` on Amplify Hosting (`AMPLIFY_MONOREPO_APP_ROOT=apps/web`, `VITE_API_URL`, `VITE_USE_MOCK=false`, SPA rewrite rule), and verify it opens with no login.
3. **Demo video `<= 3:00`:** Record 1080p walkthrough following `docs/DEMO_REHEARSAL.md` (AWS segment **`2:10` to `2:40`**), host it so a **signed-out viewer** can play it.
4. **Student verification:** Confirm AWS Builder Center profile shows verified.
5. **Submission form:** Send **once per team**, at least **2 hours before Dec 20 midnight IST** (by **22:00 IST**).

---

## 8. Visual Defects — Suspected Root Causes in Code (Not Fixed)

1. **Blank / frozen hero canvas on the home page**
   - `apps/web/src/ui/HomePage.tsx:38-52`: Runs full `solve()` + `buildLateRsvpShowcase()` synchronously during initial render, blocking the main thread.
   - `HomeHero.tsx:86`, `HomeProblem.tsx:57` (×2), `HomeFiveViews.tsx:83`, `HomeSeatView.tsx:48` (×2 thumbnails), `HomeSeatView.tsx:151`: Mounts **7 simultaneous live WebGL2 `HallEngine` instances** on desktop (`6` on mobile), each allocating `EffectComposer` (`HalfFloatType`), `PMREMGenerator` `RoomEnvironment`, and an unpaused `rAF` loop (`HallEngine.ts:167, 184`). Browsers cap active WebGL2 contexts (~4–8), causing context loss/blank canvases and stalling headless Chrome past `15 s`.
   - `apps/web/src/ui/HomeHero.tsx:19, 144-160`: Fallback image `apps/web/public/textures/hero-fallback.png` (`1.48 MB`) is currently a screenshot of the empty Organizer Workspace rather than the Hero Side Angle crop.
2. **Washed-out, foggy look in the hall**
   - `apps/web/src/engine/hall/lights.ts:7-16, 97, 108-143` + `HallEngine.ts:28` + `postprocessing.ts:67-72`: `FogExp2(0xf3d9b8, 0.012)` compounds over already-bright ivory surfaces (`0xf5ecdd`, `materials.ts:5`), stacked with `HemisphereLight(0.55)`, `RoomEnvironment(0.35)`, 3 stage `SpotLight`s (`8, 5, 5`), 6 `PointLight`s (`6` each), `toneMappingExposure: 1.15`, and `UnrealBloomPass(strength: 0.55, radius: 0.6, threshold: 0.82)`.
   - `apps/web/public/textures/view-top.png` was captured *before* Top-view fog disabling (`assembleScene.ts:74`), so the static PNG stays washed out.
3. **Seat view where neighbouring chair backs block the view**
   - `apps/web/src/engine/hall/furnishingGeometries.ts:34-48`: Chair backs rise solidly to `y = 1.13 m` (`0.92 + 0.21` crest) at `R_CHAIR = 1.15 m`.
   - `apps/web/src/engine/hall/buildFurnishings.ts:226-229`: `setHiddenSeat` hides **only the seated guest's own chair** (`hiddenSeatId === key`). From `EYE_Y = 1.2 m` tilted down at `pitch0 = -7°`, the sightline drops to `~0.96 m` across the `1.96 m` table span — directly hitting the opposite chairs (`S04`–`S06`) and chairs at the row ahead.
4. **HUD elements overlapping view pills and Back button**
   - `apps/web/src/ui/CanvasOverlays.tsx:85` vs `apps/web/src/ui/ViewPills.tsx:32`: `Quality` (`right-4 top-16 lg:top-4`) collides with `ViewPills` (`left-4 top-4`) at tablet/narrow-desktop widths (`~768–1200 px` with `320 px` `LeftPanel` open).
   - `apps/web/src/ui/OverlayBar.tsx:16-19`: Switches to `left-4 top-16` in Seat view, overlapping `SeatHud`'s top seat chip (`pt-14 md:pt-0`, `SeatHud.tsx:83`) and mobile badge (`top-28`, `SeatHud.tsx:129`).
   - `apps/web/src/ui/SeatHud.tsx:139-234`: `Minimap` (`180px`) + `D-pad`/7 angle pills + `Prev/Next`/`Back` share one `md:flex-row` row, squeezing/overlapping on `768–1150 px` (and `1280 px` with `LeftPanel` open).
   - `CanvasOverlays.tsx:190` vs `OverlayBar.tsx:19`: On `< 768 px` Top view with a selected seat, `Minimap` and `OverlayBar` both sit at `bottom-[108px]`.
5. **Truncated panel labels (`"Edi"`, `"All group"`, `"All need:"`)**
   - **`"Edi"`:** `apps/web/src/ui/GuestsTab.tsx:107-111` + `apps/web/src/ui/base/DataTable.tsx:28-37` squeeze the `Guest` column (with badges) and `Edit` header + `Edit`/`Remove` buttons inside the `320 px` `LeftPanel` without `whitespace-nowrap`/column width control, clipping `"Edit"` to `"Edi"`.
   - **`"All group"` / `"All need:"`:** `apps/web/src/ui/GuestsTab.tsx:202-239` puts three `<select>` elements inside `grid grid-cols-3 gap-1.5` (~`92 px` each inside `320 px` panel minus `32 px` padding and native chevron), leaving `~56 px` for `"All groups"` / `"All RSVPs"` / `"All needs"`.

---

## 9. Prioritized Action Tables

### (A) Must fix before submission

| Item | Evidence | Est. Min | Owner |
| --- | --- | --- | --- |
| Commit & push entire repo to public GitHub (`0` local commits, `839` uncommitted paths) | `git log --all` empty; `git status --short` = `839` | 10 | human |
| Deploy AWS SAM backend (`vivaha-dev`) & Amplify Hosting (`VITE_USE_MOCK=false`, `FrontendOrigin` = Amplify URL) and confirm live URL opens without login | No `samconfig.toml`, `.env`, or deployed URL anywhere in repo (`PRD 12.6, 13.5`) | 35 | human |
| Confirm AWS Builder Center student verification is active | `PRD 2.2, 13.5` (mandatory) | 5 | human |
| Fix Home page blank/frozen hero canvas (move `solve()` off render thread / reuse pre-solved fixture; cut 7 simultaneous WebGL2 `HallEngine` contexts + pause offscreen `rAF`) | `HomePage.tsx:38-52`, 7× `new HallEngine`, headless Chrome timed out at `15 s` on `/` | 30 | agent |
| Re-capture clean `hero-fallback.png` and fog-free `view-top.png` (and tune indoor fog/bloom wash-out) | `lights.ts:7-16,97`, `hero-fallback.png` shows empty workspace, `view-top.png` washed out | 20 | agent |
| Fix Seat view opposite-chair occlusion (`y = 1.13 m` solid backs vs `EYE_Y = 1.2 m` `-7°` gaze) | `furnishingGeometries.ts:34-48`, `buildFurnishings.ts:226-229` | 15 | agent |
| Fix HUD overlap (`ViewPills`/`Quality`, Seat `OverlayBar`/`SeatHud`, narrow bottom bar `Back` button, mobile `Minimap`/`OverlayBar`) & truncated `"Edi"` / `"All group"` / `"All need:"` labels | `CanvasOverlays.tsx:85,190`, `OverlayBar.tsx:16-19`, `SeatHud.tsx:139`, `GuestsTab.tsx:107-111,202-239` | 25 | agent |
| Record demo video `<= 3:00` on live Amplify URL (AWS segment `2:10–2:40`, signed-out playable link) & verify 2 clean rehearsal runs | `PRD 12.6, 13.4, 13.5`; `docs/DEMO_REHEARSAL.md` | 45 | human |
| Submit hackathon form once per team (repo, live URL, video, `WRITEUP.md`) >= 2 h before Dec 20 midnight IST | `PRD 13.5` (target by **22:00 IST**) | 10 | human |

### (B) Should fix

| Item | Evidence | Est. Min | Owner |
| --- | --- | --- | --- |
| Wire UI control for `FR-14` manual seat override (`moveGuestManual`) in `TableCard`/`SeatCard` | `actions.ts:179` & `api.ts:175` exist, unused in `apps/web/src/ui/*.tsx` | 25 | agent |
| Mint 128-bit `shareToken` for un-synced demo guests (remove `guest.id` fallback in `ShareSeatDialog.tsx:50`) & replace `vivaha3d.demo` QR URL in `HomeShareSection.tsx:45` | `ShareSeatDialog.tsx:50`, `HomeShareSection.tsx:45` | 10 | agent |
| Render `repairResult.upgradeSuggestions` inside `LateRsvpDialog` (`late-02`) | `backend/src/handlers/steps.ts:241`, `LateRsvpDialog.tsx` omits display | 10 | agent |
| Replace `Watch the video (3 min)` text stub dialog with real embedded video URL once recorded | `HomePage.tsx:108-121` | 5 | agent |
| Compress `hero-fallback.png` (`1.48 MB` PNG -> optimized WebP/PNG) | `apps/web/dist/textures/hero-fallback.png` = `1484.1 KB` | 5 | agent |
| Run real phone Low-preset FPS (`>= 30 fps`) and laptop High-preset (`60 fps`) + 5-min console/memory check | `PRD 6.10(e), 12.3, 12.5` | 15 | human |
| Enforce `44 px` min target on `SeatHud` hint dismiss (`h-6 w-6`), `TableCard`, `SeatCard`, `RulesTab`, `PlanTab` & focus-visible trap in `Dialog`/`HomeNav` | `SeatHud.tsx:120`, `Feedback.tsx:73-127`, `DESIGN 12` | 20 | agent |
| Pass `hallConfig`/`weights` props from `App.tsx` to `OrganizerWorkspace.tsx` (avoid double YAML parse) & add early Step Functions exit when `SolveFn` returns `INFEASIBLE` | `seating.asl.yaml:56-68`, `App.tsx` / `OrganizerWorkspace.tsx` | 15 | agent |

### (C) Skip

| Item | Evidence | Est. Min | Owner |
| --- | --- | --- | --- |
| `FR-16` scenario compare, `FR-17` CSV/PDF export, `FR-18` panorama, `FR-19` gyroscope | P2 cut item 1 (`PRD 13.3`) | 0 | skip |
| Tier B glTF assets & Tier C Blender-baked hall | Procedural Tier A passes draw-call (`87`) & triangle (`496k`) budgets (`PRD 5.6, 13.3`) | 0 | skip |
| Split `backend/tests/workflow.test.ts` (`477` lines) | Test-only file; all source files stay `<= 399` lines | 0 | skip |
| Virtualize 400-row `GuestsTab` table | Acceptable for single 400-guest event once Hero render isn't blocked | 0 | skip |
| Delete unused `base/Card.tsx` & `backend/src/index.ts` | Cosmetic cleanup; zero runtime impact | 0 | skip |
