# VIVAHA 3D: Task-wise build plan for Antigravity

This file is built only from `docs/PRD.md` (the PRD) and `DESIGN.md`. It adds no feature of its own. The PRD task table (section 11.3, IDs T-00 to T-28) is the backbone. DESIGN.md adds the design-token task and the home-page tasks.

## Where to put the files

| File | Location in the repo |
| --- | --- |
| PRD | `docs/PRD.md` |
| Design system | `DESIGN.md` (repo root) |
| This file | `docs/TASKS.md` |
| Reference image (five-panel composite) | `docs/reference/reference.png`. Visual comparison only. Never ship it in the app (PRD 14.4). |

How to use: paste Part A into `AGENTS.md` once (Task 0 does it). Then paste ONE task prompt from Part D into Antigravity at a time. Do not paste the next task until the Done report of the current one looks right.

---

## Part A: VIVAHA RULES (these go into AGENTS.md)

1. **Authority.** The PRD owns features, camera, solver, AWS and the data contracts. DESIGN.md owns appearance. If they disagree, apply that rule and list the conflict in the Done report. Installed skills are tools with the lowest authority: if a skill suggests anything that conflicts with the PRD or DESIGN.md, ignore the suggestion.
2. **No add-ons.** Build only what the task prompt lists. Do not add features, pages, dependencies, colours, fonts, copy or files that the PRD or DESIGN.md do not contain. If you think something is missing, ask. Do not add it.
3. **Never invent a value.** Every number, colour, string and coordinate comes from the PRD, DESIGN.md or `config/*.yaml`. Cite the section for every decision (for example "PRD 5.2"). If a value is not in the documents, stop and ask me.
4. **Contracts are frozen.** Do not change anything in PRD section 10.
5. **Standing rules.** Apply PRD 11.1 rules 1 to 10 in every task. In short: TypeScript strict and no `any`; no default exports under `packages/`; files under 400 lines; tests first for math and solver; solver and shared geometry are pure (no `Math.random`, no `Date.now`, no network, no AWS SDK); defaults live in `config/*.yaml`; no dependency outside PRD 9.1 without a one-line reason in the commit message; never report success while a hard constraint is violated.
6. **Seat numbers.** Stored seat index is 0 to 9. Shown to people as index + 1 (DESIGN 8.7 and 10.6: S00 is "seat 1").
7. **Event gate.** Tasks 1 to 36 are build tasks. PRD 13.1 and 2.5 say that until organizers confirm that pre-event coding is allowed, only reading, planning, environment setup and account setup are allowed. Start Task 1 only after the event clock starts (Dec 17, 8 AM IST) or after I tell you the organizers confirmed.
8. **Secrets.** Never put credentials, tokens or ARNs in the repo. I run `aws configure` myself. Never invent a URL or ARN: use the value from a real command output.
9. **Copy.** All UI text follows DESIGN 13: sentence case, active voice, none of the words in its "Avoid" list.

### Task Start Protocol (run at the start of every task)

1. Read `DESIGN.md` and `docs/PRD.md` in full. Then re-read the sections the task names.
2. Use the grill-me skill on yourself. Write 5 to 10 questions the task raises (inputs, contracts, numbers, edge cases, acceptance check). Answer each one from the documents with a section citation. Ask me only the questions the documents cannot answer, one at a time.
3. Show the answered list in chat, then build. Wait for me only if a question is still open.

### Task Finish Protocol

4. Write the test first for math and solver code.
5. Run `npm run typecheck && npm test` and the task's acceptance check. Paste the real output.
6. Code tasks: run `/ponytail-review` on the diff. Fix real bugs and PRD violations only. Never remove a test, config value, validation or accessibility feature that the PRD requires.
7. UI tasks: follow the impeccable limits in Part B.
8. Commit with the message the task gives. Then write the Done report and stop. Do not start the next task.

### Done report format

1. Acceptance output (pasted, not summarised).
2. Files created or changed.
3. Decisions made, each with its section citation.
4. Conflicts between PRD and DESIGN.md, and open questions.
5. What is not done or could not be verified (for example, anything that needs a real phone, a browser I must look at, or AWS credentials).

---

## Part B: Skills, how to install and where each one is allowed

Install location for Google Antigravity (project scope): `.agent/skills/<skill-name>/`. This comes from the impeccable README table. I could not test these installs inside Antigravity myself, so Task 0 asks the agent to prove that each skill loaded.

### B1. Install commands (Task 0 runs these)

| Skill | Install |
| --- | --- |
| ponytail | Download `https://raw.githubusercontent.com/DietrichGebert/ponytail/main/AGENTS.md` as the base of the project `AGENTS.md`. Also read INSTALL.md in `github.com/DietrichGebert/ponytail` (Antigravity part) and install `skills/ponytail/SKILL.md` as a skill if the host supports skills. |
| impeccable | `npx impeccable install` (choose Google Antigravity, project scope, accept the design hook), then `npx impeccable telemetry off`, then add the `.gitignore` block from its README. |
| archify | Tell the agent: "Install Archify for me by reading https://raw.githubusercontent.com/tt-a1i/archify/main/llms.txt". Install only the `archify` skill, not `archify-pr`. Set `ARCHIFY_UPDATE_CHECK_DISABLED=1`. Make sure the skill folder ends up in `.agent/skills/archify/`. |
| grill-me | `git clone --depth 1 https://github.com/mattpocock/skills.git /tmp/skills`, then copy the folder `skills/productivity/grill-me` to `.agent/skills/grill-me/`. If the folder moved, find the folder named `grill-me` in that repo. |
| canvas-design | Copy `https://github.com/ComposioHQ/awesome-claude-skills/raw/refs/heads/master/canvas-design/SKILL.md` to `.agent/skills/canvas-design/SKILL.md`. |

### B2. Usage policy

| Skill | Use it for | Tasks | Never |
| --- | --- | --- | --- |
| grill-me | The Task Start Protocol, every task. It interrogates the agent against the documents. It interviews me only where the documents are silent or contradict. | All | Asking me anything the PRD or DESIGN.md already answers |
| ponytail | Always-on rule through `AGENTS.md`. `/ponytail-review` at the end of every code task. `/ponytail-audit` at the four gates. | All code tasks, Gates 1 to 4 | Cutting anything the PRD requires. PRD constraints (tests, config-driven values, validation, accessibility, dependency list in 9.1) beat ponytail's "reuse or skip" ladder. |
| impeccable | Review of UI work only, with these commands: `npx impeccable detect`, `critique`, `audit`, `polish`, `harden`, `adapt`, `clarify`, `typeset`, `layout`. `/impeccable init` runs once in Task 0 to write `PRODUCT.md` from PRD sections 1 and 4 only. Answer its build-path question with "build straight in code". | UI tasks: 2, 13 to 15, 17 to 24, 29 to 34, 36 | `document` (it would overwrite my DESIGN.md), `extract`, `shape`, `bolder`, `quieter`, `distill`, `colorize`, `animate`, `delight`, `overdrive`, `live`, `generate`, `craft`. DESIGN.md has fixed rules for colour (no gradients), motion (one orchestrated move) and layout. If an impeccable finding contradicts DESIGN.md, DESIGN.md wins: report the finding and change nothing. |
| archify | `docs/architecture.png` that matches PRD 8.1 (Task 35). Optional Architecture Diagnosis at the gates, only to check module boundaries (PRD 9.2 "Must not" column, file-size and `any` rules). | 35 and the gates | Inventing components that are not in PRD 8.1. Refactoring beyond PRD rules. The home-page AWS diagram (Task 33): it is specified in DESIGN 10.9 and is built in code. |
| canvas-design | The carpet texture only (PRD 5.4: "Carpet, canvas texture, crimson with a gold border and pattern"). Palette from PRD 3.1 only. No text on it. Save as `public/textures/carpet.png` and log it in `docs/ASSETS.md` as self-made. | 13 | Posters, extra art, any colour outside the palette. This is the weakest fit of the five skills for this project. Skip it if the carpet looks fine procedurally. |

### B3. Gates (review only, no new work)

Run at the end of Task 11 (Gate 1: solver), Task 21 (Gate 2: 3D and camera), Task 29 (Gate 3: AWS and share), Task 36 (Gate 4: release).

1. `/ponytail-audit`.
2. Archify Architecture Diagnosis (optional).
3. For Gates 2 to 4: `npx impeccable detect` and `/impeccable audit`.
4. Fix a finding only if it breaks a PRD or DESIGN rule or is a real bug. Put everything else in the Done report and wait for me.

---

## Part C: Task overview

