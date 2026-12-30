import { describe, expect, it } from "../framework";
import { distance, Point } from "shared/carry/carryRules";
import { assign } from "shared/crew/choose";
import { ClaimBoard } from "shared/crew/claims";
import { Permits } from "shared/crew/permits";
import { aroundTarget, ELBOW_ROOM, followSpots, keepApart, shareSpots } from "shared/crew/spots";
import { Helper, lootClaim, personClaim, Situation } from "shared/crew/tasks";
import { Specialty, TraitId } from "shared/family/familyTypes";

const VAN = { x: 0, z: 0 };
const HERE = { x: 40, z: 0 };
const TRAITS: ReadonlyArray<TraitId> = [
	"cautious",
	"quick",
	"steady",
	"hothead",
	"loyal",
	"copycat",
	"loner",
	"grudge",
	"greedy",
	"showoff",
	"scaredy",
	"prankster",
	"chatterbox",
	"sleepyhead",
];
const SPECIALTIES: ReadonlyArray<Specialty> = ["driver", "enforcer", "lookout", "fixer"];

function helper(id: string, changes: Partial<Helper> = {}): Helper {
	return {
		id,
		name: id,
		slot: id === "lou" ? 1 : 2,
		at: { x: 42, z: id === "lou" ? 4 : -4 },
		trait: "steady",
		specialty: "lookout",
		holding: "nothing",
		pace: 18,
		carryPace: 9,
		allyPace: 9,
		pickupSeconds: 0.75,
		liftSeconds: 1,
		shutterSeconds: 4,
		...changes,
	};
}

function scene(changes: Partial<Situation> = {}): Situation {
	return {
		helpers: [helper("lou"), helper("inez")],
		boss: { id: "boss", at: HERE, up: true, holding: false },
		threats: [],
		cargo: [],
		casualties: [],
		shutters: [],
		heldBy: () => undefined,
		...changes,
	};
}
const kindOf = (situation: Situation, id: string) => assign(situation).get(id)?.order.kind;
const CASE = { id: 7, at: { x: 60, z: 0 }, to: VAN };
const sentry = (x: number, z = 0) => ({ id: "sentry", at: { x, z } });

describe("A crew nobody gives orders to", () => {
	it("stays with the Boss while there is nothing to do", () => {
		expect(kindOf(scene(), "lou")).toBe("regroup");
		expect(kindOf(scene(), "inez")).toBe("regroup");
	});

	it("splits up when the case is free: one fetches it and the other goes along", () => {
		const helpers = [helper("lou"), helper("inez", { trait: "quick" })];
		const tasks = assign(scene({ helpers, cargo: [CASE] }));
		expect(tasks.get("inez")!.order.lootId).toBe(7);
		expect(tasks.get("lou")!.order.kind).toBe("cover");
		expect(tasks.get("lou")!.order.allyId).toBe("inez");
	});

	it("leaves the case alone while the Boss has their hands on it", () => {
		const heldBy = (claim: string) => (claim === lootClaim(7) ? "boss" : undefined);
		const tasks = assign(scene({ cargo: [CASE], heldBy }));
		for (const id of ["lou", "inez"]) expect(tasks.get(id)!.order.kind).toBe("regroup");
	});

	it("protects a Boss with full hands instead of only following", () => {
		const boss = { id: "boss", at: HERE, up: true, holding: true };
		const helpers = [helper("lou"), helper("inez", { specialty: "enforcer" })];
		const tasks = assign(scene({ boss, helpers, threats: [sentry(50)] }));
		expect(tasks.get("inez")!.order.kind).toBe("protect");
		expect(tasks.get("inez")!.order.allyId).toBe("boss");
		expect(tasks.get("lou")!.order.kind).toBe("regroup");
	});

	it("sends one person at one rival, and keeps the other free", () => {
		const kinds = [...assign(scene({ threats: [sentry(52)] }))].map(([, task]) => task.order.kind);
		expect(kinds.filter((kind) => kind === "intercept").size()).toBe(1);
		expect(kinds.filter((kind) => kind === "regroup").size()).toBe(1);
	});

	it("stops a second rival beside somebody who carries, however far the Boss is", () => {
		const carrying = { order: { kind: "collect" as const, point: CASE.at, lootId: 7 }, reason: "carry" as const };
		const lou = helper("lou", { at: { x: 100, z: 0 }, holding: "loot", current: carrying });
		const helpers = [lou, helper("inez", { at: { x: 98, z: 0 } }), helper("vic", { at: { x: 96, z: 0 }, slot: 3 })];
		const threats = [sentry(108), { id: "foreman", at: { x: 98, z: 12 } }];
		const tasks = assign(scene({ helpers, threats }));
		expect(tasks.get("inez")!.order.kind).toBe("protect");
		expect(tasks.get("vic")!.order.kind).toBe("intercept");
	});

	it("comes back to the others instead of following a rival away from them", () => {
		const helpers = [helper("lou"), helper("inez", { at: { x: 78, z: 0 } })];
		expect(kindOf(scene({ helpers, threats: [sentry(84)] }), "inez")).toBe("regroup");
	});

	it("does not run after a rival who is far away", () => {
		expect(kindOf(scene({ threats: [sentry(90)] }), "lou")).toBe("regroup");
	});

	it("fetches two cases at once only when nobody is there to stop them", () => {
		const cargo = [CASE, { ...CASE, id: 8, at: { x: 62, z: 6 } }];
		const fetching = (situation: Situation) =>
			[...assign(situation)].filter(([, task]) => task.order.kind === "collect").size();
		expect(fetching(scene({ cargo }))).toBe(2);
		expect(fetching(scene({ cargo, threats: [sentry(85)] }))).toBe(1);
	});

	it("finishes the trip somebody is on", () => {
		const current = {
			order: { kind: "collect" as const, point: CASE.at, lootId: 7 },
			reason: "objective" as const,
		};
		const helpers = [helper("lou", { holding: "loot", current }), helper("inez")];
		const tasks = assign(scene({ helpers, cargo: [{ ...CASE, id: 8 }], threats: [sentry(48)] }));
		expect(tasks.get("lou")!.order).toBe(current.order);
		expect(tasks.get("inez")!.order.allyId).toBe("lou");
	});
});

