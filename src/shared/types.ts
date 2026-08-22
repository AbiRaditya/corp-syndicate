/**
 * Core data schemas for the factory.
 *
 * Everything here is plain data — serializable across the network and storable.
 * The server owns the authoritative state; clients only ever see these schemas.
 */

/** Cardinal directions on the grid. Also used as a rotation (number of 90° clockwise turns from North). */
export enum Direction {
	North = 0, // -Z
	East = 1, // +X
	South = 2, // +Z
	West = 3, // -X
}

/** A port side in a node's local space, before rotation is applied. */
export enum PortSide {
	Forward = 0,
	Right = 1,
	Back = 2,
	Left = 3,
}

export enum NodeKind {
	Extractor = 0,
	Conveyor = 1,
	Processor = 2,
	Assembler = 3,
	SmartSplitter = 4,
	OverflowValve = 5,
	LoadBalancer = 6,
	DeliveryTerminal = 7,
	// ── Defense & storage (M4) ──
	HQCore = 8,
	GunTurret = 9,
	Mortar = 10,
	ArcPylon = 11,
	BarrierWall = 12,
	StorageSilo = 13,
}

export enum ItemType {
	FerriteOre = 0,
	RawSilica = 1,
	CrudeBiomass = 2,
	FerriteIngot = 3,
	SilicaWafer = 4,
	SyntheticTissue = 5,
	Microchip = 6,
	NeuralProcessor = 7,
	// ── Content expansion (GDD §2.3). Append-only: ids are save-data keys. ──
	Saltpeter = 8,
	CircuitBoard = 9,
	Heatsink = 10,
	SensorArray = 11,
	Actuator = 12,
	ServoDrive = 13,
	ControlUnit = 14,
	FusionCell = 15,
	PrecisionGearset = 16,
	Casings = 17,
	Propellant = 18,
	AmmoCrate = 19,
	Shell = 20,
	ChargeCell = 21,
	QuantumLedger = 22,
	SynapseCore = 23,
	OrbitalNavModule = 24,
}

/** Machine state, replicated so clients can visualize bottlenecks. */
export enum MachineState {
	Idle = 0,
	/** Waiting on inputs (Assembler/Processor) or on map node (Extractor). */
	Starved = 1,
	Processing = 2,
	/** Finished output cannot leave because the downstream path is full. */
	Blocked = 3,
}

/** Integer cell coordinate on the factory grid. */
export interface GridCell {
	readonly x: number;
	readonly z: number;
}

/** A single routing rule for a SmartSplitter: items of `itemType` exit through `side`. */
export interface SplitterRule {
	readonly itemType: ItemType;
	readonly side: PortSide;
}

/** Per-kind configuration carried by a node schema. All fields optional; defaults applied by the node class. */
export interface NodeConfig {
	/** Extractor: which raw material this map node yields. */
	readonly extractedItem?: ItemType;
	/** Extractor: seconds between extractions. */
	readonly extractInterval?: number;
	/** Conveyor: speed in cells/second. */
	readonly speed?: number;
	/** Processor/Assembler: recipe id (index into the shared recipe tables). */
	readonly recipeId?: number;
	/** SmartSplitter: player-defined routing rules, evaluated top-down. */
	readonly rules?: ReadonlyArray<SplitterRule>;
	/** SmartSplitter: side used when no rule matches. */
	readonly defaultSide?: PortSide;
}

/**
 * The persistent schema of one placed node. This is the unit of save data and
 * of layout replication — the server rebuilds live node objects from these.
 */
export interface PlacedNodeSchema {
	readonly id: number;
	readonly kind: NodeKind;
	readonly cell: GridCell;
	/** Number of 90° clockwise rotations from North. */
	readonly rotation: Direction;
	readonly config?: NodeConfig;
}

/**
 * The factory grid schema: every placed node plus the id counter.
 * `occupancy` is derivable from `nodes` and is rebuilt on load, not stored.
 */
export interface FactoryGridSchema {
	readonly nodes: Array<PlacedNodeSchema>;
	readonly nextNodeId: number;
}

// ── Replication payloads ────────────────────────────────────────────────────

/**
 * Items on one conveyor, packed flat for cheap serialization:
 * [itemType0, pos0, itemType1, pos1, ...] where pos ∈ [0, 1] along the cell.
 */
export type PackedConveyorItems = Array<number>;

export interface FactorySnapshot {
	/** Conveyor node id → packed items, front of the belt first. */
	readonly conveyors: Map<number, PackedConveyorItems>;
	/** Machine node id → MachineState. Only nodes whose state changed semantics (machines). */
	readonly machineStates: Map<number, MachineState>;
}