| Task | Title | Source | Depends on | Skills |
| --- | --- | --- | --- | --- |
| 0 | Environment, skills, source files | PRD 13.1, 2.5 | none | all (install) |
| 1 | Monorepo scaffold | T-00 | 0 | ponytail |
| 2 | Design tokens and fonts | DESIGN 3, 4, 5, 14 | 1 | impeccable |
| 3 | Shared package: types, config, geometry, warmth, view score | T-01 | 1 | ponytail |
| 4 | Demo data generator | T-02 | 3 | ponytail |
| 5 | Solver preprocessing | T-03 | 3 | ponytail |
| 6 | Construction with regret insertion | T-04 | 5 | ponytail |
| 7 | Simulated annealing | T-05 | 6 | ponytail |
| 8 | Seat assignment (Hungarian) | T-06 | 7 | ponytail |
| 9 | Validation, explanations, `solve()` | T-07 | 8 | ponytail |
| 10 | Incremental repair | T-08 | 9 | ponytail |
| 11 | Solver tests and benchmark (Gate 1) | T-09 | 10 | ponytail, archify |
| 12 | HallEngine skeleton | T-10 | 1 | ponytail |
| 13 | Hall shell | T-11 | 12, 3 | canvas-design, impeccable |
| 14 | Tables, chairs, place settings, placards | T-12 | 13 | impeccable |
| 15 | Mandap, lighting, effects | T-13 | 13 | impeccable |
| 16 | Camera core | T-14 | 3 | ponytail |
| 17 | Picking and the five views | T-15 | 14, 16, 2 | impeccable |
| 18 | Seat view | T-16 | 17 | impeccable |
| 19 | Plan rendering and legend | T-17 | 14, 3 | impeccable |
| 20 | Winter overlay | T-18 | 14 | impeccable |
| 21 | Conflict rings, moved glow, view cone (Gate 2) | T-19 | 19 | impeccable, ponytail, archify |
| 22 | App shell and base components | T-20 (part 1) | 2, 1 | impeccable |
| 23 | Store, CSV import, guests, rules, plan panels | T-20 (part 2) | 22, 3 | impeccable |
| 24 | Mock API, Solve panel, Late RSVP, Plan tab | T-21 | 11, 23 | impeccable |
| 25 | SAM template, Lambdas, DynamoDB | T-22 | 11 | ponytail |
| 26 | Step Functions workflow | T-23 | 25 | ponytail |
| 27 | Deploy backend, real API client | T-24 | 26, 24 | ponytail |
| 28 | Amplify Hosting | T-25 | 27 | none |
| 29 | Share link, QR, public seat endpoint (Gate 3) | T-26 | 27, 18 | impeccable, ponytail, archify |
| 30 | Home page: navigation and hero | DESIGN 10.2, 10.3, 6 | 24 | impeccable |
| 31 | Home page: the problem and five views | DESIGN 10.4, 10.5 | 30 | impeccable |
| 32 | Home page: stand at any seat and the solver | DESIGN 10.6, 10.7 | 30 | impeccable |
| 33 | Home page: late RSVP, AWS, share link, closing band, footer | DESIGN 10.8 to 10.12 | 30 | impeccable |
| 34 | Polish: splash, performance, mobile, accessibility | T-27 | 21, 24 | impeccable |
| 35 | README, architecture diagram, writeup, ASSETS.md | T-28 | 28 | archify |
| 36 | Final QA and release gate (Gate 4) | PRD 12, DESIGN 15 | all | all review skills |

Priority note: PRD 13.3 lists what must be protected (solver with tests; Step Functions + Lambda + Amplify + DynamoDB deployed; Top view with legend; seat view with look controls; late RSVP repair; the demo video) and the cut order. Tasks 30 to 33 (home page) come from DESIGN.md only and are not in the PRD schedule. Do them after the protected items.

### Known gaps in the documents (the agent must stop and ask at these points)

| ID | Gap | Task |
| --- | --- | --- |
| G1 | PRD 10.5 needs 4 pinned guests, and `Guest.pinned` exists in 10.1, but the CSV columns in 10.4 have no pinned column. | 4 |
| G2 | PRD 7.6 step 5 says to mark a result `REPAIRED_WITH_FULL_RESOLVE`, but `Plan` in 10.1 has no field for it and contracts are frozen. | 10 |
| G3 | T-12 acceptance says 392 chairs, but PRD 5.2 hides a chair only at an occupied wheelchair index, which needs a plan. | 14 |
| G4 | DESIGN 10.4 shows a "by hand" plan next to the Vivaha plan but does not say where the hand-made plan comes from. | 31 |
| G5 | T-23 acceptance needs executions in the AWS console, which needs the deploy of Task 27. | 26, 27 |
| G6 | T-26 needs a QR code, and PRD 9.1 names no QR library. | 29 |

---

## Part D: Task prompts (paste one at a time)

### Task 0: Environment, skills, source files

```text
TASK 0: Environment, skills and source files (PRD 13.1, 2.5)
Start: read DESIGN.md and docs/PRD.md in full. This task writes no product code. PRD 13.1 allows only reading, planning, environment setup and account setup until the organizers confirm pre-event coding.

Do:
1. Check that these exist: DESIGN.md (root), docs/PRD.md, docs/TASKS.md, docs/reference/reference.png. If one is missing, stop and tell me.
2. Print a 15-line summary in your own words: the product, the three tracks (PRD 11.2), the stack (PRD 9.1), and the "Protect" list and cut order (PRD 13.3). I will confirm it.
3. Check Node 20, npm, git, AWS CLI, SAM CLI (`sam --version`) and Docker (needed by `sam local`). Report versions. Do not touch AWS credentials.
4. Install the five skills exactly as docs/TASKS.md Part B1 says, then list every skill that your host now sees and prove each one loaded.
5. Create AGENTS.md: the ponytail AGENTS.md first, then append Part A of docs/TASKS.md word for word under the heading "VIVAHA RULES".
6. Run /impeccable init. Write PRODUCT.md using only PRD sections 1 and 4 (users, personas, goals). Answer "build path" with "build straight in code". Do NOT run /impeccable document.
7. Add the impeccable .gitignore block. Create docs/ASSETS.md with a table: asset, source, licence, status.
8. Read-only: clone `stadium-seat-view` outside this repo, run it, and read its camera, picking, store and quality-preset code. List what PRD 5.8 allows us to reuse (MIT, keep the licence notice) and what we must not copy (its venue files, ODbL).
9. In docs/ASSETS.md, list candidate free assets from the sources in PRD 5.8 (Poly Haven, ambientCG, Quaternius, Kenney, Poly Pizza) with their licences. Mark all as "candidate".
10. List the open items in PRD 2.5 and 14.3 with the default the PRD gives for each, and ask me to confirm.

Do not: install any project dependency, write src code, or change PRD.md, DESIGN.md.
Acceptance: five skills proven loaded; AGENTS.md and PRODUCT.md exist; the Done report lists the items from steps 3, 8 and 10.
Commit: "Task 0: environment and skills".
```

Your own checklist (PRD 13.1, the agent cannot do these): student verification complete on AWS Builder Center before Dec 17, 8 AM IST; ask the organizers on Discord whether pre-event coding and reuse of an open-source repo are allowed; AWS account with the free tier; team and roles decided.

### Task 1: Monorepo scaffold (T-00)

```text
TASK 1 (PRD T-00): Monorepo scaffold
Start: read DESIGN.md and docs/PRD.md in full, then run the Task Start Protocol in AGENTS.md. Do not begin any other task.
Sections: PRD 9.1, 11.1, 11.4.

Build:
- npm workspaces monorepo with the layout in PRD 9.1: apps/web, packages/shared, packages/solver, backend, config, data, docs.
- apps/web: React 18 + Vite + TypeScript with an empty app shell.
- TypeScript strict in every package, ESLint, vitest.
- Scripts from PRD 11.4: `npm run dev`, `npm test`, `npm run typecheck`, and `npm run build -w apps/web`.
- Install only the tools PRD 9.1 names: Node 20, Vite, React 18, TypeScript 5, three (pin one exact version), zustand, Tailwind CSS, vitest, ajv, esbuild. State the exact three version you pinned.

Do not: add any other dependency, write feature code, or create the data/config files yet.
Skills: grill-me (start), ponytail (/ponytail-review before commit).
Acceptance (T-00): all four scripts run clean on the empty app. Paste the output.
Commit: "T-00: scaffold monorepo".
```

### Task 2: Design tokens and fonts