describe("Somebody is down", () => {
	const frankie = { id: "frankie", name: "Frankie", at: { x: 55, z: 0 }, to: VAN, carried: false };

	it("sends one to help and one to cover", () => {
		const tasks = assign(scene({ casualties: [frankie], threats: [sentry(58)] }));
		const kinds = [...tasks].map(([, task]) => task.order.kind);
		expect(kinds.includes("rescue")).toBe(true);
		expect(kinds.includes("protect")).toBe(true);
	});

	it("comes before a fresh case, whoever they are", () => {
		for (const trait of TRAITS) {
			const helpers = [helper("lou", { trait })];
			expect(kindOf(scene({ helpers, casualties: [frankie], cargo: [CASE] }), "lou")).toBe("rescue");
		}
	});

	it("gets the Boss up first", () => {
		const boss = { id: "boss", name: "Boss", at: HERE, carried: false };
		const tasks = assign(scene({ helpers: [helper("lou")], casualties: [frankie, boss] }));
		expect(tasks.get("lou")!.order.allyId).toBe("boss");
	});

	it("does not start what cannot be finished in time", () => {
		// Fifteen studs there and fifty-five back, over the shoulder: about eight seconds.
		expect(kindOf(scene({ casualties: [{ ...frankie, left: 12 }] }), "lou")).toBe("rescue");
		const late = assign(scene({ casualties: [{ ...frankie, left: 5 }] }));
		for (const id of ["lou", "inez"]) expect(late.get(id)!.order.kind).toBe("regroup");
	});

	it("goes to whoever has learned it, when both could", () => {
		const helpers = [helper("lou"), helper("inez", { habit: "responder" })];
		expect(kindOf(scene({ helpers, casualties: [frankie] }), "inez")).toBe("rescue");
		// But not when that means losing time that matters.
		const far = [helper("lou"), helper("inez", { habit: "responder", at: { x: 200, z: 0 } })];
		expect(kindOf(scene({ helpers: far, casualties: [frankie] }), "lou")).toBe("rescue");
	});
});

