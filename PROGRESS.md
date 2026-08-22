# Progress Log

Milestone-by-milestone record of autonomous implementation, with verification
evidence. Gates: `pnpm build` (strict TS) · `pnpm lint` · `pnpm test` (headless).

## M0 — Verification harness & baseline ✅

**Goal:** make the codebase self-verifying before building on it.

- Installed **Lune 0.10.5** globally via rokit (`rokit add --global lune-org/lune`).
- Built `tools/lune/run_tests.luau` + `tools/lune/__dsh_shim.luau`: a headless runner that
  patches compiled `out/**` headers (RuntimeLib require → filesystem shim), injects fake
  Roblox globals (`game`, `Color3`), resolves rbxtsc's exact `TS.import` shapes
  (ReplicatedStorage.TS→shared, ServerScriptService.TS→server, ServerStorage.TSTests→tests,
  script.Parent siblings), and executes suites compiled from `src/tests/**` into `out/tests`
  (mapped to inert ServerStorage so nothing ships).
- Added `src/tests/framework.ts` (describe/it/beforeEach/expect, plain-string assertions).
- Added `src/shared/hash.ts` (exact FNV-1a over canonical text — the future determinism
  contract for replays/settlement) and node-level `debugBuffers()` accessors plus
  `FactoryGrid.getSchemaNextId()` and `Simulation.stepOnce()` for hashing/driving.
- **Fixed a real design flaw found by the harness:** the original demo layout deadlocked —
  the strict-latch SmartSplitter on a mixed ingot+wafer belt head-of-line blocked when
  Assembler A's ingot buffer filled, permanently starving A of wafers (neural output fell to
  1 per 6 sim-minutes, chips 0). Rebuilt `DemoFactory` v2: surplus now drains through an
  OverflowValve to a spot terminal; splitter only routes chips toward B. Same 8 node types,
  no deadlock possible.
- Converted legacy `.eslintrc` → flat `eslint.config.mjs` (ESLint 10) via FlatCompat.

**Evidence:** `29 passed, 0 failed across 7 suites`; goldens stable across runs:
`demo_factory_600 = e674dd987dbe3488`, `demo_factory_3600 = 76002210eae56b00`;
throughput floor: neural=33, soldIngots=23 per 6 sim-minutes.

**Commands:** `pnpm build` · `pnpm lint` · `pnpm test` · regenerate goldens only deliberately
with `pnpm test:update-goldens`.

## M1 — Build mode & plots ✅ (central + 2 workers)

**Central:** `shared/plot.ts` region math · `RemoteGuard` (type/range/rate choke point) ·
`BuildService` (place/remove/configure/batch validation chain, id-preserving splitter
reconfiguration via `FactoryGrid.replaceConfig`) · `PlotService` (8×32×32 plots, floors/
borders/signs geometry, assignment) · `Simulation` multi-grid heartbeat · `Broadcaster v2`
(per-player subscriptions: own plot always + visited plot; delta snapshots; full resync
every 50 snaps) · inspect remote (`debugBuffers` → panel data).

**Workers (OpenCode ox-alpha):**
- `wt/build-ui` → BuildController: hotbar 1–8, R rotate, drag-paint for conveyors,
  X delete mode, ghost validity (own-plot bounds + cached occupancy), tag-correlated
  BuildResult flashes. Gates PASS.
- `wt/inspect` → InspectController: click-to-inspect panel with live poll, plus spec
  helpers. Gates PASS (46/0 in-tree).

**Race fixed post-merge:** server re-announces PlotAssignment+layout after 3 s — remotes
fired before client scripts connect are dropped otherwise.

## M2 central (services landed; content expansion pending)

- `EconomyService`: single ledger — banked/vault split, VAULT_CAP, applied-delta audit
  ring (conservation test caught pre-cap audit amounts — real bug, fixed).
- `TechService`: unlock DAG gating kinds/recipes through BuildService hook.
- `PlayerProfile`: DataStore with transparent session-memory fallback + migrations +
  BindToClose flush.

**Evidence:** `53 passed / 0 failed across 14 suites`; build/lint/rojo green.

## Security fixes from worker fuzzing (M2 window)

Worker `wt/fuzz` delivered a 10-suite hostile-input gauntlet and flagged 4 real holes;
all fixed centrally with regression tests flipped to assert fixed behavior:

1. **NaN config poisoning** — NaN speed passed `v <= 0 || v > 20` checks into live
   schemas, silently jamming belts. RemoteGuard now tests NaN/±inf explicitly.
2. **Negative-zero key fork** — `-0` survived int validation and stringified as
   "-0,z", forking occupancy so one cell held two nodes. Now normalized to 0.
3. **Duplicate splitter rules** — rule lists accepted the same item type twice.
   Now rejected; previous rules preserved.
4. **Junk-config silent placement** — invalid configs dropped wholesale while the
   placement proceeded with defaults. Now rejects the whole request ("bad_config").

Also hardened: `RemoteGuard.int` restores strict integer-only semantics
(NaN-hardening initially regressed fractional acceptance — caught by suite within one run).

**Evidence:** `63 passed / 0 failed across 19 suites` (10 new fuzz suites).

## Content expansion + combat core (M2/M4)

- **Worker `wt/content`:** 25 items / 21 recipes / 7 tech tiers incl. munitions branch,
  with catalog-integrity + gate-attribution specs. Flagged ContractManager tier-table gap —
  fixed at merge (tier 4/5 rows added).
- **Combat core (central):** `shared/rng.ts` deterministic PRNG (replaces Roblox Random so
  replays are platform-stable), A*/flow-field pathfinding with destructible-cost cells,
  `RaidInstance` tick sim (rate-limited belt-fed defenses, mortar/arc splash, unit triangle),
  `DefenseService` audit waves with repair billing.
- **Real bugs found by tests during integration:** ammo burned before target acquisition;
  missing rate-limiting; survival metric divided by survivors instead of spawned wave.
  All fixed; counter triangle now holds at equal credit cost.

**Evidence:** `83 passed / 0 failed across 26 suites`.

## M5/M6 wave launched

- Central surface: Spy/Raid remote names + payload types committed.
- Workers: `wt/hud` (economy bar, vault collect, tech panel), `wt/espionage`
  (trespass/scan/detain/brig — crashed on OpenCode db lock, queued for relaunch),
  `wt/raids` (scout/plan/launch/settlement idempotency).
- Onboarding starter kit: every fresh plot gets HQ + working ore line wired to its
  owner's contract pipeline.

## M6 + HUD merged

- `wt/raids`: RaidService (±25% scout band w/ AI-fortress padding, shields, daily caps,
  deterministic settlement, idempotent transaction keys) — 101/101 in-tree.
- `wt/hud`: economy top bar (credits/vault/valuation), COLLECT, tech panel with live
  affordability, humanized toasts — 91/91 in-tree.
