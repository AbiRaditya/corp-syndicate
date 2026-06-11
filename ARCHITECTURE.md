# The Corporate Syndicate — Factory Architecture

A server-authoritative factory automation core for Roblox (roblox-ts). The factory is a
**distributed network of logic nodes**, not a collection of simulated objects:

- **Decoupled physics.** No item is ever a Part with physics. The server computes the entire
  factory state mathematically at a fixed tick rate; clients receive compact snapshots and
  render interpolated visuals ([Broadcaster.ts](src/server/replication/Broadcaster.ts),
  [FactoryRenderer.ts](src/client/FactoryRenderer.ts)).
- **Deterministic processing.** Fixed timestep (`TICK_DT = 1/10 s`), all machine durations
  quantized to whole ticks, stable node update ordering, seeded RNG for contracts. Given the
  same layout and tick count, the simulation always produces the same state
  ([Simulation.ts](src/server/factory/Simulation.ts)).
- **Grid-based spatial logic.** Every node occupies one integer cell with a rotation; ports and
  connections are validated by pure grid math ([grid.ts](src/shared/grid.ts),
  [FactoryGrid.ts](src/server/factory/FactoryGrid.ts)).

---

## 1. Base data schemas

Defined in [types.ts](src/shared/types.ts).

### Grid and placement

```ts
enum Direction { North, East, South, West }      // also a rotation: 90° CW turns from North
enum PortSide  { Forward, Right, Back, Left }    // node-local; world dir = (side + rotation) % 4

interface GridCell { x: number; z: number }      // integer cell coordinates

interface PlacedNodeSchema {
	id: number;            // stable unique id — the network/persistence key
	kind: NodeKind;        // Extractor | Conveyor | Processor | Assembler | SmartSplitter | ...
	cell: GridCell;
	rotation: Direction;
	config?: NodeConfig;   // extractedItem/interval, speed, recipeId, splitter rules...
}

interface FactoryGridSchema {
	nodes: Array<PlacedNodeSchema>;
	nextNodeId: number;
}
```

This schema is simultaneously the **save format**, the **layout replication payload**, and the
input to `createNode()` which rebuilds live logic objects. Occupancy (`"x,z"` → node) is derived
at load, never stored.

### Connection model

A node never stores neighbour ids. Whenever topology changes, the grid resolves each node's
output ports against the adjacent cell:

> Link exists from A's output port `s` ⇔ the cell at `A.cell + worldDir(s)` holds node B **and**
> B exposes an input port on the facing side (both checks rotation-aware).

Resolved links are cached as direct object references (`{ target, travelDir }`), so the hot tick
path performs **zero grid lookups**. Items move through one uniform push protocol:

```
producer.tryPush(side, item) → consumer.canAccept(item, travelDir) → consumer.accept(item, travelDir)
```

`canAccept` is where every gameplay rule lives: belt spacing, recipe filters, ratio caps,
splitter latches. A refusal is what propagates backpressure upstream — no other mechanism exists
or is needed.

---

## 2. Conveyor flow without physics

Implemented in [Conveyor.ts](src/server/factory/nodes/Conveyor.ts).

A conveyor cell is a directed 1-D lane. Each item on it is just a pair `(type, pos)` with
`pos ∈ [0, 1]` — normalized distance along the cell. Items are stored front-first, and per tick:

```
for i = 0 .. n-1:                         # front to back
    limit  = (i == 0) ? 1 : items[i-1].pos - ITEM_SPACING
    pos[i] = max(pos[i], min(pos[i] + speed * dt, limit))

if items[0].pos >= 1 and downstream.canAccept(...):   # handoff at the boundary
    downstream.accept(items.shift())
```

- **Capacity** = `floor(1 / ITEM_SPACING)` items per cell — strict and configuration-derived.
- **Max transfer rate** = `speed / ITEM_SPACING` items/sec, quantized to the tick rate.
- **Backups are emergent:** if downstream refuses, the front item parks at `pos = 1`, every item
  behind compresses against the spacing limit, `canAccept` at `pos = 0` starts refusing, and the
  jam propagates upstream cell by cell — all from the two lines of clamp math above.
- **Merging is free:** side ports are inputs, and the spacing check arbitrates contention.

### Why it stays deterministic — update ordering