describe("An order from the Boss", () => {
	const hold = { kind: "hold" as const, point: { x: 30, z: 0 } };

	it("holds under pressure, whatever comes along", () => {
		const helpers = [helper("lou", { given: hold, trait: "quick" }), helper("inez")];
		const tasks = assign(scene({ helpers, cargo: [CASE], threats: [sentry(45)] }));
		expect(tasks.get("lou")!.order).toBe(hold);
		expect(tasks.get("lou")!.reason).toBe("order");
	});

	it("leaves the rest of the work to whoever is still free", () => {
		const helpers = [helper("lou", { given: hold }), helper("inez")];
		expect(assign(scene({ helpers, cargo: [CASE] })).get("inez")!.order.kind).toBe("collect");
	});

	it("reserves what it is about, so a partner picks something else", () => {
		const given = { kind: "collect" as const, point: CASE.at, lootId: 7 };
		const helpers = [helper("lou", { given }), helper("inez", { trait: "quick", at: CASE.at })];
		expect(assign(scene({ helpers, cargo: [CASE] })).get("inez")!.order.kind).toBe("cover");
	});
});

describe("Who they are", () => {
	it("decides who fetches and who guards, when both are as near", () => {
		const threats = [sentry(75)];
		for (const [fetches, guards] of [
			["quick", "cautious"],
			["quick", "steady"],
		] as const) {
			const helpers = [helper("lou", { trait: guards }), helper("inez", { trait: fetches })];
			const tasks = assign(scene({ helpers, cargo: [CASE], threats }));
			expect(tasks.get("inez")!.order.kind).toBe("collect");
			expect(tasks.get("lou")!.order.kind).toBe("cover");
		}
	});

	it("keeps a Steady recruit on their work when somebody a little closer turns up", () => {
		const claim = lootClaim(7);
		const current = {
			order: { kind: "collect" as const, point: CASE.at, lootId: 7 },
			reason: "objective" as const,
			claim,
		};
		const runner = (trait: TraitId) => [
			helper("lou", { trait, current, at: { x: 5, z: 0 } }),
			helper("inez", { trait: "quick", at: { x: 45, z: 0 } }),
		];
		expect(kindOf(scene({ helpers: runner("steady"), cargo: [CASE] }), "lou")).toBe("collect");
		expect(kindOf(scene({ helpers: runner("cautious"), cargo: [CASE] }), "inez")).toBe("collect");
	});

	it("only sends Quick Hands ahead to where the case will land", () => {
		const arriving = { x: 80, z: 0 };
		for (const trait of TRAITS) {
			const helpers = [helper("lou", { trait })];
			expect(kindOf(scene({ helpers, arriving }), "lou")).toBe(trait === "quick" ? "watch" : "regroup");
		}
	});

	it("lets a Fixer clear the shutter, and an Enforcer step in between", () => {
		const helpers = [
			helper("lou", { specialty: "fixer", shutterSeconds: 2 }),
			helper("inez", { specialty: "enforcer" }),
		];
		const boss = { id: "boss", at: HERE, up: true, holding: true };
		const shutters = [{ id: "bay", at: { x: 45, z: 10 } }];
		const tasks = assign(scene({ helpers, boss, shutters, threats: [sentry(50)] }));
		expect(tasks.get("lou")!.order.kind).toBe("repair");
		expect(tasks.get("inez")!.order.kind).toBe("protect");
	});

	it("gives every trait with every specialty something sensible to do", () => {
		const boss = { id: "boss", at: HERE, up: true, holding: true };
		for (const trait of TRAITS) {
			for (const specialty of SPECIALTIES) {
				const lou = [helper("lou", { trait, specialty })];
				expect(kindOf(scene({ helpers: lou, cargo: [CASE] }), "lou")).toBe("collect");
				// In front of the Boss, or straight at the rival: either way somebody deals with it.
				const kind = kindOf(scene({ helpers: lou, boss, threats: [sentry(50)] }), "lou");
				expect(kind).toBe(trait === "hothead" || trait === "showoff" ? "intercept" : "protect");
				expect(kindOf(scene({ helpers: lou }), "lou")).toBe("regroup");
			}
		}
	});

	it("answers the same way every time, and keeps the very same order while nothing changes", () => {
		const first = assign(scene({ cargo: [CASE] }));
		const again = scene({
			cargo: [CASE],
			helpers: [helper("lou", { current: first.get("lou") }), helper("inez", { current: first.get("inez") })],
		});
		for (const id of ["lou", "inez"]) expect(assign(again).get(id)).toBe(first.get(id));
	});
});

