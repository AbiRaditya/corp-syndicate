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