```text
TASK 2: Design tokens and fonts (DESIGN.md, no PRD T-id)
Start: read DESIGN.md and docs/PRD.md in full, then run the Task Start Protocol in AGENTS.md. Do not begin any other task.
Sections: DESIGN 3, 4, 5, 14.1 to 14.4. PRD 9.6.

Build:
- apps/web/src/styles/tokens.css exactly as DESIGN 14.1 (colours, radius, shadows, fonts, motion, focus ring, reduced-motion rule).
- tailwind.config.ts exactly as DESIGN 14.2.
- The Google Fonts links from DESIGN 14.3 in index.html (Young Serif and Hanken Grotesk only).
- Type-scale classes for the eight styles in DESIGN 4.1 (Display 1, Display 2, Title, Lead, Body, UI label, Small, Caption), colours by role as in DESIGN 4.2, and a tabular-numerals utility.
- Import tokens.css before any component CSS (DESIGN 14.4).
- A vitest test that reads tokens.css and tailwind.config.ts and asserts every hex value equals the values in DESIGN 3.1, 3.2, 3.4 and 3.5.

Do not: add a colour that is not in DESIGN 3; use gradients; use hex values inside components; add fonts other than the optional Devanagari pair named in DESIGN 4.
Skills: grill-me, impeccable (`npx impeccable detect` on the styles; DESIGN.md wins on any disagreement).
Acceptance: the token test passes; `npm run typecheck && npm test && npm run build -w apps/web` is clean. Paste the output.
Commit: "Task 2: design tokens and fonts".
```

### Task 3: Shared package (T-01)

```text
TASK 3 (PRD T-01): packages/shared
Start: read DESIGN.md and docs/PRD.md in full, then run the Task Start Protocol in AGENTS.md. Do not begin any other task.
Sections: PRD 5.1, 5.2, 5.3, 5.7, 6.3, 6.6, 6.10, 10.1, 10.2, 10.3, 11.1.

Build (test first, using the section 6.10 vectors exactly):
- config/hall.config.yaml exactly as PRD 10.2 and config/weights.yaml exactly as PRD 10.3.
- packages/shared/src/types.ts exactly as PRD 10.1.
- Config loader for both yaml files.
- Table layout: T01 to T40 with x, z, zone, accessible, wheelchairSeats from the formula and tables in PRD 5.2.
- Seat geometry from PRD 5.3: seatPos, seatFacingYaw, eyePos, using the constants from config.
- Math helpers from PRD 6.3: forward, yawTo, pitchTo, wrapPi.
- warmth() from PRD 5.7 (heaters, doors, thresholds from config).
- viewScore(), turn angle and the four view bands from PRD 6.6, with occluders from config.
- A calibration script that prints the warmth of all 40 tables. Adjust only the heater `power` values in hall.config.yaml until 10 to 14 tables have warmth 0.6 or more (PRD 10.2 note). Report the old and new values.

Do not: change a test vector to make it pass (stop and report instead); put any number in code that belongs in config; import three.js or any AWS package here.
Skills: grill-me, ponytail.
Acceptance (T-01): the section 6.10 vectors pass; the layout gives T01 to T40 at the PRD 5.2 coordinates; the calibration prints 10 to 14 warm tables. Paste the output.
Commit: "T-01: shared package".
```

### Task 4: Demo data generator (T-02)

```text
TASK 4 (PRD T-02): Demo data generator
Start: read DESIGN.md and docs/PRD.md in full, then run the Task Start Protocol in AGENTS.md. Do not begin any other task.
Sections: PRD 10.4, 10.5, 7.9, 4.1 (personas), 11.4.

STOP FIRST (gap G1): PRD 10.5 requires 4 pinned guests and Guest.pinned exists in 10.1, but the CSV columns in 10.4 have no pinned column. Do not add a column. Offer me the options (for example a separate pins file) and wait for my choice.

Build:
- A seeded PRNG (mulberry32) in packages/solver/src/prng.ts, as listed in PRD 9.1.
- `npm run gen:data` writes data/demo-guests.csv (400 rows, columns exactly as PRD 10.4) and data/deltas/late-01.json to late-04.json and infeasible-01.json, using the planted-solution method of PRD 10.5: build a hidden valid plan first, then derive the constraints that plan satisfies.
- Counts must match the PRD 10.5 table: 400 guests in about 150 parties; 376 confirmed and 24 pending; 100 each of family, relatives, friends, VIP; P0 14, P1 22 (6 infants, 4 pregnant), P2 40, P3 104, P4 220; 8 wheelchair users; 6 cannotSitWith pairs including G0147 Ramesh Verma and G0148 Suresh Verma; 3 mustSitWith pairs; 4 pinned; Indian names with one surname per family.
- The deltas behave as described in PRD 10.5 (late-01 is the Mehta family of 6 with Nani, age 82, and a 4-year-old).
- A test that checks every count above.

Do not: invent counts or categories; use Math.random.
Skills: grill-me, ponytail.
Acceptance (T-02): `npm run gen:data` writes 400 rows and the delta files, and the count test passes. Paste the output.
Commit: "T-02: demo data generator".
```

### Task 5: Solver preprocessing (T-03)

```text
TASK 5 (PRD T-03): Solver preprocessing
Start: read DESIGN.md and docs/PRD.md in full, then run the Task Start Protocol in AGENTS.md. Do not begin any other task.
Sections: PRD 7.1, 7.2, 7.3, 7.8, 7.9, 10.1, 10.3.

Build in packages/solver (pure, deterministic; tests first):
- preprocess(): parties (group by groupId, singletons, split parties larger than 10 keeping couples and parent-child pairs together), priority tiers P0 to P4 (a party takes its most vulnerable member's tier), warmth need values, table features including viewBase, seat features through the shared viewScore.
- Scarcity report: warm seats versus warm demand, by tier (the ScarcityReport type in PRD 10.1).
- necessaryChecks(): every condition in PRD 7.8, each result with ids, a plain-words message and a suggested fix.

Do not: write construction or annealing yet; change types in PRD 10.1.
Skills: grill-me, ponytail.
Acceptance (T-03): `infeasible-01` returns INFEASIBLE with reason `seats`; the scarcity report on the demo set shows demand of about 180 and supply of about 120. Paste the output.
Commit: "T-03: solver preprocess".
```

### Task 6: Construction (T-04)

```text
TASK 6 (PRD T-04): Construction with regret insertion
Start: read DESIGN.md and docs/PRD.md in full, then run the Task Start Protocol in AGENTS.md. Do not begin any other task.
Sections: PRD 7.3, 7.4, 7.5 (phase B), 7.9, 10.3.

Build (tests first):
- hardViolations() for H1 to H7 (PRD 7.3).
- utility() for every term in PRD 7.4, with all weights read from config/weights.yaml. Include the tie-break (age descending, party size descending, id).
- construct(): regret insertion as in PRD 7.5 phase B. Pinned and wheelchair parties are placed first.

Do not: use Math.random (use the seeded PRNG); hard-code any weight.
Skills: grill-me, ponytail.
Acceptance (T-04): on the demo set, construct() returns a complete assignment with zero hard violations. Paste the output.
Commit: "T-04: construction".
```

### Task 7: Annealing (T-05)

```text
TASK 7 (PRD T-05): Simulated annealing
Start: read DESIGN.md and docs/PRD.md in full, then run the Task Start Protocol in AGENTS.md. Do not begin any other task.
Sections: PRD 7.4, 7.5 (phase C), 7.9, 10.3 (annealing block).

Build (tests first):
- anneal() exactly as the PRD 7.5 phase C pseudo-code: T0, T1, iterations and time limit from config; moves relocate 55%, swapParties 40%, swapGuestsInSameSizeParties 5%; infeasible moves are skipped so hard constraints are never violated; incremental delta utility (only affected parties and tables); track the best.
- Return `timeLimited: true` when the time limit ends the run (PRD 7.9).

Do not: re-compute full utility per move; change annealing constants outside config.
Skills: grill-me, ponytail.
Acceptance (T-05): utility after annealing is at least 10% higher than after construction; the same seed gives the same plan hash. Paste the output.
Commit: "T-05: simulated annealing".
```

### Task 8: Seat assignment (T-06)

```text
TASK 8 (PRD T-06): Seat assignment with the Hungarian algorithm
Start: read DESIGN.md and docs/PRD.md in full, then run the Task Start Protocol in AGENTS.md. Do not begin any other task.
Sections: PRD 7.5 (phase D), 5.2, 5.3, 6.6, 7.3 (H2, H5).

Build (tests first):
- hungarian() in packages/solver (own implementation, no new dependency).
- assignSeats(): for each table, a 10 x 10 guest-by-seat cost matrix with the terms listed in PRD 7.5 phase D: negative Wv times viewScore; infinity for a wheelchair guest on a non-wheelchair seat; a bonus for couples and parent-child pairs on adjacent indices; a penalty for a P0 guest on a back-turned seat (turn angle over 140 degrees) while a better seat is free; a small bonus for P0 guests on the aisle side.

Do not: invent bonus or penalty sizes. If PRD 7.5 and config/weights.yaml do not give a number, stop and ask.
Skills: grill-me, ponytail.
Acceptance (T-06): wheelchair users sit only on wheelchair seat indices; no P0 guest on a back-turned seat while a better seat is free. Paste the output.
Commit: "T-06: seat assignment".
```

