# Testing The Corporate Syndicate

Everything below is verifiable in Roblox Studio in ~20 minutes. Automated evidence for
every system lives in `PROGRESS.md`; re-run anytime with `pnpm test`.

## 0) One-time setup
1. Open `corp-syndicate.rbxlx` in Studio (or `rojo serve` + connect the Rojo plugin to sync
   the latest build from `out/`).
2. Optional but recommended: **Game Settings → Security → Enable Studio Access to API
   Services**. With it ON, profiles + the world leaderboard persist (DataStore). With it
   OFF the game still runs fully in session-memory mode and tells you so in the output.

## 1) Tutorial (~6 min, first session only)
- On first spawn a tutorial card walks you through EVERY system: game purpose, each
  machine spotlighted in your plot (HQ, extractor drill, belts, processor, terminal),
  then DO-IT objectives: place an extractor, rotate with R, delete with X, COLLECT the
  vault, buy tech — each gated server-side by actually doing it.
- Machines are visually distinct by silhouette + color (teal drill, purple splitter wedge,
  yellow valve wheel, gold-ring citadel…); belt items scale and glow by tier.
- SKIP skips permanently (persists); RESTART replays from beat 1. Resume mid-tutorial on
  rejoin.

## 2) Smoke: world & plot claim (~2 min)
- Press Play. You should spawn on your own plot island (sign "CORP PLOT 1"), with a starter
  kit already placed: HQ core + an ore line feeding a delivery terminal.
- Output shows `[CorpSyndicate] <name> assigned plot 0` and `sim ticking`.
- Walk south to see the plaza strip; other plots are visible read-only.

## 3) Build mode (~5 min)
- Hotbar keys `1..8`: Extractor, Conveyor, Processor, Assembler, SmartSplitter,
  OverflowValve, LoadBalancer, DeliveryTerminal. `R` rotates; click places; hold-drag
  paints conveyor runs; `X` toggles delete mode.
- Ghost is green on valid/affordable cells, red otherwise. Placing charges credits through
  the ledger; deleting refunds 80%. Watch CREDITS in the top bar drop/refund.
- Try hostile stuff: place outside your plot, on occupied cells, or with empty treasury —
  every request must be rejected with a red flash and NO state change.
- Click any machine → inspector panel shows live buffers/states (polls every 0.5 s).
- Smart splitter: click one after placing → rule editor edits routing rules live.

## 4) Production loop (~5 min)
- Your starter line delivers Ferrite Ingots automatically; within ~2 minutes the HUD shows
  an active contract ("Deliver N× Ferrite Ingot…").
- Let it complete → VAULT increases (contract payouts land uncollected).
- Press COLLECT → vault moves into CREDITS.
- Press `T` → tech panel: buy "Programmatic Logistics" (150) → splitters/balancers/valves
  become placeable; "Automated Assembly" unlocks Assemblers.

## 5) Defense: Regulatory Audit (~5 min)
- Build walls around your HQ and a Gun Turret next to its belt-fed ammo line (Ammo Crates:
  munitions tech → casings/propellant lines). Starved turrets show YELLOW and stay silent —
  feed them or they're decoration.
- Every 8 minutes an audit wave spawns at your plot edges (scales with your valuation).
  Watch status lights, wall chewing, repair fees charged post-wave (output prints
  `[Audit] plot N: survived|HQ breached · repairs X`).

## 6) Raids vs snapshots (~3 min)
- Raid terminal actions are available via the RaidAction remote flow (UI panel if present):
  scout returns 3 targets in your ±25% valuation band (AI fortresses included), plan waves,
  launch. Settlement loot = min(20% vault, 5000), doubled if the HQ falls; same seed +
  snapshot + plan always replays identically (determinism is hash-tested).

## 7) Espionage & jail (multiplayer test)
- Second player (Test tab → 2-player local server) walks onto your plot → trespass warning;
  scanning near your HQ emits suspicion pings to you; you can detain them at close range →
  they sit in your brig for their sentence unless they pay bail (which lands in YOUR vault).

## 8) Persistence check (if API access ON)
- Build something, wait 60 s (autosave), stop the server, press Play again: layout,
  balances, tech restore. Kill-server mid-session loses ≤60 s of progress by design.

## In-engine self-test
Run `/selftest` (server command): remote round-trips, payload budgets, interest isolation
between two players, tick-budget measurement (8 plots × 200 nodes ≤ 6 ms avg target).
PASS/FAIL summary prints to output and mirrors to the HUD.

## Automated gates (what CI would run)
```bash
pnpm install && pnpm build && pnpm lint && pnpm test
pnpm test:update-goldens   # only when intentionally changing sim behavior
```
