# The Corporate Syndicate — Game Design & Build Plan

From the current engine demo to a live Roblox game: **Factorio-style logistics mastery, reframed
as growing your corporation to #1 in the world, with PvP hostile takeovers fought as tower
defense — funded by the money your factory earns.**

This document defines what to build, the architecture for each system, and acceptance criteria
per milestone. Engine internals are documented in [ARCHITECTURE.md](ARCHITECTURE.md).

---

## 1. Vision & pillars

> *Build the machine that builds your empire — then defend it.*

1. **Logistics is the skill ceiling.** Throughput, routing, and bottleneck hunting are the core
   competency, exactly like Factorio. Nothing in the meta-game bypasses factory skill.
2. **The corporation is the scoreboard.** Everything you do compounds into one number —
   **Corporate Valuation** — and one global answer: *who is the biggest corporation in the world?*
3. **One layout, two jobs.** Your corporation is not just a Factorio-style money machine — it
   *is* your base, and it can be attacked. Raids play out on your factory floor; turrets are
   factory machines that consume belt-fed ammo. Every cell spent on walls is a cell not earning,
   so the core strategic problem of the whole game is: **build the most profitable logistics
   network that is simultaneously an impenetrable fortress.**
4. **Losing is expensive, never fatal.** Raids steal capped, uncollected profits — never
   layouts, never tech. Nobody logs in to a deleted factory.

### The three loops

| Loop | Cadence | Activity | Payoff |
|---|---|---|---|
| **Logistics** | seconds–minutes | Place belts/machines, fix bottlenecks, balance ratios | IPM goes up |
| **Corporate** | per session | Fulfill contracts, unlock tech, expand plot | Credits → Valuation |
| **Domination** | days–weeks | Spy on rivals, jail intruders, raid corporations, defend your floor; climb the world leaderboard | Rank, intel, loot, seasons |

Money flows in a circle: **factory → contracts → credits → (expansion | tech | turrets+ammo |
raid waves) → bigger factory / stolen credits → valuation → rank.**

---

## 2. Game systems

### 2.1 World & plots

- One Roblox server hosts **6–8 players**, each owning a **plot**: a fixed grid region
  (start 32×32 cells, expandable to 64×64 by purchasing district permits).
- Plots are islands in a shared "corporate district" skybox world; players can walk onto each
  other's plots to look around — which is also how **spying** works (§2.7). A central
  **Exchange Plaza** holds leaderboards, contract boards, the raid terminal, and the bail office.
- The factory simulation is per-plot but runs in one shared deterministic tick
  (existing `Simulation` + `FactoryGrid`, one grid instance per plot).
- **Offline:** factories pause. A capped "overnight ledger" pays a fraction of demonstrated IPM
  (e.g. 4h × 25%) on next login, so layouts matter but 24/7 uptime isn't required.

### 2.2 Build mode (the missing core interaction)

The server placement API already exists (`FactoryGrid.place/remove`); this is the client and the
validated remote in front of it.

- **Hotbar** of unlocked node types; **ghost preview** snapped to the grid, green/red for
  valid/invalid; **R** rotates; click places, click-drag paints belt runs; **X** deletes
  (80% refund). Mobile: tap-to-place with a confirm button.
- Every action is a request: `PlaceNode(kind, cell, rotation, config)` →
  server validates **ownership, occupancy, unlock state, funds** → mutates grid → broadcasts
  layout delta. The client predicts nothing but the ghost; the layout you see is always the
  server's.
- Splitter rule editor: click a Smart Splitter → simple UI listing `IF item THEN exit` rows.
- Inspection: click any machine → live panel (state, buffers, recipe, throughput in/out) — the
  bottleneck-hunting tool.

### 2.3 Tech tree & content expansion

Credits buy **R&D**, which gates content. Target content for launch:

- **Items:** ≥ 24 across 5 tiers (4 raws → smelted → components → products → flagship products),
  plus a **munitions branch** (casings, propellant, ammo crates, shells) feeding defense.