### Task 9: Validation, explanations, solve() (T-07)

```text
TASK 9 (PRD T-07): Validation, explanations, solve()
Start: read DESIGN.md and docs/PRD.md in full, then run the Task Start Protocol in AGENTS.md. Do not begin any other task.
Sections: PRD 7.1, 7.3, 7.5 (phase E and the solve() listing), 7.7, 7.8, 7.10 (T-SOLVE-09), 10.1.

Build (tests first):
- validate()/validateAssignment(): re-checks H1 to H7 on any assignment, usable in the browser and in Lambda (PRD 7.7).
- finalize(): violations, score breakdown by term, per-guest `reasons[]` such as "P0, warm table T05 (0.72)", the scarcity report, and the list of weakest decisions (PRD 7.5 phase E).
- diagnose(): the smallest conflicting set of constraints by relaxing hard constraints one at a time (PRD 7.8).
- solve(): the top-level function as listed in PRD 7.5, with restarts from config. It never returns SUCCEEDED with a hard violation.

Do not: change the SolveResult or Plan shapes in PRD 10.1.
Skills: grill-me, ponytail.
Acceptance (T-07): the property test T-SOLVE-09 (100 random instances: SUCCEEDED always means zero hard violations) passes. Paste the output.
Commit: "T-07: validation and solve".
```

### Task 10: Incremental repair (T-08)

```text
TASK 10 (PRD T-08): Incremental repair
Start: read DESIGN.md and docs/PRD.md in full, then run the Task Start Protocol in AGENTS.md. Do not begin any other task.
Sections: PRD 7.6, 7.4 (stability term), 7.10 (T-SOLVE-06), 10.1, 10.3, 10.5 (deltas).

STOP FIRST (gap G2): PRD 7.6 step 5 says to mark a full re-solve as `REPAIRED_WITH_FULL_RESOLVE`, but `Plan` in PRD 10.1 has no such field and contracts are frozen. Ask me where this marker goes. Wait for my answer.

Build (tests first):
- repair(): steps 1 to 7 of PRD 7.6: cancellations, zero-move placement, ejection search for budgets 1, 2, 3, 5, 8 up to maxMoves, neighbourhood anneal, the full re-solve fallback with stability weight 20, the upgrade pass (as suggestions, not automatic moves), and the output movedGuests[], movedByTier and a stability score.
- P0 guests are locked by default. If one must move, movedP0 is greater than 0 and is flagged.

Do not: move a locked guest silently; change the Delta type.
Skills: grill-me, ponytail.
Acceptance (T-08): `late-01`: 3 or fewer moved, 0 P0 moved, under 5 s, the Mehta family seated together at a warm table; `late-03`: 0 moves; `late-02`: upgrade suggestions for unmet P0 and P1 guests; `late-04`: success with moves, or INFEASIBLE with a precise reason. Paste the output.
Commit: "T-08: incremental repair".
```

### Task 11: Solver tests and benchmark (T-09), Gate 1

```text
TASK 11 (PRD T-09): Solver test suite and benchmark, then Gate 1
Start: read DESIGN.md and docs/PRD.md in full, then run the Task Start Protocol in AGENTS.md. Do not begin any other task.
Sections: PRD 7.10, 11.4, 12.1, 12.3.

Build:
- The nine tests T-SOLVE-01 to T-SOLVE-09 exactly as in PRD 7.10 (same names, same checks).
- `npm run solve:demo` (solve the demo set and print the summary) and `npm run bench:solver` (10 solves with different seeds; print median and p95), as in PRD 11.4.

Gate 1: run the Gate steps in docs/TASKS.md Part B3 (ponytail-audit, optional archify diagnosis). Report findings. Fix only PRD violations and real bugs.
Skills: grill-me, ponytail, archify.
Acceptance (T-09): `npm test -w packages/solver` is green; `npm run bench:solver` prints a solve time under 8 s. Paste the output.
Commit: "T-09: solver tests and benchmark".
```

### Task 12: HallEngine skeleton (T-10)

```text
TASK 12 (PRD T-10): HallEngine skeleton
Start: read DESIGN.md and docs/PRD.md in full, then run the Task Start Protocol in AGENTS.md. Do not begin any other task.
Sections: PRD 5.5, 5.6, 9.1, 9.2, 12.4.

Build in apps/web/src/engine:
- HallEngine class: owns the WebGL canvas, scene, render loop, resize and quality presets. It exposes setPlan, setView, flyToSeat, setOverlay as typed methods (bodies can be empty for now). It must not know about React or the API.
- Renderer settings from PRD 5.5: ACESFilmicToneMapping, exposure 1.15, sRGB output, the hemisphere light.
- Quality presets High, Medium, Low with the values in the PRD 5.6 table, including the pixel-ratio cap.
- Adaptive resolution rule from PRD 5.6 (below 55 fps for 2 s lowers the pixel ratio by 0.1, down to 0.7, and raises it when stable).
- FPS readout in dev mode only. WebGL2 is required: show a clear message if it is missing.

Do not: build hall objects, bloom or fog yet (Tasks 13 and 15).
Skills: grill-me, ponytail.
Acceptance (T-10): an empty lit scene runs at 60 fps on a mid laptop; switching presets works. Paste the evidence, and mark what you could not measure.
Commit: "T-10: HallEngine skeleton".
```

### Task 13: Hall shell (T-11)

```text
TASK 13 (PRD T-11): Hall shell
Start: read DESIGN.md and docs/PRD.md in full, then run the Task Start Protocol in AGENTS.md. Do not begin any other task.
Sections: PRD 3.1, 3.4 (Panel 3), 5.1, 5.4 (floor, walls, ceiling, stage, carpet rows), 10.2.
Reference: docs/reference/reference.png (compare only; never ship it).

Build, all driven by config/hall.config.yaml:
- Floor (cream marble, roughness 0.18), four ivory paneled walls with gold moulding, coffered ceiling with the warm cove strip, stage 14 x 5.5 x 0.9 with 3 steps, main entrance and two side doors, red carpet 2.4 m wide.
- Carpet texture: use the canvas-design skill to design a crimson carpet with a gold border and pattern, using only the PRD 3.1 palette and no text. Save it as public/textures/carpet.png and log it in docs/ASSETS.md as self-made.
- Hall dimensions must come from config: 42 m wide, 30 m deep, 8.5 m high.

Do not: add objects not in the PRD 5.4 catalogue; add colours outside PRD 3.1.
Skills: grill-me, canvas-design (carpet only), impeccable (none needed for 3D; skip).
Acceptance (T-11): the Side Angle pose shows the hall to scale (42 x 30). Provide a screenshot next to reference panel 3.
Commit: "T-11: hall shell".
```

### Task 14: Tables, chairs, place settings, placards (T-12)

```text
TASK 14 (PRD T-12): Tables, chairs, place settings, centrepieces, placards
Start: read DESIGN.md and docs/PRD.md in full, then run the Task Start Protocol in AGENTS.md. Do not begin any other task.
Sections: PRD 3.1, 3.6, 5.2, 5.3, 5.4 (tables to place settings, table placards, table lanterns), 5.6, 9.6, 12.5.
Reference: docs/reference/reference.png, panels 2 and 5.

Interpretation to confirm (gap G3): PRD 5.2 hides a chair only at an occupied wheelchair index, which needs a plan. Implement that rule: show all 400 chairs until a plan marks wheelchair seats as occupied, then 392 chairs plus 8 wheelchair markers. Report this in the Done report. Do not hack the number.

Build (instanced meshes, layout from the PRD 5.2 formula and config):
- 40 tables with ivory cloth, 400 seat positions (chair body and maroon bow as two InstancedMeshes), centrepieces (gold urn and bouquet), 80 table lanterns, 400 place settings (charger, plate, napkin, 2 glasses), 40 placards. The placard text 'Table NN' uses the display font from DESIGN 4 (Young Serif), a small italic 'Table' above a large number, on a dark maroon card with a gold border (PRD 3.6).
- Seat 0 faces the stage; seat 5 faces the entrance.
- Blob contact shadows only (PRD 5.5): no real-time shadows.

Do not: exceed 250 draw calls on High; add real-time shadows.
Skills: grill-me, impeccable (not for 3D; skip).
Acceptance (T-12): 40 tables and the chair count described above; draw calls under 250 (print the count). Screenshot next to reference panels 2 and 5.
Commit: "T-12: tables and chairs".
```