describe("Claims", () => {
	it("let one person have it, and the Boss take over", () => {
		const claims = new ClaimBoard();
		expect(claims.claim(lootClaim(1), "lou")).toBe(true);
		expect(claims.claim(lootClaim(1), "inez")).toBe(false);
		expect(claims.claim(lootClaim(1), "boss", true)).toBe(true);
		expect(claims.claim(lootClaim(1), "lou")).toBe(false);
		// Two Bosses in the same fight: whoever was first.
		expect(claims.claim(lootClaim(1), "other boss", true)).toBe(false);
	});

	it("keep two rescuers from two families off the same person", () => {
		const claims = new ClaimBoard();
		claims.claim(personClaim("frankie"), "their recruit");
		const frankie = { id: "frankie", name: "Frankie", at: { x: 55, z: 0 }, to: VAN, carried: false };
		const heldBy = (claim: string) => claims.holder(claim);
		expect(kindOf(scene({ casualties: [frankie], heldBy }), "lou")).toBe("regroup");
		claims.release("their recruit");
		const kinds = [...assign(scene({ casualties: [frankie], heldBy }))].map(([, task]) => task.order.kind);
		expect(kinds.includes("rescue")).toBe(true);
	});

	it("are let go of all at once, except for what somebody is still on", () => {
		const claims = new ClaimBoard();
		claims.claim("a", "lou");
		claims.claim("b", "lou");
		claims.release("lou", "b");
		expect(claims.holder("a")).toBeUndefined();
		expect(claims.holder("b")).toBe("lou");
	});
});

describe("One trip for one thing the Boss does", () => {
	it("in a raid, opens a source once for every fresh grab", () => {
		const permits = new Permits();
		expect(permits.mayFetchFrom("safe")).toBe(false);
		permits.touch("safe", "take 1");
		permits.touch("safe", "take 1");
		expect(permits.mayFetchFrom("safe")).toBe(true);
		expect(permits.mayFetchFrom("register")).toBe(false);
		permits.spend("safe");
		// Holding the button on the very same thing does not open it again.
		permits.touch("safe", "take 1");
		expect(permits.mayFetchFrom("safe")).toBe(false);
		permits.touch("safe", "take 2");
		permits.touch("safe", "take 3");
		permits.spend("safe");
		expect(permits.mayFetchFrom("safe")).toBe(false);
	});

	it("on a job, waits until the Boss has begun, and never goes back for what was put down", () => {
		const permits = new Permits();
		expect(permits.mayFetch(1)).toBe(false);
		permits.begin();
		expect(permits.mayFetch(1)).toBe(true);
		permits.close(1);
		expect(permits.mayFetch(1)).toBe(false);
		expect(permits.mayFetch(2)).toBe(true);
	});
});

describe("Where they stand", () => {
	const rival = { x: 0, z: 0 };
	it("comes at a rival from another side than a friend", () => {
		const friend: Point = { x: 4, z: 0 };
		const spot = aroundTarget(rival, { x: 6, z: 1 }, 4, [friend]);
		expect(distance(spot, friend)).toBeGreaterThan(ELBOW_ROOM);
		expect(distance(spot, rival)).toBeCloseTo(4, 4);
		// Alone they simply come straight at them.
		const alone = aroundTarget(rival, { x: 6, z: 0 }, 4, []);
		expect(alone.x).toBeCloseTo(4, 4);
	});

	it("finds room for three around one", () => {
		const spots = new Array<Point>();
		for (const from of [
			{ x: 6, z: 0 },
			{ x: 6, z: 1 },
			{ x: 6, z: -1 },
		])
			spots.push(aroundTarget(rival, from, 4, spots));
		for (let a = 0; a < 3; a++)
			for (let b = a + 1; b < 3; b++) expect(distance(spots[a], spots[b])).toBeGreaterThan(ELBOW_ROOM);
	});

	it("steps out of somebody else's place", () => {
		const spot = keepApart({ x: 1, z: 0 }, { x: 5, z: 0 }, [{ x: 0, z: 0 }]);
		expect(distance(spot, { x: 0, z: 0 })).toBeCloseTo(ELBOW_ROOM, 4);
		const same = keepApart({ x: 0, z: 0 }, { x: 5, z: 0 }, [{ x: 0, z: 0 }]);
		expect(same.x).toBeCloseTo(ELBOW_ROOM, 4);
	});

	it("follows on both sides, never in front of the Boss, and does not cross over", () => {
		for (const way of [
			{ x: 0, z: -1 },
			{ x: 1, z: 0 },
		]) {
			const spots = followSpots({ at: HERE, way });
			for (const spot of spots) {
				const ahead = (spot.x - HERE.x) * way.x + (spot.z - HERE.z) * way.z;
				expect(ahead).toBeLessThan(0);
				expect(distance(spot, HERE)).toBeGreaterThan(4);
				expect(distance(spot, HERE)).toBeLessThan(7);
			}
			expect(distance(spots[0], spots[1])).toBeGreaterThan(ELBOW_ROOM);
			expect(shareSpots([spots[1], spots[0]], spots)).toEqual([1, 0]);
			expect(shareSpots(spots, spots)).toEqual([0, 1]);
		}
	});
});

