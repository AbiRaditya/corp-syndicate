import { describe, expect, it } from "../framework";
import { distance, Point } from "shared/carry/carryRules";
import { CrewView, decide } from "shared/crew/crewBrain";
import { placesRound, standAt, STANDS_WITHIN } from "shared/crew/guardSpots";
import { CHARACTERS, GUARD_LEASH, GuardStyle } from "shared/crew/traits";
import { TraitId } from "shared/family/familyTypes";
import { Rng } from "shared/rng";

const POST = { x: 0, z: 0 };
const ALL = new Array<TraitId>();
for (const [id] of pairs(CHARACTERS)) ALL.push(id);
const rivalAt = (x: number, id = "raider") => ({ id, position: { x, z: 0 } });

/** On a post in a raid, with a bat, and nothing going on. */
function guard(trait: TraitId, changes: Partial<CrewView> = {}): CrewView {
	return {
		self: POST,
		order: { kind: "hold", point: POST },
		holding: "nothing",
		formation: POST,
		rivals: [],
		weaponRange: 7,
		melee: true,
		van: { x: -80, z: 0 },
		allyLeftVan: false,
		routeBlocked: false,
		guarding: true,
		style: CHARACTERS[trait].guard,
		...changes,
	};
}
const goesTo = (trait: TraitId, changes: Partial<CrewView>) => decide(guard(trait, changes)).goal;

describe("Every guard, whoever they are", () => {
	it("stays inside the area the plan gave them", () => {
		for (const trait of ALL) {
			expect(CHARACTERS[trait].guard.leash <= GUARD_LEASH).toBe(true);
			for (let x = 0; x <= 70; x += 2) {
				const friend = { x: 0, z: 25 };
				const wronged = new Set(["raider"]);
				const goal = goesTo(trait, { rivals: [rivalAt(x)], friend, shared: "raider", wronged });
				expect(distance(goal, POST) <= GUARD_LEASH).toBe(true);
			}
		}
	});

	it("goes after a thief close by, and carries a teammate home first of all", () => {
		const thief = { x: 24, z: 0 };
		const wounded = { id: "lou", name: "Lou", position: { x: 12, z: 5 } };
		for (const trait of ALL) {
			expect(goesTo(trait, { rivals: [rivalAt(24)], thieves: [thief] })).toEqual(thief);
			expect(goesTo(trait, { rivals: [rivalAt(9)], wounded })).toEqual(wounded.position);
		}
	});

	it("fights back when somebody stands in front of them", () => {
		for (const trait of ALL) {
			const { attackId } = decide(guard(trait, { rivals: [rivalAt(5)] }));
			expect(attackId).toBe("raider");
		}
	});

	it("does what the Boss says instead, when the Boss is there to say it", () => {
		for (const trait of ALL) {
			const held = { rivals: [rivalAt(12)], guarding: false, style: undefined };
			expect(goesTo(trait, held)).toEqual(POST);
		}
	});
});

describe("On their post", () => {
	it("a Hothead comes out farther than a Cautious one, and a Steady one is in between", () => {
		const reach = (trait: TraitId) => {
			let far = 0;
			for (let x = 1; x <= 60; x++) if (goesTo(trait, { rivals: [rivalAt(x)] }).x === x) far = x;
			return far;
		};
		expect(reach("hothead")).toBe(GUARD_LEASH);
		expect(reach("steady")).toBeLessThan(reach("hothead"));
		expect(reach("cautious")).toBeLessThan(reach("steady"));
	});

	it("Quick Hands put loot back under a raider's eyes, but not under their nose", () => {
		const loose = { x: 0, z: 20 };
		const scene = { loose, rivals: [rivalAt(35)] };
		expect(goesTo("quick", scene)).toEqual(loose);
		expect(goesTo("steady", scene)).toEqual(POST);
		expect(goesTo("quick", { ...scene, rivals: [rivalAt(15)] }).x).toBe(15);
	});

	it("a Sleepyhead dozes and a Prankster hides until somebody is near, a bell rings or a blow lands", () => {
		for (const trait of ["sleepyhead", "prankster"] as const) {
			const rivals = [rivalAt(20)];
			const still = decide(guard(trait, { rivals }));
			expect(still.goal).toEqual(POST);
			expect(still.mood).toBe(trait === "sleepyhead" ? "dozing" : "sneaking");
			expect(goesTo(trait, { rivals: [rivalAt(12)] }).x).toBe(12);
			expect(goesTo(trait, { rivals, alarm: { x: 9, z: 9 } }).x).toBe(20);
			expect(goesTo(trait, { rivals, stirred: true }).x).toBe(20);
		}
	});

	it("neither shoots from their hiding place before that", () => {
		const armed = { melee: false, weaponRange: 100 };
		expect(decide(guard("prankster", { ...armed, rivals: [rivalAt(60)] })).attackId).toBeUndefined();
		expect(decide(guard("prankster", { ...armed, rivals: [rivalAt(20)] })).attackId).toBe("raider");
	});

	it("a Scaredy-Cat runs to the other guard, and fights once they are together", () => {
		const friend = { x: 0, z: 22 };
		expect(goesTo("scaredy", { rivals: [rivalAt(18)], friend })).toEqual(friend);
		const together = { friend, self: { x: 0, z: 20 }, rivals: [{ id: "raider", position: { x: 4, z: 24 } }] };
		expect(goesTo("scaredy", together)).toEqual({ x: 4, z: 24 });
		// Nobody to run to, or too far away to run there.
		expect(goesTo("scaredy", { rivals: [rivalAt(18)] }).x).toBe(18);
		expect(goesTo("scaredy", { rivals: [rivalAt(18)], friend: { x: 0, z: 60 } }).x).toBe(18);
	});

	it("a Copycat helps the other guard, and a Grudge Holder goes for whoever started it", () => {
		const rivals = [rivalAt(10, "first"), rivalAt(20, "second"), rivalAt(26, "third")];
		expect(goesTo("copycat", { rivals, shared: "second" }).x).toBe(20);
		expect(goesTo("steady", { rivals, shared: "second" }).x).toBe(10);
		expect(goesTo("grudge", { rivals, wronged: new Set(["third"]) }).x).toBe(26);
	});

	it("a Showoff strikes a pose while nothing happens, and stops when it does", () => {
		expect(decide(guard("showoff")).mood).toBe("posing");
		expect(decide(guard("showoff", { rivals: [rivalAt(10)] })).mood).toBeUndefined();
	});
});