### Task 15: Mandap, lighting, effects (T-13)

```text
TASK 15 (PRD T-13): Mandap, canopy, drapes, fairy lights, chandeliers, lighting, bloom, fog
Start: read DESIGN.md and docs/PRD.md in full, then run the Task Start Protocol in AGENTS.md. Do not begin any other task.
Sections: PRD 3.1, 3.2, 5.4 (mandap rows to chandeliers and sconces), 5.5, 5.6, 5.8 (Tier A first).
Reference: docs/reference/reference.png, panel 1.

Build (Tier A, procedural only):
- Mandap: four pillars with urns, floral canopy (about 1500 instanced flowers), 24 garlands, four sheer drapes, fairy-light curtain, loveseat at (0, 0.9, -12.5), four flower stands, palms, carpet lanterns.
- 8 chandeliers, about 22 wall sconces (emissive, no real light).
- Lighting from PRD 5.5: 3 stage spotlights without shadows, at most 6 real point lights in total, bloom (strength 0.55, radius 0.6, threshold 0.82; High and Medium only), FogExp2, vignette, the half-resolution floor reflector on High only.
- Per-preset densities for flowers and fairy lights from the PRD 5.6 table.

Do not: use glTF assets in this task (Tier B comes only after the protected flows work, PRD principle 1 and 13.3); add objects that are not in the catalogue.
Skills: grill-me.
Acceptance (T-13): the Mandap pose looks like reference panel 1. Provide a side-by-side screenshot and name what still differs.
Commit: "T-13: mandap and lighting".
```

### Task 16: Camera core (T-14)

```text
TASK 16 (PRD T-14): Camera core
Start: read DESIGN.md and docs/PRD.md in full, then run the Task Start Protocol in AGENTS.md. Do not begin any other task.
Sections: PRD 6.1, 6.2, 6.3, 6.5, 6.7, 6.10, 9.2.

Build in apps/web/src/camera as a pure-function core, unit tested without WebGL (tests first):
- presets.ts: the five view poses from PRD 6.1 with their limits.
- math.ts: reuse the helpers from packages/shared (do not duplicate them).
- flight.ts: flyTo exactly as the PRD 6.7 listing (duration clamp, Catmull-Rom path through the swoop point, look-at path, FOV lerp, clearance rules).
- lookController.ts: yaw and pitch look controls, smoothing, pitch clamp -70 to +80, FOV 40 to 95, all input mappings in the PRD 6.5 tables.
- CameraRig.ts: the state machine from PRD 6.2 (SIDE, MANDAP, TOP, TABLE, SEAT, FLIGHT; events; returnStack; the six rules). It never mutates scene objects.

Do not: add Panorama or gyroscope (P2, cut first in PRD 13.3).
Skills: grill-me, ponytail.
Acceptance (T-14): math tests pass; a flight from Top to T05-S00 ends within 1 cm and 0.1 degrees of the target pose; pressing Left four times and Up once never lets pitch leave -70 to +80. Paste the output.
Commit: "T-14: camera core".
```

### Task 17: Picking and the five views (T-15)

```text
TASK 17 (PRD T-15): Picking and the five views
Start: read DESIGN.md and docs/PRD.md in full, then run the Task Start Protocol in AGENTS.md. Do not begin any other task.
Sections: PRD 6.1, 6.2, 6.8, 9.2, 9.3, 9.5 (TableCard, SeatCard), 9.7. DESIGN 8.2 (view pill), 8.5 (table card), 8.6 (seat card), 13.

Build:
- engine/picking: invisible proxy meshes (40 table cylinders and one InstancedMesh of 400 chair cylinders with an instance-to-seat map); hover and click as plain callbacks. No raycast on visible meshes.
- The five views with animated transitions of 1.2 s or less (except seat flights), click behaviour per view as in the PRD 6.8 table.
- View pills styled per DESIGN 8.2 (brown pill, gold underline bar for the active one, Guest disabled with tooltip "Pick a seat first"), top-left of the canvas.
- TableCard and SeatCard per DESIGN 8.5 and 8.6 with the content in PRD 9.5. Selected table: a thin gold ring decal on the floor.
- If the zustand store does not exist, create only the slices of PRD 9.3 this task needs (view, selectedTableId, selectedSeatId, overlays, quality, returnStack). Task 23 extends them.

Do not: build the Seat view look controls or HUD (Task 18).
Skills: grill-me, impeccable (`detect`, `critique` on the pills and cards).
Acceptance (T-15): clicking a table in Top opens Table view; Esc returns to the previous pose within 0.1 m. Paste the evidence.
Commit: "T-15: picking and views".
```

### Task 18: Seat view (T-16)

```text
TASK 18 (PRD T-16): Seat view
Start: read DESIGN.md and docs/PRD.md in full, then run the Task Start Protocol in AGENTS.md. Do not begin any other task.
Sections: PRD 6.4, 6.5, 6.6, 6.9, 6.10, FR-07, FR-15. DESIGN 8.7, 13.

Build:
- Select, flight, default gaze (yaw0 toward M, pitch -7 degrees), hide the guest's own chair back, Esc/Back, "Not seated yet" toast, exactly as PRD 6.4.
- Look controls and the angle explorer buttons Mandap, Left, Right, Up, Down, Table, Behind (not Panorama), as in the PRD 6.5 tables.
- HUD per PRD 6.6 and DESIGN 8.7: seat chip, view badge coloured by band, bearing line, 180 x 130 minimap with the view cone, D-pad, angle buttons, seat switcher.
- Edge cases from PRD 6.9: wheelchair eye height 1.15, portrait phone FOV, share-link skeleton.
- First-visit hint and back-turned warning text from DESIGN 13.

Do not: build Panorama (FR-18) or gyroscope (FR-19).
Skills: grill-me, impeccable (`critique`, `adapt` on the HUD).
Acceptance (T-16): PRD 6.10 acceptance (a) to (d): (a) T05-S00 from Top ends in Seat view with the default gaze within 2.5 s; (b) Left four times and Up once keeps pitch in range; (c) Esc returns within 0.1 m; (d) the unit-test vectors pass. List (e), 30 fps on a phone, as "needs a human".
Commit: "T-16: seat view".
```

### Task 19: Plan rendering and legend (T-17)

```text
TASK 19 (PRD T-17): Plan rendering, wheelchair markers, empty seats, legend
Start: read DESIGN.md and docs/PRD.md in full, then run the Task Start Protocol in AGENTS.md. Do not begin any other task.
Sections: PRD 3.5, 5.2, 9.5 (LegendCard), 9.6, FR-08. DESIGN 3.4, 8.4, 14.4.
Reference: docs/reference/reference.png, panel 4.

Build:
- HallEngine.setPlan(): colour each table by its zone (family #2F5BD8, friends #4C8C2B, relatives #9B2FB3, VIP #C8660F from the tokens), seats show filled or empty, wheelchair-user markers instead of chairs at occupied wheelchair indices.
- Top view: 26 px discs with a 1.5 px white ring and white weight-700 labels T01 to T40, a wheelchair glyph on accessible tables, chair dots at zoom 1.8 or more, a "Mandap (Stage)" label pill (PRD 3.5).
- LegendCard per DESIGN 8.4. The four zone names and table ranges are generated from hall.config.yaml and the stats Total guests, Total tables, Seats per table come from the plan, never hard-coded.

Do not: take the zone ranges from the reference-image legend (PRD 3.7 says the map is the source of truth).
Skills: grill-me, impeccable (`detect`, `critique`).
Acceptance (T-17): the legend shows the three stats from data; 40 discs, 8 wheelchair icons. Screenshot next to reference panel 4.
Commit: "T-17: plan rendering".
```

### Task 20: Winter overlay (T-18)

```text
TASK 20 (PRD T-18): Winter overlay
Start: read DESIGN.md and docs/PRD.md in full, then run the Task Start Protocol in AGENTS.md. Do not begin any other task.
Sections: PRD 5.7, 9.7, 9.8, FR-11. DESIGN 3.5, 6, 12.

Build:
- 12 heater models with an orange glow, the 64 x 40 warmth data texture decal at y = 0.02 (cold #3B6FB6 to warm #E8782A, 35% opacity), animated draught chevrons from the doors, a floating warmth label per table such as "0.72 Warm" in Top view.
- Toggle with the W key and the Winter button; 400 ms cross-fade.
- Chevrons stop under prefers-reduced-motion (PRD 9.8).
- A short legend that explains the colours (PRD 12.5).

Do not: use winter blue anywhere outside this overlay (DESIGN principle 2).
Skills: grill-me, impeccable (`detect`).
Acceptance (T-18): W fades the decal; warm tables match shared `warmth()`; 10 to 14 warm tables. Paste the evidence.
Commit: "T-18: winter overlay".
```

