/** What every list of things has to get right, whatever place it is for. */

import { High, Solid } from "shared/places/place";
import { BIG, Placed, sizeOf } from "shared/props/kinds";
import { isHeld } from "shared/props/held";
import { Block, Rect } from "shared/world/districtLayout";

/** Where it stands, as large as it is, whichever way it is turned. */
export function footprint({ hangs, id, turn = 0, x, y = 0, z }: Placed): Block {
	const [wide, high, deep] = sizeOf(id);
	const angle = math.rad(turn);
	const [c, s] = [math.abs(math.cos(angle)), math.abs(math.sin(angle))];
	const [halfX, halfZ] = [(wide * c + deep * s) / 2, (wide * s + deep * c) / 2];
	// A door begins at its hinge.
	const [midX, midZ] = id === "door" ? [x + (math.cos(angle) * wide) / 2, z - (math.sin(angle) * wide) / 2] : [x, z];
	const low = id === "hanging" ? y - hangs! - high / 2 : y;
	return {
		name: id,
		look: "metal",
		x0: midX - halfX,
		x1: midX + halfX,
		y0: low,
		y1: low + high,
		z0: midZ - halfZ,
		z1: midZ + halfZ,
	};
}

/** What stands on the floor and stops people. */
export function solidThings(things: ReadonlyArray<Placed>): Array<Solid> {
	return things.filter(({ id }) => !isHeld(id) && BIG[id].solid).map(footprint);
}

/** Nothing sticks in a wall, hangs in the air or stands where somebody has to be. */
export function checkThings(
	bounds: Rect,
	solids: ReadonlyArray<Block>,
	things: ReadonlyArray<Placed>,
	clear: ReadonlyArray<High>,
): void {
	const wrong = new Array<string>();
	for (const placed of things) {
		const { id, there, x, y = 0, z } = placed;
		const box = footprint(placed);
		const say = (what: string) => wrong.push(`${id} at (${x}, ${y}, ${z}) ${what}`);
		if (box.x0 < bounds.x0 || box.x1 > bounds.x1 || box.z0 < bounds.z0 || box.z1 > bounds.z1) say("sticks out");
		// A car door is where the side of the car is.
		if (there === true || id === "door") continue;
		const slack = 0.12;
		const inside = solids.find(
			(each) =>
				box.x0 < each.x1 - slack &&
				box.x1 > each.x0 + slack &&
				box.z0 < each.z1 - slack &&
				box.z1 > each.z0 + slack &&
				box.y0 < each.y1 - slack &&
				box.y1 > each.y0 + slack,
		);
		if (inside !== undefined) say(`stands in ${inside.name}`);
		if (isHeld(id) || BIG[id].solid) {
			const under = solids.some(
				(each) => x > each.x0 && x < each.x1 && z > each.z0 && z < each.z1 && math.abs(each.y1 - y) < 0.3,
			);
			if (!under) say("has nothing under it");
		}
		if (isHeld(id)) continue;
		for (const spot of clear) {
			const near = math.sqrt((spot.x - x) ** 2 + (spot.z - z) ** 2);
			if (id !== "hanging" && math.abs((spot.y ?? 0) - y) < 5 && near < 4) say("stands where somebody has to be");
		}
	}
	for (let i = 0; i < things.size(); i++)
		for (let j = i + 1; j < things.size(); j++) {
			const [a, b] = [footprint(things[i]), footprint(things[j])];
			if (a.x0 < b.x1 && b.x0 < a.x1 && a.z0 < b.z1 && b.z0 < a.z1 && a.y0 < b.y1 - 0.1 && b.y0 < a.y1 - 0.1)
				wrong.push(`${a.name} and ${b.name} stand in each other at (${things[i].x}, ${things[i].z})`);
		}
	if (wrong.size() > 0) throw wrong.join("\n");
}

/** The nearest thing to somewhere, in studs along the floor. */
export function nearestTo({ x, y = 0, z }: High, things: ReadonlyArray<Placed>): number {
	let least = math.huge;
	for (const each of things) {
		if (each.id !== "hanging" && math.abs((each.y ?? 0) - y) > 5) continue;
		least = math.min(least, math.sqrt((each.x - x) ** 2 + (each.z - z) ** 2));
	}
	return least;
}