export interface ContractView {
	readonly id: number;
	readonly itemType: ItemType;
	readonly required: number;
	readonly delivered: number;
	/** Seconds remaining. */
	readonly remaining: number;
	readonly reward: number;
}

export interface ContractsUpdate {
	readonly contracts: Array<ContractView>;
	/** Item type → current items-per-minute over the sliding window. */
	readonly ipm: Map<ItemType, number>;
	readonly credits: number;
}

// ── Build-mode payloads ─────────────────────────────────────────────────────

/** Client request: place a node at a WORLD cell (server resolves the plot). */
export interface BuildPlaceRequest {
	readonly cell: GridCell;
	readonly rotation: Direction;
	readonly kind: NodeKind;
	readonly config?: NodeConfig;
}

/** Client request: remove whatever node sits at a WORLD cell. */
export interface BuildRemoveRequest {
	readonly cell: GridCell;
}

/** Client request: replace a SmartSplitter's rule list. */
export interface ConfigureSplitterRequest {
	readonly cell: GridCell;
	readonly rules: ReadonlyArray<SplitterRule>;
	readonly defaultSide: PortSide;
}

/** Server verdict for any build mutation. `requestTag` echoes the client's tag. */
export interface BuildResult {
	readonly ok: boolean;
	readonly reason?: string;
	readonly requestTag?: number;
}

/** Server tells a client which plot it owns and its world region. */
export interface PlotAssignment {
	readonly plotIndex: number;
	readonly originX: number;
	readonly size: number;
}

/** Server response to an inspect request for one machine cell. */
export interface InspectView {
	readonly ok: boolean;
	readonly reason?: string;
	readonly kind?: NodeKind;
	readonly state?: MachineState;
	/** Human-readable internal buffer/timer dump from the node. */
	readonly buffers?: string;
	/** Schema config echo (recipe id, extracted item, speed...). */
	readonly config?: NodeConfig;
}

export interface EconomyResult {
	readonly ok: boolean;
	readonly reason?: string;
	readonly action?: string;
	/** Post-action balances for instant HUD refresh. */
	readonly banked?: number;
	readonly vault?: number;
	readonly collected?: number;
	readonly valuation?: number;
	readonly unlockedTech?: ReadonlyArray<string>;
}

// ── M5 espionage payloads ───────────────────────────────────────────────────

export interface SpyResult {
	readonly ok: boolean;
	readonly reason?: string;
	readonly action?: "scan" | "detain" | "bail";
	/** Scan progress [0..1] while running. */
	readonly progress?: number;
	/** Intel produced by a completed scan (stale-dated). */
	readonly intel?: {
		readonly targetUserId: number;
		readonly capturedAtTick: number;
		readonly layoutDigest: string;
		readonly turretCount: number;
	};
	/** Jail state after detain/bail. */
	readonly jailedUntil?: number;
}

export interface SuspicionPing {
	readonly plotIndex: number;
	readonly cellX: number;
	readonly cellZ: number;
	readonly phase: "started" | "completed" | "cancelled";
}

// ── M6 raid payloads ───────────────────────────────────────────────────────

export interface RaidTargetPreview {
	readonly userId: number;
	readonly name: string;
	readonly valuation: number;
	readonly defenseEstimate: number;
	readonly vaultEstimate: number;
	/** True when a fresh intel report upgrades this preview to full detail. */
	readonly hasIntel: boolean;
}

export interface RaidResult {
	readonly ok: boolean;
	readonly reason?: string;
	readonly action?: "scout" | "plan" | "launch" | "replay";
	readonly targets?: ReadonlyArray<RaidTargetPreview>;
	readonly seed?: number;
	readonly outcomeHash?: string;
	readonly loot?: number;
	readonly hqDestroyed?: boolean;
}

// ── Tutorial ────────────────────────────────────────────────────────────────

/** How a beat's objective is satisfied. */
export type TutorialObjectiveType =
	| "next" // manual continue button
	| "place_kind" // place a node of the given kind
	| "remove_any" // remove any node
	| "rotate" // client-reported R usage
	| "collect" // vault collected
	| "tech_buy" // any tech purchased
	| "contract_complete"; // any contract completed

export interface TutorialObjective {
	readonly type: TutorialObjectiveType;
	readonly kind?: NodeKind;
}

export interface TutorialBeat {
	readonly id: string;
	readonly title: string;
	/** Body lines shown one panel. */
	readonly lines: ReadonlyArray<string>;
	/** What the player must DO to advance. */
	readonly objective: TutorialObjective;
	/** Which machine kind to spotlight visually (may be absent). */
	readonly highlightKind?: NodeKind;
}

export interface TutorialState {
	readonly beats: ReadonlyArray<TutorialBeat>;
	readonly currentIndex: number;
	readonly skipped: boolean;
}