### Task 21: Conflict rings, moved glow, view cone (T-19), Gate 2

```text
TASK 21 (PRD T-19): Conflict rings, moved-guest glow, view cone, then Gate 2
Start: read DESIGN.md and docs/PRD.md in full, then run the Task Start Protocol in AGENTS.md. Do not begin any other task.
Sections: PRD 6.6 (cone in Top view), 9.7, FR-12, FR-15. DESIGN 3.5.

Build in engine/overlays:
- conflictRings: a pulsing red ring (#D32F2F) on tables with violations; pulse stops under reduced motion.
- movedGlow: a gold ring (#E7B84A) on each moved seat for 8 s after a repair.
- viewCone: selecting a seat in Top view draws the cone toward the mandap, with the view badge and score.
- Warnings entries focus the table when clicked (the list itself is part of the Plan tab in Task 24; expose the focus function here).

Gate 2: run the Gate steps in docs/TASKS.md Part B3, including `npx impeccable detect` and `/impeccable audit`. Report findings. Fix only PRD or DESIGN violations and real bugs.
Skills: grill-me, ponytail, impeccable, archify.
Acceptance (T-19): a planted violation shows a red ring; moved seats glow for 8 s. Paste the evidence.
Commit: "T-19: conflict and moved overlays".
```

### Task 22: App shell and base components (T-20 part 1)

