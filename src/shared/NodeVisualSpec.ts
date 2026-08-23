/**
 * NodeVisualSpec: pure per-kind visual definitions for placed factory nodes.
 *
 * Data only — no Roblox datatypes at module scope, so the headless Lune test
 * runner can load this table directly (colors are raw RGB triples; the
 * renderer converts them to Color3 at runtime). FactoryRenderer consumes
 * every field: silhouette drives geometry, accent colors the signature trim,
 * lightY lifts machines whose silhouette is taller than the default mast.
 *
 * Lives in shared/ because the compiler forbids isolated-container imports
 * (tests → client); src/client/NodeVisualSpec.ts re-exports this surface.
 */

import { NodeKind } from "shared/types";

/** Raw 8-bit RGB triple, convertible via Color3.fromRGB. */
export interface RGB {
	readonly r: number;
	readonly g: number;
	readonly b: number;
}

/** Allowed silhouette identifiers — one per distinct machine shape family. */
export const SILHOUETTE_IDS = [
	"drill",
	"belt",
	"refinery",
	"factory",
	"wedge",
	"valve",
	"ysplitter",
	"pad",
	"citadel",
	"turret",
	"mortar",
	"pylon",
	"wall",
	"silo",
] as const;

export type SilhouetteId = (typeof SILHOUETTE_IDS)[number];

export interface NodeVisualDef {
	/** Billboard label text ("the names above" in the M2 visuals brief). */
	readonly name: string;
	/** Which shape family the renderer builds for this kind. */
	readonly silhouette: SilhouetteId;
	/** Primary body color. */
	readonly color: RGB;
	/** Signature accent color (chevrons, stripes, coils, rings...). */
	readonly accent: RGB;
	/** Status-light/billboard height in studs; defaults to 3.2 when absent. */
	readonly lightY?: number;
}

function rgb(r: number, g: number, b: number): RGB {
	return { r, g, b };
}

/**
 * The spec table: every NodeKind 0..13 has exactly one entry, all base
 * colors are distinct RGB triples, and all names are unique.
 */
export const NODE_VISUALS: ReadonlyMap<NodeKind, NodeVisualDef> = new Map<NodeKind, NodeVisualDef>([
	[
		NodeKind.Extractor,
		{ name: "teal DRILL", silhouette: "drill", color: rgb(26, 148, 133), accent: rgb(120, 255, 235), lightY: 5.9 },
	],
	[NodeKind.Conveyor, { name: "belt", silhouette: "belt", color: rgb(55, 58, 64), accent: rgb(240, 240, 240) }],
	[
		NodeKind.Processor,
		{ name: "refinery", silhouette: "refinery", color: rgb(62, 110, 190), accent: rgb(38, 40, 46) },
	],
	[
		NodeKind.Assembler,
		{ name: "factory", silhouette: "factory", color: rgb(214, 120, 45), accent: rgb(255, 152, 41) },
	],
	[
		NodeKind.SmartSplitter,
		{ name: "wedge", silhouette: "wedge", color: rgb(138, 74, 196), accent: rgb(190, 125, 255), lightY: 4.4 },
	],
	[
		NodeKind.OverflowValve,
		{ name: "valve", silhouette: "valve", color: rgb(232, 180, 44), accent: rgb(232, 64, 52), lightY: 2.8 },
	],
	[
		NodeKind.LoadBalancer,
		{
			name: "Y-splitter",
			silhouette: "ysplitter",
			color: rgb(46, 170, 190),
			accent: rgb(122, 238, 255),
			lightY: 2.6,
		},
	],
	[
		NodeKind.DeliveryTerminal,
		{ name: "pad", silhouette: "pad", color: rgb(52, 190, 96), accent: rgb(140, 255, 170), lightY: 2.6 },
	],
	[
		NodeKind.HQCore,
		{ name: "citadel", silhouette: "citadel", color: rgb(235, 225, 180), accent: rgb(212, 175, 55), lightY: 5.6 },
	],
	[NodeKind.GunTurret, { name: "turret", silhouette: "turret", color: rgb(120, 124, 132), accent: rgb(84, 88, 96) }],
	[
		NodeKind.Mortar,
		{ name: "mortar", silhouette: "mortar", color: rgb(90, 105, 70), accent: rgb(58, 66, 48), lightY: 2.8 },
	],
	[
		NodeKind.ArcPylon,
		{ name: "pylon", silhouette: "pylon", color: rgb(70, 160, 255), accent: rgb(150, 215, 255), lightY: 6.8 },
	],
	[
		NodeKind.BarrierWall,
		{ name: "wall", silhouette: "wall", color: rgb(150, 150, 145), accent: rgb(248, 206, 48), lightY: 3.8 },
	],
	[
		NodeKind.StorageSilo,
		{ name: "silo", silhouette: "silo", color: rgb(192, 198, 205), accent: rgb(132, 138, 146), lightY: 6.6 },
	],
]);