- **Recipes:** ≥ 18 processor/assembler recipes. Higher tiers demand wider ratios (e.g.
  flagship "Quantum Ledger": 4 NeuralProcessor + 2 SyntheticTissue + 1 Microchip, 30s).
- **Infrastructure unlocks:** belt Mk2/Mk3 (speed), splitters/balancers/valves (already built),
  underground belts, storage silo (buffer node), plot expansions.
- **Defense unlocks:** turret types, walls, HQ armor tiers (see 2.5).

Rule: *tech never raises output per machine for free* — it unlocks options; throughput still
comes from layout.

### 2.4 Economy, valuation & the world leaderboard

- **Credits**: earned from contracts (existing system) and raid loot. Spent on construction,
  tech, ammo logistics, and raid waves.
- **The Vault:** contract payouts land in an **uncollected vault** on your HQ; you collect
  manually (or auto-collect slowly). *Only vault credits are raid-lootable* — banked credits are
  safe. This creates the collect-or-risk-it tension and bounds raid losses.
- **Corporate Valuation** (the score):
  `valuation = bankedCredits + Σ(installed node cost) + techSpend + 0.1 × lifetimeContractValue`
- **World leaderboard:** OrderedDataStore keyed on valuation, top-100 board in the Exchange
  Plaza + in-game rank badge. **Seasons** (8 weeks): valuation soft-resets to 10%, season
  champions get permanent cosmetic monuments. This is the "biggest in the world" fantasy with a
  reason to keep playing.

### 2.5 Defense layer (tower defense, on your own floor)

Defense pieces are **factory nodes** — same grid, same schemas, same tick:

| Node | Role | Feed |
|---|---|---|
| **HQ Core** | The objective. Holds the vault; raid ends if destroyed (loot multiplier ↑) | — |
| **Gun Turret** | Single-target DPS, 5-cell range | consumes Ammo Crates from a belt input port |
| **Mortar** | AoE vs swarms, 8-cell range, min range 3 | consumes Shells |
| **Arc Pylon** | Chain damage vs clustered fast units, short range | consumes Charge Cells |
| **Barrier Wall** | Cheap, high HP, no attack — shapes pathing | — |

- **Turrets starve like assemblers.** No ammo on the belt → turret sits yellow and silent. Your
  munitions production line and its routing (splitters feeding turret rows, overflow valves
  topping up forward positions) **is** the defense meta.
- Attackers path from fixed **ingress gates** on the plot edge toward the HQ (A* over the grid;
  walls and machines are obstacles with HP — attackers chew through the cheapest path).
  Machines damaged in raids auto-restore afterward for a repair fee; layouts are never lost.
- **Defense rents space from the economy.** There is no separate "defense zone": turrets,
  walls, and munitions belts occupy plot cells and belt throughput that could be earning
  credits. The efficient-vs-impenetrable tradeoff is decided cell by cell, and the best layouts
  make one structure do both jobs (a munitions corridor that doubles as a chokepoint).
- **PvE waves first:** scheduled "Regulatory Audits" (NPC waves scaling with valuation) teach
  defense before any player can be raided, and remain the solo defense content.

### 2.6 PvP: hostile takeovers (async, Clash-of-Clans style)

**There is no live player-vs-player combat.** Like Clash of Clans, an attack always runs
against a snapshot of the defender's corporation — the defender never needs to be online, and
the attacker never fights a live human. Built on the engine's determinism (fair offline
defense, free replays, verifiable results):

1. **Scout:** at the raid terminal, pay a fee → matchmaking returns 3 targets in your valuation
   band (±25%), shown as read-only plot previews with estimated defense power and vault size.
   A fresh **intel report** from a successful spy run (§2.7) upgrades a target's preview to
   full detail — exact turret tiers, ammo stocks, and vault contents.
2. **Plan:** buy an attack force with credits. Unit triangle:
   **Repo Drones** (fast swarm; countered by Mortars) · **Litigation Mechs** (tanky;
   countered by sustained Gun Turret DPS) · **Hostile Auditors** (prioritize attacking turrets;
   countered by walls and Arc Pylons). Choose ingress gate(s) and wave order.
