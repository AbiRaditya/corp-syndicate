/**
 * What a Boss can say with the wheel: one of five orders, for one target, now or
 * on a signal. The screen uses these rules to show what is possible, and the
 * server checks the same ones again.
 */

import { distance, Point } from "shared/carry/carryRules";
import { AllyOption, CrewOrder, LootOption } from "shared/crew/orders";
import { Threat } from "shared/crew/tasks";

/** Clockwise, starting at the top. They never change places. */
export const WHEEL = ["hold", "cover", "collect", "rescue", "regroup"] as const;
export type Command = (typeof WHEEL)[number];

export function isCommand(value: unknown): value is Command {
	return typeIs(value, "string") && WHEEL.includes(value as Command);
}

/** What travels from the screen to the server. */
export interface CommandRequest {
	readonly kind: Command;
	readonly at?: Vector3;
	readonly ally?: string;
	readonly loot?: number;
	/** Get into place first, and wait for the signal. */
	readonly signal?: boolean;
	/** The Boss has agreed that they put down what they hold. */
	readonly drop?: boolean;
}

export type Hands = "nothing" | "loot" | "person";

export const COMMAND_NAMES: Record<Command, string> = {
	hold: "Hold",
	cover: "Cover",
	collect: "Collect",
	rescue: "Rescue",
	regroup: "Regroup",
};

/** Which part of the wheel lies that way, or nothing in the middle. x is to the right and y is down, as on a screen. */
export function sectorAt(x: number, y: number, middle: number): Command | undefined {
	if (math.sqrt(x * x + y * y) < middle) return undefined;
	const turn = math.atan2(x, -y);
	const share = (turn / (2 * math.pi) + 1 + 0.5 / WHEEL.size()) % 1;
	return WHEEL[math.floor(share * WHEEL.size())];
}

export interface Choices {
	readonly recruitId: string;
	readonly hands: Hands;
	/** Free things this side may take. */
	readonly loot: ReadonlyArray<LootOption>;
	readonly allies: ReadonlyArray<AllyOption>;
	/** People on watch who have not noticed anything. Pointing at one means: see to him, and quietly. */
	readonly quiet?: ReadonlyArray<Watched>;
}

export interface Watched {
	readonly name: string;
	readonly position: Point;
	readonly y: number;
}

/** A point, and how high it is. */
interface Aimed extends Point {
	readonly y?: number;
}

function free({ loot }: Choices): Array<LootOption> {
	return loot.filter((item) => item.state === "home" || item.state === "dropped");
}

function others({ allies, recruitId }: Choices, down: boolean): Array<AllyOption> {
	return allies.filter((ally) => ally.id !== recruitId && !ally.sittingOut && ally.down === down);
}

/** Why this part of the wheel is dim, or nothing when it can be used. */
export function whyNot(command: Command, choices: Choices): string | undefined {
	const { hands } = choices;
	if (command === "regroup") return undefined;
	// Nobody leaves a wounded friend lying for another errand.
	if (hands === "person") return "Carrying somebody";
	if (command === "collect") return free(choices).size() === 0 ? "Nothing to collect" : undefined;
	if (command === "rescue") return others(choices, true).size() === 0 ? "Nobody is down" : undefined;
	if (command === "cover") return others(choices, false).size() === 0 ? "Nobody to cover" : undefined;
	return undefined;
}

/** Whether they would have to put down what they hold first. */
export function needsHands(command: Command, hands: Hands): boolean {
	return hands === "loot" && (command === "collect" || command === "rescue" || command === "cover");
}

/** Pointing this near to somebody or something means them. */
const POINTS_AT = 6;

/**
 * What it is about, if that is clear: whatever is pointed at, or the only one
 * there is. "ask" means the Boss still has to pick one in the world.
 */
export function targetOf(command: Command, choices: Choices, aimed: Aimed | undefined): CommandRequest | "ask" {
	if (command === "regroup") return { kind: "regroup" };
	const sleepy = command === "hold" || command === "cover" ? watchedAt(choices, aimed) : undefined;
	if (sleepy !== undefined) return { kind: "hold", at: new Vector3(sleepy.position.x, sleepy.y, sleepy.position.z) };
	if (command === "hold") {
		return aimed !== undefined ? { kind: "hold", at: new Vector3(aimed.x, aimed.y ?? 0, aimed.z) } : "ask";
	}
	const options: Array<{ readonly position: Point; readonly request: CommandRequest }> =
		command === "collect"
			? free(choices).map((item) => ({ position: item.position, request: { kind: command, loot: item.id } }))
			: others(choices, command === "rescue").map((ally) => ({
					position: ally.position,
					request: { kind: command, ally: ally.id },
				}));
	if (options.size() === 1) return options[0].request;
	if (aimed === undefined) return "ask";
	let best: (typeof options)[number] | undefined;
	for (const option of options) {
		const gap = distance(option.position, aimed);
		if (gap <= POINTS_AT && (best === undefined || gap < distance(best.position, aimed))) best = option;
	}
	return best?.request ?? "ask";
}

/** Who on watch is meant, if anybody. */
export function watchedAt({ quiet }: Choices, aimed: Point | undefined): Watched | undefined {
	return aimed !== undefined ? quiet?.find(({ position }) => distance(position, aimed) <= POINTS_AT / 2) : undefined;
}

/** The order that belongs to a request, or why there is none. Everything is looked up again here. */
export function orderFrom(request: CommandRequest, choices: Choices): CrewOrder | string {
	const { kind } = request;
	const problem = whyNot(kind, choices);
	if (problem !== undefined) return problem;
	if (needsHands(kind, choices.hands) && request.drop !== true) return "Hands full";
	if (kind === "hold") {
		if (request.at === undefined) return "Where to?";
		return { kind, point: { x: request.at.X, z: request.at.Z }, floor: math.max(0, request.at.Y) };
	}
	if (kind === "collect") {
		const item = free(choices).find((each) => each.id === request.loot);
		return item !== undefined ? { kind, point: item.position, lootId: item.id } : "Too late for that one";
	}
	if (kind === "regroup") return { kind, point: { x: 0, z: 0 } };
	const ally = others(choices, kind === "rescue").find((each) => each.id === request.ally);
	return ally !== undefined ? { kind, point: ally.position, allyId: ally.id } : "That has changed";
}

// ── On signal ──────────────────────────────────────────────────────────────

export type PlanState = "staging" | "ready" | "blocked";

/** Only these can wait for a signal. A rescue never does. */
export function canStage(command: Command): boolean {
	return command === "hold" || command === "cover" || command === "collect";
}

const STARTS_FROM = 9;
const KEEPS_FROM_RIVALS = 18;

/** Where to wait: as near as possible to the work, without walking into anybody's arms. */
export function stagingSpot(from: Point, target: Point, threats: ReadonlyArray<Threat>): Point {
	const length = distance(from, target);
	if (length <= STARTS_FROM) return from;
	for (let back = STARTS_FROM; back < length; back += 3) {
		const share = back / length;
		const spot = { x: target.x + (from.x - target.x) * share, z: target.z + (from.z - target.z) * share };
		if (threats.every((threat) => distance(threat.at, spot) > KEEPS_FROM_RIVALS)) return spot;
	}
	return from;
}

/** Whether one press on Go sends them all, only some, or nobody. */
export function signalFor(states: ReadonlyArray<PlanState>): "all" | "some" | "none" {
	const ready = states.filter((state) => state === "ready").size();
	if (ready === 0) return "none";
	return ready === states.size() ? "all" : "some";
}