describe("A place to stand", () => {
	const post = { at: POST, shelter: 2 };
	const probes = [post, ...placesRound(POST).map((at) => ({ at, shelter: at.x > 1 ? 4 : at.x < -1 ? 0 : 2 }))];

	it("is never far from the post", () => {
		for (const at of placesRound(POST)) expect(distance(at, POST) <= STANDS_WITHIN + 0.01).toBe(true);
	});

	it("suits who they are", () => {
		expect(standAt(post, probes, "post")).toEqual(POST);
		expect(standAt(post, probes, "cover").x).toBeGreaterThan(1);
		expect(standAt(post, probes, "open").x).toBeLessThan(-1);
		const about: Point = { x: 0, z: 40 };
		expect(standAt(post, probes, "boss", about).z).toBeGreaterThan(5);
		expect(standAt(post, probes, "goods", about).z).toBeGreaterThan(5);
		expect(standAt(post, probes, "away", about).z).toBeLessThan(-5);
	});

	it("is the post itself when there is nobody to stand near", () => {
		for (const stands of ["boss", "goods", "away"] as const) expect(standAt(post, probes, stands)).toEqual(POST);
	});
});

const TICK = 0.15;
const [RAIDER_RUNS, GUARD_RUNS, CARRIES] = [18, 18, 9];

/**
 * One raider, two guards and a bag behind the first post. Half of the raiders
 * fight whoever stands in their way and the others run for it. Blows are worth
 * the same to everybody, so only where people go makes a difference.
 */
function robbed(style: GuardStyle | undefined, seed: number): boolean {
	const rng = new Rng(seed);
	const van = { x: -90, z: rng.nextInteger(-45, 45) };
	const bag = { x: 14, z: rng.nextInteger(-8, 8) };
	const fights = seed % 2 === 0;
	const raider = { at: van as Point, health: 100, holds: false, since: -1, hitAt: -99 };
	const posts = [POST, { x: 4, z: 26 }];
	const guards = posts.map((post) => ({ post, at: post as Point, health: 100, on: false, hitAt: -99 }));
	const step = (from: Point, to: Point, pace: number): Point => {
		const gap = distance(from, to);
		if (gap <= pace * TICK) return to;
		const share = (pace * TICK) / gap;
		return { x: from.x + (to.x - from.x) * share, z: from.z + (to.z - from.z) * share };
	};
	for (let now = 0; now < 90; now += TICK) {
		guards.forEach((each, index) => {
			if (each.health <= 0) return;
			const other = guards[1 - index];
			const sees = distance(each.at, raider.at) <= 45;
			const { goal, attackId } = decide(
				guard("steady", {
					self: each.at,
					order: { kind: "hold", point: each.post },
					style,
					rivals: sees ? [{ id: "raider", position: raider.at }] : [],
					thieves: sees && raider.holds ? [raider.at] : [],
					friend: other.health > 0 ? other.at : undefined,
					shared: other.on ? "raider" : undefined,
					wronged: new Set(guards.some((one) => one.health < 100) ? ["raider"] : []),
					stirred: now - each.hitAt < 6,
				}),
			);
			each.at = step(each.at, goal, GUARD_RUNS);
			each.on = attackId !== undefined;
			if (attackId === undefined || rng.nextNumber() > TICK * 0.9) return;
			raider.health -= 14;
			raider.hitAt = now;
		});
		if (raider.health <= 0) return false;
		const near = guards.find((each) => each.health > 0 && distance(each.at, raider.at) <= 7);
		if (near !== undefined && !raider.holds && (fights || now - raider.hitAt < 0.4)) {
			if (rng.nextNumber() <= TICK * 0.9) {
				near.health -= 14;
				near.hitAt = now;
			}
			if (fights) continue;
		}
		if (raider.holds) {
			raider.at = step(raider.at, van, CARRIES);
			if (distance(raider.at, van) < 1) return true;
		} else if (distance(raider.at, bag) > 1) raider.at = step(raider.at, bag, RAIDER_RUNS);
		else if (now - raider.hitAt < 0.3) raider.since = now;
		else {
			if (raider.since < 0) raider.since = now;
			raider.holds = now - raider.since >= 1;
		}
	}
	return false;
}

describe("A base full of one kind of guard", () => {
	const RAIDS = 500;
	const losses = (style: GuardStyle | undefined) => {
		let lost = 0;
		for (let seed = 1; seed <= RAIDS; seed++) if (robbed(style, seed * 31)) lost += 1;
		return lost / RAIDS;
	};

	it("is about as hard to rob as it always was, whoever they are", () => {
		const usual = losses(undefined);
		for (const trait of ALL) expect(math.abs(losses(CHARACTERS[trait].guard) - usual)).toBeLessThan(0.1);
	});
});