```text
TASK 22 (PRD T-20, part 1): App shell and base components
Start: read DESIGN.md and docs/PRD.md in full, then run the Task Start Protocol in AGENTS.md. Do not begin any other task.
Sections: PRD 9.4, 9.8, 9.9. DESIGN 8.1, 8.3, 8.9 to 8.16, 9.1, 9.2, 12, 13.

Build, using tokens only (no hex in components):
- Desktop layout from the DESIGN 9.1 wireframe: 56 px top bar (name, Add late RSVP, Share, Solve seating), 320 px collapsible left panel with tabs Guests, Rules, Plan, the canvas, floating cards, bottom overlay bar with the Winter, Zones, Conflicts toggles. Collapse shortcut `[`.
- Mobile layout from DESIGN 9.2: 52 px top bar, scrolling view pills, bottom sheet that snaps at 96 px, 50% and 90%.
- Base components: Button (4 variants, 44 px, 36 px compact), Card, Input and search, Chip and Badge, Tabs, Data table (44 px rows, sticky header, tabular numerals), Toast, Dialog, Tooltip, empty and loading states with the texts in DESIGN 8.16 and 13.
- Help dialog on `?` listing the keyboard shortcuts of PRD 6.5. Live region for announcements (DESIGN 12).

Do not: add components that DESIGN 8 does not list; use trailing arrows, emoji or uppercase labels (DESIGN 1).
Skills: grill-me, impeccable (`detect`, `critique`, `polish`, `layout`, `typeset`).
Acceptance: layout matches the DESIGN 9.1 wireframe at 1280 px and DESIGN 9.2 under 768 px; every control shows the crimson focus ring; keyboard reaches the Solve button. Paste the evidence.
Commit: "T-20: app shell".
```

### Task 23: Store, CSV import, guest and rule panels (T-20 part 2)

```text
TASK 23 (PRD T-20, part 2): Store, CSV import, Guests, Rules and Plan panels
Start: read DESIGN.md and docs/PRD.md in full, then run the Task Start Protocol in AGENTS.md. Do not begin any other task.
Sections: PRD 9.2, 9.3, 10.4 (validation), FR-02, FR-03, US-01, US-02, US-09. DESIGN 8.11, 8.12, 8.16, 13.

Build:
- Extend the zustand store to the full AppState of PRD 9.3. Actions are the only way UI and engine talk.
- CSV import: parse the PRD 10.4 columns, validate as listed (unique ids, known category, age 0 to 110, existing references), import valid rows, and return invalid rows with row number and reason.
- Guests tab: search, filters (category, RSVP, needs), add, edit, delete, a row that opens the seat, moved and conflict badges.
- Rules tab: cannotSitWith, mustSitWith, pins, closed tables.
- Plan tab: a table list of the plan, score breakdown, scarcity report, violations (filled when Task 24 delivers plans).

Do not: add guest fields beyond PRD 10.1; change contracts.
Skills: grill-me, ponytail, impeccable (`critique`, `harden`, `clarify`).
Acceptance (T-20): importing data/demo-guests.csv fills the list with 400 guests; a file with a bad row reports its number and reason (PRD 12.2 FR-02). Paste the evidence.
Commit: "T-20: store and panels".
```

### Task 24: Mock API, Solve panel, Late RSVP, Plan tab (T-21)

```text
TASK 24 (PRD T-21): Mock API, Solve panel, Late RSVP dialog, Plan tab
Start: read DESIGN.md and docs/PRD.md in full, then run the Task Start Protocol in AGENTS.md. Do not begin any other task.
Sections: PRD 4.4, 8.6, 8.9, 9.2, 9.5 (SolvePanel, LateRsvpDialog), 9.7, 9.9, FR-04, FR-05, FR-10. DESIGN 8.8, 8.13, 8.16, 13.

Build:
- api/client.ts as the typed interface for the REST calls in PRD 8.6, and api/mock.ts with the same interface, running packages/solver in a Web Worker with data in memory (used when VITE_USE_MOCK=true).
- SolvePanel and the Solve stepper (DESIGN 8.8): five stages Validate, Score seats, Solve, Check, Save; elapsed time; Cancel stops polling; result summary.
- Infeasible state with the title and reasons from DESIGN 8.16 and 13. Never draw a plan for INFEASIBLE.
- LateRsvpDialog: add a party, remove a guest, resize a party, run the repair, show moved guests, moved by tier, stability, and a red warning if any P0 guest moved. Toast "Repair finished. 6 seated, 3 moved" format from DESIGN 13; moved guests highlight for 8 s.
- Plan tab: violations list that focuses the table.

Do not: add AWS calls here; use system words like "execution" or "payload" in UI text.
Skills: grill-me, ponytail, impeccable (`critique`, `clarify`, `harden`).
Acceptance (T-21): Solve in the browser (mock) gives a coloured plan within 10 s; `late-01` shows moved guests with gold glow; `infeasible-01` shows the reasons and no plan (PRD 12.2 FR-04, FR-05, FR-10). Paste the evidence.
Commit: "T-21: mock API and solve UI".
```

### Task 25: SAM template, Lambdas, DynamoDB (T-22)

```text
TASK 25 (PRD T-22): SAM template, Lambda handlers, DynamoDB layer
Start: read DESIGN.md and docs/PRD.md in full, then run the Task Start Protocol in AGENTS.md. Do not begin any other task.
Sections: PRD 8.1, 8.2, 8.3, 8.5, 8.6, 8.8, 8.9, 10.1.

Build in backend/:
- template.yaml from the PRD 8.8 skeleton, completed for all eight functions with the memory and timeouts from the PRD 8.3 table, Node 20, arm64, esbuild bundles, least-privilege SAM policy templates.
- functions/*: ApiFn, StartSolveFn, ValidateInputFn, ComputeSeatScoresFn, SolveFn, RepairFn, CheckConstraintsFn, PersistPlanFn. They import packages/shared and packages/solver; no solver logic is copied.
- DynamoDB single-table access layer for the PK/SK items and GSI1 in PRD 8.5; compact ASSIGN item under 300 KB.
- ajv validation on every write, 1 MB body limit, error format of PRD 8.6, structured JSON logs with planId and stage (PRD 8.9).
- events/solve-400.json and fixture events for each function.
- Step payloads carry ids only (PRD 8.3).

Do not: write the state machine yet (Task 26); put secrets in the repo.
Skills: grill-me, ponytail.
Acceptance (T-22): `sam build` succeeds; `sam local invoke SolveFn -e events/solve-400.json` returns SUCCEEDED. This needs Docker: if it is missing, tell me and mark the second check "needs human".
Commit: "T-22: SAM and Lambdas".
```

### Task 26: Step Functions workflow (T-23)

```text
TASK 26 (PRD T-23): Step Functions workflow
Start: read DESIGN.md and docs/PRD.md in full, then run the Task Start Protocol in AGENTS.md. Do not begin any other task.
Sections: PRD 8.1, 8.3, 8.4, 8.8, 12.1.

Build:
- backend/statemachine/seating.asl.yaml exactly from PRD 8.4, wired into template.yaml with the DefinitionSubstitutions and Lambda invoke policies of PRD 8.8.
- Progress writes: each Lambda writes its stage name and percentage to the plan item (PRD 8.1), using the five stage names Validate, Score seats, Solve, Check, Save.
- Retry, Catch, Reseed and the three end states (PersistPlan, MarkInfeasible, MarkFailed) as in PRD 8.4. Keep the note about the Reseed step dropping validation and scores.

Gap G5: T-23 acceptance needs executions in the AWS console, which needs the deploy in Task 27. Do the static checks now (validate the ASL, `sam validate`, unit tests of each branch decision) and finish the console check in Task 27.
Do not: change the state names or branching.
Skills: grill-me, ponytail.
Acceptance (static part): `sam validate` and `sam build` pass; branch tests pass for late-01 (incremental) and infeasible-01 (MarkInfeasible). Paste the output.
Commit: "T-23: state machine".
```

### Task 27: Deploy backend and real client (T-24)

```text
TASK 27 (PRD T-24): Deploy the backend and add the real API client
Start: read DESIGN.md and docs/PRD.md in full, then run the Task Start Protocol in AGENTS.md. Do not begin any other task.
Sections: PRD 8.6, 8.7, 8.8, 8.9, 9.9, 12.2.

Steps:
1. Tell me the exact commands. I run `aws configure` and `cd backend && sam build && sam deploy --guided` (stack name vivaha-dev) myself. Use the real `ApiUrl` and `StateMachineArn` outputs I paste back. Never invent them.
2. Implement api/client.ts: typed REST calls from PRD 8.6, polling `GET /plans/{planId}` every 700 ms for status and progress, error mapping to the toast texts in DESIGN 13, retry on API failure (PRD 9.9). `VITE_API_URL` and `VITE_USE_MOCK=false` select it. The CORS `FrontendOrigin` parameter must match the app origin.
3. Complete the console check left from Task 26: executions of late-01 and infeasible-01 follow the expected branches. Tell me what to screenshot.

Do not: commit credentials; hard-code the API URL.
Skills: grill-me, ponytail.
Acceptance (T-24): the app solves against AWS with VITE_USE_MOCK=false; the console shows the expected branches. Mark anything that needs my AWS access as "needs human" until I confirm.
Commit: "T-24: deploy and real client".
```

### Task 28: Amplify Hosting (T-25)

```text
TASK 28 (PRD T-25): Amplify Hosting
Start: read DESIGN.md and docs/PRD.md in full, then run the Task Start Protocol in AGENTS.md. Do not begin any other task.
Sections: PRD 8.7, 6.2 (rule 6), 13.5.

Build:
- amplify.yml from the PRD 8.7 build spec. Verify it against the current Amplify monorepo documentation as PRD 8.7 asks, and cite the page you checked. Set AMPLIFY_MONOREPO_APP_ROOT=apps/web.
- The single-page-app rewrite rule: paths without a file extension go to /index.html (200), and glb, gltf, hdr, ktx2, wasm, bin and webp files are excluded.
- A numbered checklist of the console steps for me: connect the GitHub repo, branch main, environment variables VITE_API_URL and VITE_USE_MOCK=false. I do these myself.
- Deep link: opening `#G0001` must enter that guest's Seat view (LOAD_SHARE_LINK, PRD 6.2 rule 6). If the hash handler does not exist yet, add only that minimal wiring.

Do not: add Cognito or any service not in PRD 8.2.
Skills: grill-me.
Acceptance (T-25): the live Amplify URL loads the 3D app and the deep link works. Mark as "needs human" until I confirm the live URL.
Commit: "T-25: Amplify config".
```

### Task 29: Share link, QR, public seat endpoint (T-26), Gate 3

```text
TASK 29 (PRD T-26): Share link, QR, public seat endpoint, then Gate 3
Start: read DESIGN.md and docs/PRD.md in full, then run the Task Start Protocol in AGENTS.md. Do not begin any other task.
Sections: PRD 8.5 (GSI1), 8.6 (public endpoint), 8.9, FR-13, US-08. DESIGN 9.3, 13.

Gap G6: PRD 9.1 names no QR library. Use the smallest option and put a one-line reason in the commit message (PRD 11.1 rule 6). Tell me which one you chose.

Build:
- Share token per guest (128-bit random), GSI1 lookup, `GET /public/seat/{token}` returning only that guest's own name, table and seat.
- Share action in the top bar copies the link and shows the QR (DESIGN 13: "Share seat link").
- Guest share page per DESIGN 9.3: single column on ivory, "Your seat" title, guest name, "Table 05, seat 1", seat view canvas at 4:5 with D-pad and angle buttons, a Top view minimap with the cone and a sentence like "Your table is the fifth on the left, next to the red carpet." No organizer controls, no other guest's name.

Gate 3: run the Gate steps in docs/TASKS.md Part B3 (ponytail-audit, optional archify diagnosis, `npx impeccable detect`, `/impeccable audit`).
Skills: grill-me, ponytail, impeccable, archify.
Acceptance (T-26): opening a share link in a private window shows the Seat view with only that guest's data (PRD 12.2 FR-13). Paste the evidence.
Commit: "T-26: share link".
```

### Task 30: Home page, navigation and hero (DESIGN 10.2, 10.3)

```text
TASK 30: Home page, navigation and hero (DESIGN.md; not in the PRD schedule, do it after the protected items in PRD 13.3)
Start: read DESIGN.md and docs/PRD.md in full, then run the Task Start Protocol in AGENTS.md. Do not begin any other task.
Sections: DESIGN 1, 2, 6, 7, 10.1 to 10.3, 11, 14.4. PRD 9.9, 6.7.

Build:
- Navigation (DESIGN 10.2): mark and wordmark per DESIGN 2, links How it works, Views, Solver, AWS, Ghost GitHub button, Primary compact "Open demo wedding"; mobile menu sheet.
- Hero (DESIGN 10.3): headline, lead, buttons and note with the exact copy; the real HallEngine on a blush mat with the demo plan loaded and the five view pills active; picture-in-picture seat view of Dadi (guest Kamla Devi, G0201) read from the plan, never hard-coded; the compact Table 05 card.
- The one orchestrated motion from DESIGN 6: canvas fade 300 ms, camera glide Mandap to Side angle in 3.2 s, lights rise, cards appear once; then a 3 degree azimuth drift that stops on any pointer input.
- Reduced motion: a single static frame with the cards visible. Mobile: the canvas is interactive only after tapping "Explore the hall". Fallback when WebGL is unavailable: a screenshot captured at 2x with the same camera preset and a "Load the live hall" button.
- "Open demo wedding" opens the app workspace with the demo event.

Do not: use stock images, gradients, emoji, uppercase eyebrow labels or trailing arrows (DESIGN 1).
Skills: grill-me, impeccable (`critique`, `typeset`, `layout`, `adapt`, `polish`).
Acceptance: the DESIGN 15 items for the hero (real 3D hall on desktop, one non-user-triggered animation, reduced motion) pass. Provide screenshots at 1440, 1024, 768 and 390 px.
Commit: "Task 30: home hero".
```

### Task 31: Home page, the problem and five views (DESIGN 10.4, 10.5)

```text
TASK 31: Home page, the problem and five views (DESIGN 10.4, 10.5)
Start: read DESIGN.md and docs/PRD.md in full, then run the Task Start Protocol in AGENTS.md. Do not begin any other task.
Sections: DESIGN 10.4, 10.5, 11. PRD 6.1, 6.7, 5.7.

STOP FIRST (gap G4): DESIGN 10.4 shows a "by hand" plan beside the Vivaha plan but does not say where it comes from. Ask me: (a) a fixed fixture assignment file in data/, or (b) a pre-rendered screenshot. Wait for my answer.

Build:
- The problem section: headline, body copy, the before and after Top view with winter overlay and a draggable divider (handle 44 px, moves with pointer and arrow keys), two pins in plain words with values taken from data, and the supply and demand bars bound to the demo scarcity report.
- Five views section: sticky canvas on the right (7 columns, 560 px) and five entries on the left with the headings and lines from DESIGN 10.5; the canvas flies to the matching pose with the PRD flight rules when an entry reaches 40% of the viewport; gold bar on the active entry; no numbers.
- Tablet: a tab row with one canvas. Mobile: a swipeable row of five screenshots (DESIGN 11). Reduced motion: flights become cuts.

Do not: autoplay anything in these sections (DESIGN 6); hard-code numbers that come from the plan.
Skills: grill-me, impeccable (`critique`, `layout`, `adapt`).
Acceptance: DESIGN 15 items for these sections pass; screenshots at 1440, 1024, 768, 390 px.
Commit: "Task 31: home problem and views".
```

### Task 32: Home page, stand at any seat and the solver (DESIGN 10.6, 10.7)

```text
TASK 32: Home page, stand at any seat and the solver (DESIGN 10.6, 10.7)
Start: read DESIGN.md and docs/PRD.md in full, then run the Task Start Protocol in AGENTS.md. Do not begin any other task.
Sections: DESIGN 8.7, 8.12, 10.6, 10.7. PRD 6.5, 6.6, 7.3, 7.4.

Build:
- Stand at any seat: live seat view canvas (16:10, radius 28 px) with the HUD from DESIGN 8.7; headline and copy from DESIGN 10.6; the view scale bar with the four turn-angle bands (Front 0 to 45, Side 46 to 100, Over the shoulder 101 to 140, Back turned 140 to 180) and a maroon marker that moves with the current seat; two live thumbnails Table 05 seat 1 and Table 05 seat 6 with their real computed view badge and score.
- The solver: headline from DESIGN 10.7; a real two-column data table (header row, DESIGN 8.12 style) with "Never broken" (hard constraints of PRD 7.3 in plain words) and "Balanced" (soft terms of PRD 7.4 in plain words); a stacked horizontal bar per priority group bound to the plan's scarcity report (warm in --heat-warm, the rest in --line); the determinism note.

Do not: use two identical cards instead of the table; hard-code scores (take them from shared viewScore).
Skills: grill-me, impeccable (`critique`, `typeset`, `harden`).
Acceptance: the scale marker and the thumbnails match PRD 6.10 values (S00 front about 90, S05 back turned about 47); DESIGN 15 items pass; screenshots at 1440 and 390 px.
Commit: "Task 32: home seat and solver".
```

### Task 33: Home page, late RSVP, AWS, share link, closing band, footer (DESIGN 10.8 to 10.12)

```text
TASK 33: Home page, late RSVP, built on AWS, guest share link, closing band, footer (DESIGN 10.8 to 10.12)
Start: read DESIGN.md and docs/PRD.md in full, then run the Task Start Protocol in AGENTS.md. Do not begin any other task.
Sections: DESIGN 7, 8.8, 10.8 to 10.12, 13. PRD 8.1, 8.2, 13.3.

Build:
- Late RSVP: three numbered steps with 32 px blush-mat circles; before and after Top view thumbnails with gold glow on moved seats; the result sentence bound to the real `movedGuests` of late-01; the Secondary button "Run this repair in the demo".
- Built on AWS: full-width surface band with the horizontal diagram of DESIGN 10.9 built in code (not with archify): nodes in --ivory with a 1.5 px --blush border, the Step Functions node larger with the five stages inside, maroon lines; the copy; the one-time replay of the five stages over 2.5 s when it enters the viewport; the "Built for Winter Hacks 2026 with AWS Builder Center" chip.
- Guest share link: copy, phone frame with the share page, QR, button "Open a sample guest link".
- Closing band (maroon, gold rule, ivory button and the ghost-on-dark button) and the footer with the three columns and texts from DESIGN 10.11 and 10.12.

Do not: add testimonials, pricing, or any section DESIGN 10.1 does not list; recolour AWS icons if you use them.
Skills: grill-me, impeccable (`critique`, `polish`, `adapt`).
Acceptance: DESIGN 15 items pass, including only one autoplay below the hero (the AWS replay); screenshots at 1440 and 390 px.
Commit: "Task 33: home lower sections".
```

### Task 34: Polish (T-27)

```text
TASK 34 (PRD T-27): Polish: loading splash, performance, mobile, accessibility
Start: read DESIGN.md and docs/PRD.md in full, then run the Task Start Protocol in AGENTS.md. Do not begin any other task.
Sections: PRD 5.6, 6.9, 9.4, 9.8, 9.9, 12.3, 12.4, 12.5. DESIGN 11, 12, 15.

Build:
- Branded splash with a byte-counting asset progress bar, then fade into the Side Angle view (PRD 9.9).
- Performance pass against the PRD 5.6 budgets and the PRD 12.3 targets: draw calls, triangles, asset size, no frame over 50 ms during a flight on Low. Print the numbers.
- Mobile: bottom sheets, D-pad shown by default in Seat view, Low quality by default, 44 px targets.
- Accessibility pass of PRD 9.8 and DESIGN 12: keyboard-only path from Solve to Seat view and out, live regions, reduced motion cuts, contrast pairs from DESIGN 3.3.
- WebGL lost or unsupported: the SVG Top view fallback with the same cards (P1, PRD 6.9 and 9.9).

Do not: add new features; trade away accessibility for speed.
Skills: grill-me, ponytail, impeccable (`audit`, `harden`, `adapt`, `polish`).
Acceptance (T-27): keyboard-only path works; budgets met or listed with numbers; "30 fps or more on a phone at Low" is "needs human" until I test on a device. Paste the evidence.
Commit: "T-27: polish".
```

### Task 35: README, architecture diagram, writeup, ASSETS.md (T-28)

```text
TASK 35 (PRD T-28): README, architecture diagram, writeup, ASSETS.md
Start: read DESIGN.md and docs/PRD.md in full, then run the Task Start Protocol in AGENTS.md. Do not begin any other task.
Sections: PRD 8.1, 8.2, 13.4, 13.5, 14.4.

Build:
- README following the PRD 13.5 outline: one-paragraph pitch, screenshots of the five views, architecture diagram, quick start (`npm i`, `npm run dev`, mock mode), AWS deployment steps (`sam deploy`, Amplify variables), how the solver works with the constraint list, demo data and deltas, tests, credits and licences.
- docs/architecture.png made with the archify skill. It must match PRD 8.1 and show only those services: Amplify Hosting, API Gateway, Lambda, Step Functions, DynamoDB (and the browser).
- Writeup under 500 words with the items listed in PRD 13.5.
- docs/ASSETS.md complete: every asset with source and licence, and credit to `stadium-seat-view` (MIT) if code was reused. Credit any CC-BY asset in the README too.
- A short rehearsal note of the demo script in PRD 13.4 that lists, for each timed shot, the screen and action it needs.

Do not: record the video, submit the form or make the repo public: those are mine.
Skills: grill-me, archify.
Acceptance (T-28): the items of PRD 13.5 that code can do exist. List separately the ones that are mine: public repo, live URL without login, video under 3 minutes, student verification, form sent at least 2 hours before Dec 20 midnight IST.
Commit: "T-28: docs and submission package".
```

### Task 36: Final QA and release gate (Gate 4)

```text
TASK 36: Final QA and release gate (PRD 12, DESIGN 15)
Start: read DESIGN.md and docs/PRD.md in full, then run the Task Start Protocol in AGENTS.md. Do not begin any other task.
Sections: PRD 11.6, 12.1 to 12.6, 13.3. DESIGN 15.

Do (review only, no new features):
1. Run all unit, property and contract tests; paste the totals.
2. Walk the PRD 12.2 acceptance matrix for FR-01 to FR-15. For each row write pass, fail or "needs human", with evidence.
3. Walk the PRD 12.5 manual QA checklist and the DESIGN 15 checklist the same way. Never mark pass without evidence.
4. Run Gate 4: `/ponytail-audit`, archify diagnosis (optional), `npx impeccable detect`, `/impeccable audit`, `/impeccable critique` on the home page and the workspace.
5. Fix only items that break a PRD or DESIGN rule or are real bugs. Everything else goes into the report.
6. Check the PRD 12.6 release gate list and say which conditions are met. I tag the release.

Skills: all review skills as in Part B2.
Acceptance: a table of every checked item with its status and evidence, and a short list of what is still "needs human".
Commit: "Task 36: final QA fixes" (only if you changed code).
```

---

## Part E: What only you can do (from the PRD)

1. Student verification on AWS Builder Center before Dec 17, 8 AM IST. Ask the organizers on Discord about pre-event coding and reuse of an open-source repo (PRD 2.5, 13.1).
2. Create the AWS account and run `aws configure`. Run `sam deploy --guided` (Task 27).
3. Connect the GitHub repo in the Amplify console (Task 28).
4. Test Low preset on a real phone and the share link on a phone (Tasks 29, 34).
5. Record the demo video (3:00 or less) on the live URL, using the script in PRD 13.4. Submit the form at least 2 hours before Dec 20 midnight IST (PRD 13.5).
