/** How a family has set up its block, as plain data that can be saved, checked and copied into a raid. */

/** Marked places a road barrier can stand. */
export type BarrierSite = "road south" | "road north" | "forecourt" | "yard west" | "yard east";
/** Places worth guarding. */
export type PostId = "safe" | "pool hall till" | "garage till" | "jewelry case" | "warehouse" | "perch";
/** Street corners a patrol walks between. */
export type CornerId = "front gate" | "clinic corner" | "garage rear" | "yard" | "pool hall door";
export type AlarmSite = "front entrance" | "garage shutter";

export type GuardOrder =
	| { readonly kind: "hold"; readonly post: PostId }
	| { readonly kind: "patrol"; readonly from: CornerId; readonly to: CornerId };

export interface GuardPlan {
	readonly order: GuardOrder;
	/** Leaves the post to carry a critical teammate out. */
	readonly rescues: boolean;
}

export interface DefensePlan {
	/** The two barriers that come with Garage Row. Missing ones are in storage. */
	readonly barriers: ReadonlyArray<BarrierSite>;
	/** Which end of the loading yard the freight fence opens at, or "open" while it is in storage. */
	readonly gate: "open" | "street" | "lane";
	/** Which loading bay holds the crates. */
	readonly bay: "near" | "far";
	readonly perch: "road" | "roof";
	/** No alarm when missing. */
	readonly alarm?: AlarmSite;
	/** For the first and second home guard. */
	readonly guards: readonly [GuardPlan, GuardPlan];
}

export const ORIGINAL_PLAN: DefensePlan = {
	barriers: [],
	gate: "open",
	bay: "near",
	perch: "road",
	alarm: "front entrance",
	guards: [
		{ order: { kind: "hold", post: "safe" }, rescues: true },
		{ order: { kind: "patrol", from: "front gate", to: "yard" }, rescues: true },
	],
};

const BARRIER_LIST: ReadonlyArray<BarrierSite> = ["road south", "road north", "forecourt", "yard west", "yard east"];
export const POST_LIST: ReadonlyArray<PostId> = [
	"safe",
	"pool hall till",
	"garage till",
	"jewelry case",
	"warehouse",
	"perch",
];
export const CORNER_LIST: ReadonlyArray<CornerId> = [
	"front gate",
	"clinic corner",
	"garage rear",
	"yard",
	"pool hall door",
];

function oneOf<T extends string>(list: ReadonlyArray<T>, value: unknown): T | undefined {
	return list.find((each) => each === value);
}

function parseGuard(value: unknown): GuardPlan | undefined {
	if (!typeIs(value, "table")) return undefined;
	const { order, rescues } = value as { order?: unknown; rescues?: unknown };
	if (!typeIs(order, "table") || !typeIs(rescues, "boolean")) return undefined;
	const ask = order as Record<string, unknown>;
	if (ask.kind === "hold") {
		const post = oneOf(POST_LIST, ask.post);
		return post !== undefined ? { order: { kind: "hold", post }, rescues } : undefined;
	}
	const from = oneOf(CORNER_LIST, ask.from);
	const to = oneOf(CORNER_LIST, ask.to);
	if (ask.kind !== "patrol" || from === undefined || to === undefined) return undefined;
	return { order: { kind: "patrol", from, to }, rescues };
}

/** Rebuild a plan from whatever a client sent, keeping nothing that is not on the lists. */
export function parsePlan(value: unknown): DefensePlan | undefined {
	if (!typeIs(value, "table")) return undefined;
	const ask = value as Record<string, unknown>;
	const gate = oneOf(["open", "street", "lane"] as const, ask.gate);
	const bay = oneOf(["near", "far"] as const, ask.bay);
	const perch = oneOf(["road", "roof"] as const, ask.perch);
	const alarm = oneOf(["front entrance", "garage shutter"] as const, ask.alarm);
	if (gate === undefined || bay === undefined || perch === undefined) return undefined;
	if (ask.alarm !== undefined && alarm === undefined) return undefined;
	if (!typeIs(ask.barriers, "table") || !typeIs(ask.guards, "table")) return undefined;
	const barriers = new Array<BarrierSite>();
	for (const site of ask.barriers as Array<unknown>) {
		const known = oneOf(BARRIER_LIST, site);
		if (known === undefined) return undefined;
		barriers.push(known);
	}
	const wanted = ask.guards as Array<unknown>;
	const first = parseGuard(wanted[0]);
	const second = parseGuard(wanted[1]);
	if (first === undefined || second === undefined) return undefined;
	return { barriers, gate, bay, perch, alarm, guards: [first, second] };
}