[FactoryGrid.ts](src/server/factory/FactoryGrid.ts) topologically sorts nodes so **consumers
tick before producers** (Kahn's algorithm seeded from out-degree-0 sinks). A belt that frees a
slot this tick can be refilled by its upstream belt in the same tick, giving fully compressed
flow with no oscillation. Belt loops (cycles) fall back to stable insertion order — still
deterministic, merely one tick slower across the back-edge. Lua's nondeterministic `pairs`
ordering never touches the tick path: iteration is always over arrays.

### Client rendering

The server broadcasts 5 Hz snapshots: per conveyor, a flat `[type, pos, type, pos, ...]` array.
Between snapshots the client advances positions with the **same clamp rule** (minus handoffs),
so motion is smooth at any frame rate and each snapshot re-grounds the truth. Items are drawn
from a recycled pool of anchored, collision-less parts.

---

## 3. Assembler state machine

Implemented in [Assembler.ts](src/server/factory/nodes/Assembler.ts).

```
          inputs complete → consume atomically, timer := duration
  STARVED ────────────────────────────────────────► PROCESSING
     ▲                                                  │ timer hits 0
     │ emitted + inputs incomplete                      ▼
     │                                    output buffer has room?
     │                                      yes │            │ no
     │                                          ▼            ▼
     └──────────────◄─────────────── emit, re-check       BLOCKED ──┐
                                        inputs               ▲      │ space frees → emit
                                                             └──────┘
```

Per tick, in order:

1. **Drain:** push buffered outputs downstream (downstream already ticked — see ordering above).
2. **Blocked recovery:** a finished craft held *inside* the machine moves to the output buffer
   the moment space frees; until then the machine stays `BLOCKED` and does nothing else.
3. **Timer:** decrement; on reaching zero, emit to the buffer or transition to `BLOCKED`.
4. **Start:** if **every** ingredient is present at its exact recipe count, consume all inputs
   atomically and start; otherwise sit `STARVED`.

**Ratio enforcement (the required bottleneck):** each ingredient has an independent input buffer
capped at `2 × recipe count`. A surplus ingredient is *refused at the port* once its buffer
fills, backing up that ingredient's belt, while the machine reports `STARVED` on the deficit
ingredient. Crafting starts atomically or not at all — a half-fed assembler can never consume
anything. Machine states replicate to clients as status-light colors (yellow = starved,
red = blocked, green = processing), making bottleneck identification a visual scan.

The Processor is the same machine with a single input and no ratio logic
([Processor.ts](src/server/factory/nodes/Processor.ts)).

---

## Programmable logistics

| Node | Logic | File |
|---|---|---|
| Smart Splitter | First-match rule list `IF itemType THEN side`, else default side; strict (waits if the chosen exit is blocked) | [SmartSplitter.ts](src/server/factory/nodes/SmartSplitter.ts) |
| Overflow Valve | Always primary (Forward); overflow exits used **only** on primary refusal | [OverflowValve.ts](src/server/factory/nodes/OverflowValve.ts) |
| Load Balancer | Round-robin cursor over connected outputs with skip-on-block; per-output counts differ by ≤ 1 | [LoadBalancer.ts](src/server/factory/nodes/LoadBalancer.ts) |

All three are single-item latches: belt-rate throughput, one tick of latency, and their
`canAccept` refusal propagates backpressure exactly like a full belt.

## Contracts & throughput profiling

- [ThroughputProfiler.ts](src/server/contracts/ThroughputProfiler.ts): ring of 60 one-second
  buckets per item type; deliveries are O(1) recorded, IPM is the window sum.
- [ContractManager.ts](src/server/contracts/ContractManager.ts): periodic demand generation
  ("Deliver N × NeuralProcessor within M minutes") scaled to ~80% of the player's demonstrated
  IPM (floored per tier), credited by DeliveryTerminal sinks (oldest matching contract only),
  completed/failed against the deadline, and replicated to the HUD once per second.

## Demo layout

[DemoFactory.ts](src/server/DemoFactory.ts) builds a full chain through every node type —
ferrite ore through a load balancer into twin smelters, ingots and wafers sharing a mixed belt
separated by a smart splitter, microchip assembly, an overflow valve selling surplus chips, and
neural processor assembly into the contract terminal. Supply rates are deliberately imbalanced
so starvation, belt backup, extractor halting, and valve overflow are all observable within
minutes.
