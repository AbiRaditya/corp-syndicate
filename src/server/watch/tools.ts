/** What the people on watch and everybody who sneaks past them need from the rest of the server. */

import { CarryService } from "server/services/CarryService";
import { CombatService } from "server/services/CombatService";
import { CrewService } from "server/services/CrewService";
import { Body, FighterService } from "server/services/FighterService";
import { HandsService } from "server/services/HandsService";
import { Place } from "shared/watch/plan";
import { At } from "shared/watch/senses";

export interface WatchTools {
	readonly fighters: FighterService;
	readonly carry: CarryService;
	readonly crew: CrewService;
	readonly combat: CombatService;
	readonly hands: HandsService;
}

const FLAT = new Vector3(1, 0, 1);
/** From the middle of a body to its feet. */
const FEET = 3;

/** Where somebody stands: the floor under their feet. */
export function footing({ root }: Body): At {
	const { X, Y, Z } = root.Position;
	return { x: X, y: Y - FEET, z: Z };
}

export function floored({ x, y, z }: Place): At {
	return { x, y: y ?? 0, z };
}

export function upright({ x, y, z }: At, over = FEET): Vector3 {
	return new Vector3(x, y + over, z);
}

export function speedOf({ root }: Body): number {
	return root.AssemblyLinearVelocity.mul(FLAT).Magnitude;
}

/** Studs along the floor. */
export function apart(a: At, b: At): number {
	return math.sqrt((a.x - b.x) ** 2 + (a.z - b.z) ** 2);
}

export function sameFloor(a: At, b: At): boolean {
	return math.abs(a.y - b.y) < 5;
}

const PARTS = [1.5, 0.3, -1.9];

/** How much of somebody can be seen from here: head, chest and knees each count for a third. */
export function shownOf({ combat }: WatchTools, eyes: Vector3, { root }: Body): number {
	let shown = 0;
	for (const up of PARTS) if (combat.clearLine(eyes, root.Position.add(new Vector3(0, up, 0)))) shown += 1;
	return shown / PARTS.size();
}