/** Two recruits, one case behind a watchman, and a Boss who only looks on. Everybody walks in a straight line. */
function payday(traits: readonly [TraitId, TraitId]) {
	const [van, landing, guard] = [
		{ x: 38, z: -29 },
		{ x: -30, z: -69 },
		{ x: -8, z: -70 },
	];
	const people = traits.map((trait, index) => ({
		helper: helper(index === 0 ? "lou" : "inez", { trait, at: { x: 24 + index * 4, z: -34 } }),
		at: { x: 24 + index * 4, z: -34 } as Point,
		task: undefined as Helper["current"],
		holding: "nothing" as Helper["holding"],
		since: 0,
	}));
	let [swaps, runner] = [0, ""];
	for (let now = 0; now < 40; now += 0.25) {
		const sees = people.some((each) => distance(each.at, guard) < 46);
		const taken = people.some((each) => each.holding === "loot");
		const tasks = assign(
			scene({
				helpers: people.map((each) => ({
					...each.helper,
					at: each.at,
					holding: each.holding,
					current: each.task,
				})),
				boss: { id: "boss", at: { x: 20, z: -36 }, up: true, holding: false },
				threats: sees ? [{ id: "guard", at: guard }] : [],
				cargo: taken ? [] : [{ id: 7, at: landing, to: van }],
			}),
		);
		for (const each of people) {
			each.task = tasks.get(each.helper.id);
			const { kind, point, allyId } = each.task!.order;
			if (kind === "collect" && runner !== each.helper.id) {
				if (runner !== "") swaps += 1;
				runner = each.helper.id;
			}
			const friend = people.find((other) => other.helper.id === allyId);
			const goal = each.holding === "loot" ? van : (friend?.at ?? point);
			const gap = distance(each.at, goal);
			const step = (each.holding === "loot" ? each.helper.carryPace : each.helper.pace) * 0.25;
			if (gap > step) {
				each.since = now;
				each.at = {
					x: each.at.x + ((goal.x - each.at.x) / gap) * step,
					z: each.at.z + ((goal.z - each.at.z) / gap) * step,
				};
			} else if (each.holding === "loot") return { seconds: now, swaps };
			else if (kind === "collect" && now - each.since >= each.helper.pickupSeconds) each.holding = "loot";
		}
	}
	return { seconds: math.huge, swaps };
}

describe("A whole trip past a watchman", () => {
	it("does not make up its mind again at every step of the watchman", () => {
		const carrier = helper("inez", { at: { x: 0, z: 0 }, holding: "loot" });
		let task: Helper["current"];
		let changes = 0;
		// To and fro over the line, like somebody who circles.
		for (let i = 0; i < 40; i++) {
			const guard = sentry(0, 17 + (i % 2) * 6);
			const boss = { id: "boss", at: { x: 0, z: -30 }, up: true, holding: false };
			const helpers = [helper("lou", { at: { x: 3, z: 4 }, current: task }), carrier];
			const chosen = assign(scene({ helpers, boss, threats: [guard] })).get("lou")!;
			if (task !== undefined && chosen.order.kind !== task.order.kind) changes += 1;
			task = chosen;
		}
		expect(task!.order.kind).toBe("protect");
		expect(changes).toBe(0);
	});

	it("gets the case home without ever trading places, whoever the two are", () => {
		for (const first of TRAITS) {
			for (const second of TRAITS) {
				const { seconds, swaps } = payday([first, second]);
				expect(swaps).toBe(0);
				expect(seconds).toBeLessThan(20);
			}
		}
	});
});
