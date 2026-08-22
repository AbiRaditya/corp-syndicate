# The Corporate Syndicate

A factory automation game core for Roblox, built with [roblox-ts](https://roblox-ts.com/).
Factorio-style spatial routing, bottleneck identification, and throughput optimization in a
high-tech corporate manufacturing setting.

The factory is a **server-computed network of logic nodes** — no item physics, no constraints.
Clients only render interpolated state. See [ARCHITECTURE.md](ARCHITECTURE.md) for the data
schemas, the conveyor flow algorithm, and the assembler state machine, and [GDD.md](GDD.md) for
the full game design: corporate valuation meta, world leaderboard, and tower-defense PvP raids.

## Systems

- **Nodes:** Extractors, Conveyors, Processors, Assemblers, Smart Splitters, Overflow Valves,
  Load Balancers, Delivery Terminals — all grid-placed, rotation-aware, connected by validated
  port links ([src/server/factory/](src/server/factory/)).
- **Deterministic simulation:** fixed 10 Hz tick, downstream-first update order
  ([Simulation.ts](src/server/factory/Simulation.ts)).
- **Dynamic contracts:** IPM profiling and scaled production demands
  ([src/server/contracts/](src/server/contracts/)).
- **Replication:** 5 Hz packed snapshots, client-side interpolation and bottleneck
  visualization ([src/client/](src/client/)).

## Getting started

```bash
pnpm install
pnpm build        # compile TypeScript → Luau (or: pnpm watch)
rojo build -o "corp-syndicate.rbxlx"
```

Open `corp-syndicate.rbxlx` in Roblox Studio and start the Rojo server for live sync:

```bash
rojo serve
```

Press **Play** — the server boots a demo factory exercising every node type, and the HUD shows
contracts, credits, and live items-per-minute. Status lights mark machines as
processing (green), starved (yellow), or blocked (red).

For more help, check out [the Rojo documentation](https://rojo.space/docs).