3. **Simulate:** the attacker's server loads the defender's **raid snapshot** (layout + ammo
   stocks + belt state — it's just `FactoryGridSchema` + buffer state) and runs the raid as a
   seeded deterministic sim *with the defender's factory live* — belts keep delivering ammo
   mid-raid. The attacker watches it play out and may trigger wave 2/3 timing; that input is
   recorded.
4. **Settle:** loot = `min(20% of defender's vault, band cap)`, doubled share if HQ destroyed.
   Results + the replay seed are written to the defender's profile (DataStore) and pushed via
   MessagingService if online. The defender watches the **exact replay** (re-run the seed) to
   learn what broke.
5. **Protections:** 12h shield after being raided; new-corp immunity below a valuation floor;
   max 3 outgoing raids/day; one revenge raid per incoming raid ignores the shield;
   no credit purchases with Robux, ever — PvP power is earned production only.

### 2.7 Espionage, spotting & the jail

Scouting from the raid terminal gives you estimates; **walking the target's floor yourself
gives you the truth — at a price.**

- **Spying:** enter a rival's plot on foot and use the **Corporate Espionage scanner**: stand
  near their HQ, turrets, or munitions lines while a scan meter fills (≈10s per subject, line
  of sight required, you are rooted while scanning). A completed run produces an **intel
  report**: exact layout, turret tiers, ammo stocks, and vault contents, consumable in the raid
  planner (§2.6). Intel goes **stale** the moment the defender edits their layout.
- **Trespass rules:** stepping onto a foreign plot shows an explicit warning — *you are
  trespassing; if spotted you can be detained.* Scanning emits **suspicion pings** to the
  owner's HUD and minimap, so spying on an online owner is cat-and-mouse: scans root you,
  sprinting cancels the scan, and crossing back over the plot border ends the pursuit.
- **Spotting & detention:** an **online owner** who reaches a trespasser can hold a 2-second
  **Detain** prompt at close range to arrest them. Offline owners cannot detain — sleeping
  corporations are safe to case, but their vaults are also lighter (no fresh production).
- **The jail:** every HQ includes a visible **brig holding multiple prisoners** (4 cells,
  upgradable to 8). Detained spies sit out a real-time sentence (10–20 min, scaled by how much
  they scanned) inside the cell, visible to every visitor — a public trophy wall. The jailed
  state is profile-backed, so it persists across servers and rejoins: no spying, no raiding,
  no vault collection until release. Their factory at home keeps producing — jail removes PvP
  verbs, never core play.
- **Bail:** a prisoner can buy instant freedom; the bail fee is paid **into the jailer's
  vault**. Catching spies is itself a revenue stream — active defense literally pays.
- **Design intent:** spying puts real player presence on rival plots, gives online defenders an
  active counterplay verb (spot → chase → detain), and feeds raids with imperfect, decaying
  information instead of perfect map knowledge.

### 2.8 Onboarding

Scripted first 20 minutes on a starter plot: place extractor → belt → processor → terminal →
first contract completes → collect vault → buy assembler tech → first audit wave (PvE) with two
free turrets. Each beat gated by doing, not reading. Target: first contract within 8 minutes.

---

## 3. Technical architecture

### 3.1 What already exists (the foundation)

| Engine piece | Status | Reused for |
|---|---|---|
| Deterministic 10Hz sim, downstream-first ordering | ✅ built | everything incl. raid sim & replays |
| Grid/ports/links, validated placement API | ✅ built | build mode backend, defense nodes |
| 8 node types with FSMs & backpressure | ✅ built | turrets are new `FactoryNode` subclasses |
| Belt math (no physics) + 5Hz packed snapshots + client interpolation | ✅ built | extended with per-plot interest management |
| Contracts, IPM profiler, HUD | ✅ built | becomes per-player; payouts → vault |
| `PlacedNodeSchema`/`FactoryGridSchema` serialization | ✅ built | DataStore saves & raid snapshots |

### 3.2 Server services (new)

```
PlayerSession ──► ProfileService (DataStore: profile = save + economy + tech + raid log)
      │
      ├─► PlotService        assigns plot region ↔ FactoryGrid instance, visit rights
      ├─► BuildService       remotes: Place/Remove/ConfigureRules → validate → grid → delta
      ├─► EconomyService     vault, banked credits, costs, refunds, repair fees (single ledger,
      │                      every mutation logged — the anti-exploit choke point)
      ├─► TechService        unlock graph, gates BuildService kinds + recipe ids
      ├─► ContractService    existing ContractManager per player, payouts → vault
      ├─► ValuationService   recompute on economy events → OrderedDataStore leaderboard
      ├─► DefenseService     PvE wave scheduler, raid-time combat orchestration
      ├─► RaidService        scouting (snapshot fetch), raid session lifecycle, settlement
      │                      (DataStore transactions + MessagingService notify)
      ├─► EspionageService   trespass tracking, scan sessions → intel reports, suspicion pings,
      │                      detain validation, brig occupancy, sentences & bail
      └─► ReplicationService Broadcaster + interest management (see 3.4)
```

Client controllers mirror them: `BuildController` (ghost/hotbar), `InspectController`,
`RaidController` (planning UI + spectate), `SpyController` (scanner, suspicion pings, detain
prompt), `HudController`, `PlotCamera`.

### 3.3 Combat sim (the key new engine module)

Shared, pure-logic, zero-physics — same philosophy as belts:

- **Units** are `(unitType, hp, cell, progress ∈ [0,1], pathIndex)` — the conveyor-item math
  applied to walkers. Speeds in cells/sec, quantized to ticks.
- **Pathing:** A* over the plot grid where cost = base + (nodeHP / unitDPS) for destructible
  cells; recompute only when topology changes (a wall falls). Cached flow-field per ingress
  gate as optimization.
- **Turrets** tick like machines: acquire target (nearest unit to HQ within range), spend 1 ammo
  per shot from their input buffer, fixed ticks-per-shot. Starved turret = yellow, silent.
- **Determinism:** raid = `(defender snapshot, attacker plan, seed)`. Same triple ⇒ identical
  outcome. Replay = re-run; result verification = re-run and compare hash. State hash function
  ships in the engine for tests, replays, and server-side validation of settlements.
- Raids run inside a dedicated `RaidInstance` (separate grid copy + sim), never touching the
  live defender plot.

### 3.4 Replication & interest management

Current `FireAllClients` everything must become subscription-based before multi-plot servers:

- Client subscribes to **own plot always** + the plot currently viewed/visited.
- Snapshots delta-encoded per plot (only conveyors whose item lists changed; machine states as
  changed-id list). Budget: **≤ 10 KB/s per subscribed plot** at 500 nodes.
- Raid spectating = subscription to the `RaidInstance` feed (units + turret events + damage).

### 3.5 Persistence

- **ProfileService pattern** (session-locked DataStore profiles) — one profile per player:
  `{ schemaVersion, grid: FactoryGridSchema, banked, vault, tech: unlockedIds[], stats,
  raidLog[], shieldUntil, jail: { until, jailedBy }, intelReports[], seasonId }`.
- Versioned with explicit migration functions (`v1→v2…`); schema version mismatches never crash
  a load.
- Saves: on interval (60s), on plot edit (debounced), on leave, via `BindToClose`.
- Raid snapshots: stored copy of the defender's serialized state, refreshed on save; raids hit
  the snapshot, settlement applies only vault deltas to the live profile (idempotent,
  transaction-keyed so a crashed raid can't double-loot).

### 3.6 Performance budgets (hard limits, tested in CI)

| Budget | Limit |
|---|---|
| Sim tick, 8 plots × 500 nodes | ≤ 6 ms avg, ≤ 12 ms p99 on Heartbeat thread |
| Raid sim tick (factory + 60 units + 20 turrets) | ≤ 3 ms additional |
| Replication per client | ≤ 25 KB/s total |
| Client render, 800 visible items | ≥ 60 fps on mid desktop, ≥ 30 fps mobile (pooled parts, no per-item Instances churn beyond pool growth) |
| Profile size | ≤ 200 KB serialized (64×64 plot ≈ 4096 nodes max) |

### 3.7 Testing & anti-exploit

- **Golden-state tests:** run fixed layouts N ticks, compare state hash — the determinism
  contract, run in CI (Lune or run-in-roblox) on every PR. Belt compression, assembler ratios,
  valve/balancer distribution, and full raids all testable this way.
- **Remote fuzzing:** every remote rejects malformed/out-of-bounds/unaffordable/foreign-plot
  input; economy mutations only via EconomyService ledger.
- Server-authoritative everything; the client owns only ghosts, camera, and UI.

---

## 4. Milestones & acceptance criteria

Each milestone is shippable to a test universe. ✅-able criteria only.

### M1 — Build Mode & plots *(size: L)* → "it's a sandbox game"

- [ ] Player spawns onto an owned 32×32 plot; visiting another plot shows it read-only.
- [ ] Hotbar + ghost: green on valid cells, red on invalid (occupied / out of plot / locked /
      unaffordable), R rotates, drag paints belt runs, X deletes with 80% refund.
- [ ] All mutations server-validated; raw `FireServer` fuzzing (foreign plot, occupied cell,
      bogus kind/config, negative cells) is rejected without server error or state change.
- [ ] Splitter rule editor edits live rules; rules persist in the node's schema.
- [ ] Machine inspection panel shows state, buffers, recipe, and in/out rates updating live.
- [ ] Two players building simultaneously on different plots never see cross-plot layout or
      snapshot data (interest management v1).
- [ ] Sim + replication budgets hold with 8 plots × 200 nodes (automated perf test).

### M2 — Persistence, economy & tech *(size: M)* → "progress is real"

- [ ] Leave/rejoin restores layout, belt contents may reset but machines/banked/vault/tech
      restore exactly; kill-server test loses ≤ 60s of progress.
- [ ] Construction costs and refunds flow through one ledger; balance can never go negative
      (concurrent-spend test).
- [ ] Vault fills from contracts; manual collect moves vault → banked.
- [ ] Tech tree UI; locked nodes/recipes are unplaceable and unusable server-side; ≥ 24 items /
      ≥ 18 recipes / belt Mk2 / storage silo in content.
- [ ] Schema migration test: v1 profile loads in v2 code unchanged in behavior.
- [ ] Offline ledger pays capped earnings on login and says why.

### M3 — Valuation & world leaderboard *(size: S)* → "biggest in the world exists"

- [ ] Valuation recomputes on economy/build/tech events and matches the formula in audits.
- [ ] Global top-100 leaderboard (OrderedDataStore) updates within 60s across servers; Exchange
      Plaza board + personal rank badge render it.
- [ ] Season clock visible; season reset job soft-resets valuation to 10% and grants champion
      cosmetics (tested in staging universe).

### M4 — Defense layer, PvE *(size: L)* → "tower defense on your floor"

- [ ] HQ Core required (placed in onboarding), holds the vault, has HP and armor tiers.
- [ ] 3 turret types + walls placeable; turrets consume belt-fed ammo and starve exactly like
      assemblers (yellow, silent) when the munitions line stalls.
- [ ] Munitions branch (≥ 3 ammo recipes) added to tech tier 2+.
- [ ] "Regulatory Audit" PvE waves: scheduled, valuation-scaled, spawn at ingress gates, A*
      path biting through cheapest obstacles, damaged nodes auto-restore for a repair fee.
- [ ] Unit triangle verified by scripted tests: each unit type loses to its counter and beats
      its prey at equal credit cost (±15%).
- [ ] Golden-state test: identical audit wave + layout + seed ⇒ identical outcome hash, 100/100 runs.
- [ ] Combat perf budget holds (3.6).

### M5 — Espionage & the jail *(size: M)* → "rival plots become dangerous places"

- [ ] Entering a foreign plot shows the trespass warning and flags the visitor on the owner's HUD.
- [ ] Scanner only completes within range + line of sight of a valid subject (HQ, turret,
      munitions belt); a finished run writes an intel report to the spy's profile; the report
      goes stale the moment the defender edits their layout (and the planner refuses it).
- [ ] Suspicion pings reach online owners on scan start/complete; offline owners receive
      nothing and cannot detain (verified both ways).
- [ ] Detain: only the plot owner, only against a current trespasser on their own plot, at
      close range with a 2s held prompt. Success teleports the spy into a free brig cell.
- [ ] Brig holds multiple prisoners: 4 cells block a 5th detention until one frees; capacity
      upgrade to 8 works; prisoners are visible in cells to all visitors.
- [ ] Sentences persist across leave/rejoin and across servers (profile-backed); jailed players
      cannot spy, raid, or collect their vault anywhere, but their factory keeps producing.
- [ ] Bail releases instantly and credits the jailer's vault through the ledger (audited,
      idempotent, never negative).
- [ ] Anti-abuse fuzzing: detaining non-trespassers, detaining across plots, double-detains,
      and scan-spoofing remotes are all rejected without state change; a spy who crosses the
      plot border mid-pursuit cannot be detained.

### M6 — PvP hostile takeovers *(size: L)* → "the full fantasy"

- [ ] Raid terminal: scout fee → 3 targets in ±25% valuation band with preview + vault estimate.
- [ ] A valid intel report (M5) upgrades that target's preview to full detail — exact turret
      tiers, ammo stocks, vault contents; stale reports are refused with a clear reason.
- [ ] Attack planner: spend credits on waves/ingress; plan is validated server-side (band,
      daily limit, shield, immunity floor, affordability).
- [ ] Raid runs vs defender snapshot in an isolated `RaidInstance` with the defender's factory
      simulating live (ammo keeps arriving mid-raid); attacker spectates and times waves.
- [ ] Settlement: capped vault loot, idempotent under retry/crash (transaction key test);
      defender notified online (MessagingService) or on next login; repair state applied.
- [ ] Defender replay reproduces the raid exactly from `(snapshot, plan, seed)`.
- [ ] Shields, revenge raids, daily caps, and new-corp immunity all enforced server-side and
      fuzz-tested.
- [ ] Economy sim check: a credits-equal attacker vs prepared defender wins ≈ 40–50% (attacking
      must be a gamble, not an ATM) — tuned via automated raid batch runs.

### M7 — Live ops & retention *(size: M, ongoing)*

- [ ] Onboarding funnel instrumented; ≥ 60% of new players complete first contract (analytics).
- [ ] Season 1 ships: reset, rewards, balance pass from M6 batch-sim data.
- [ ] Monetization: cosmetics (belt/turret skins, plot décor) and convenience (extra save
      slots, longer offline ledger) only — **no purchasable credits/power** (PvP integrity).
- [ ] Crash-free sessions ≥ 99%; error reporting wired; kill-switch flags for raids and seasons.

---

## 5. Risks & mitigations

| Risk | Mitigation |
|---|---|
| Combat sim breaks determinism (the replay/settlement bedrock) | State-hash CI on every PR; no `pairs`-order or wall-clock dependence allowed in sim code (lint rule + review checklist) |
| Performance collapse at 8 × 4096-node plots | Hard budgets in CI; cap plot node count; flow-field caching; delta snapshots |
| Raids feel griefy → churn | Vault-only loot, caps, shields, immunity floor, PvE-only opt-out below a valuation line |
| Jail feels punishing / trespass confusion scares off exploration | Explicit consent warning at the plot border; sentences capped and always bailable; jail blocks PvP verbs, never factory play |
| DataStore loss/duplication on raids | Idempotent settlements, session-locked profiles, transaction keys |
| Content treadmill (Factorio depth is expensive) | Recipes/items are pure data (`recipes.ts`); seasons rotate contract weights before new content is needed |

## 6. Explicitly out of scope (v1)

Live co-op factories on one plot · real-time cross-server raids · power/fluid networks · trains
· player-to-player trading/market (huge exploit surface — revisit post-launch with the ledger
battle-tested) · NPC security guards that detect spies while the owner is offline (post-launch
candidate) · jailbreaks/rescue missions · mobile build parity beyond tap-to-place.
