/** What the action button is about. The server sends only words, so this is the nearest thing those words can mean. */

import { FighterView, myRaid, raidLoot, residents } from "client/world";

/** How near something has to be, and how high over the ground its sign hangs. */
const REACH = { people: 12, loot: 10, goal: 13, car: 16 };
const CHEST = 1;
const LOW = 2.2;

export function actionPlace(me: FighterView, fighters: ReadonlyArray<FighterView>): Vector3 | undefined {
	const here = me.root?.Position;
	if (here === undefined) return undefined;
	let best: Vector3 | undefined;
	let nearest = math.huge;
	const offer = (at: Vector3, reach: number, sooner = 0) => {
		const gap = at.sub(here).mul(new Vector3(1, 0, 1)).Magnitude;
		if (gap > reach || gap - sooner >= nearest) return;
		nearest = gap - sooner;
		best = at;
	};
	for (const each of [...fighters, ...residents()]) {
		if (each.root === undefined || each.id === me.id || each.name === "") continue;
		// Named on the button, or somebody of ours who needs a hand.
		const named = me.offer.find(each.name, 1, true)[0] !== undefined;
		if (named || (each.mine && each.down))
			offer(each.root.Position.add(new Vector3(0, CHEST, 0)), REACH.people, 20);
	}
	const raid = myRaid();
	const ground = here.Y - 3;
	const over = ({ x, z }: { x: number; z: number }, height = 0) => new Vector3(x, ground + height + LOW, z);
	for (const item of raidLoot())
		if (item.state === "home" || item.state === "dropped") offer(over(item.position), REACH.loot);
	if (raid?.goal !== undefined) offer(over(raid.goal.at), REACH.goal);
	if (raid?.car !== undefined) offer(over(raid.car), REACH.car);
	return best;
}
