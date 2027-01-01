import { describe, expect, it } from "../framework";
import {
	canStage,
	Choices,
	CommandRequest,
	needsHands,
	orderFrom,
	sectorAt,
	signalFor,
	stagingSpot,
	targetOf,
	WHEEL,
	whyNot,
} from "shared/crew/commands";
import { AllyOption, CrewOrder, LootOption } from "shared/crew/orders";

const bag: LootOption = { id: 1, kind: "cash", position: { x: 30, z: 0 }, state: "home" };
const crate: LootOption = { id: 2, kind: "crate", position: { x: 60, z: 0 }, state: "home" };
const boss: AllyOption = { id: "boss", name: "Boss", position: { x: 0, z: 0 }, down: false, sittingOut: false };
const lou: AllyOption = { id: "lou", name: "Lou", position: { x: 5, z: 5 }, down: false, sittingOut: false };
const inez: AllyOption = { id: "inez", name: "Inez", position: { x: 9, z: 0 }, down: false, sittingOut: false };

function choices(changes: Partial<Choices> = {}): Choices {
	return { recruitId: "inez", hands: "nothing", loot: [bag, crate], allies: [boss, lou, inez], ...changes };
}

describe("The wheel", () => {
	it("keeps its five parts in the same place, clockwise from the top", () => {
		const at = (degrees: number) =>
			sectorAt(math.sin(math.rad(degrees)) * 90, -math.cos(math.rad(degrees)) * 90, 40);
		expect(at(0)).toBe("hold");
		expect(at(72)).toBe("cover");
		expect(at(144)).toBe("collect");
		expect(at(216)).toBe("rescue");
		expect(at(288)).toBe("regroup");
		// Up to the lines in between.
		expect(at(35)).toBe("hold");
		expect(at(37)).toBe("cover");
		expect(at(-35)).toBe("hold");
	});

	it("does nothing in the middle", () => {
		expect(sectorAt(10, 10, 40)).toBeUndefined();
		expect(sectorAt(0, 0, 40)).toBeUndefined();
	});

	it("says why a part cannot be used, and never lets go of somebody wounded", () => {
		expect(whyNot("rescue", choices())).toBe("Nobody is down");
		expect(whyNot("collect", choices({ loot: [{ ...bag, state: "carried" }] }))).toBe("Nothing to collect");
		for (const command of WHEEL) {
			const problem = whyNot(command, choices({ hands: "person", allies: [boss, { ...lou, down: true }, inez] }));
			expect(problem).toBe(command === "regroup" ? undefined : "Carrying somebody");
		}
	});

	it("asks before a case is put down, and only when that is needed", () => {
		expect(needsHands("rescue", "loot")).toBe(true);
		expect(needsHands("collect", "loot")).toBe(true);
		expect(needsHands("hold", "loot")).toBe(false);
		expect(needsHands("regroup", "loot")).toBe(false);
		expect(needsHands("rescue", "nothing")).toBe(false);
	});
});

describe("Pointing at somebody on watch", () => {
	const sid = { name: "Sid", position: { x: 20, z: 20 }, y: 16 };

	it("means him, with Hold and with Cover alike, and on his own floor", () => {
		for (const command of ["hold", "cover"] as const) {
			const request = targetOf(command, choices({ quiet: [sid] }), { x: 21, y: 18, z: 21 }) as CommandRequest;
			expect(request.kind).toBe("hold");
			expect(request.at?.Y).toBe(16);
			expect(request.at?.X).toBe(20);
		}
	});

	it("is an ordinary order anywhere else, and with nobody on watch", () => {
		expect((targetOf("hold", choices({ quiet: [sid] }), { x: 40, z: 21 }) as CommandRequest).at?.X).toBe(40);
		expect((targetOf("hold", choices(), { x: 21, z: 21 }) as CommandRequest).at?.X).toBe(21);
		expect((targetOf("cover", choices({ quiet: [sid] }), { x: 4, z: 4 }) as CommandRequest).ally).toBe("lou");
	});
});

describe("What an order is about", () => {
	it("is clear when there is only one", () => {
		expect((targetOf("collect", choices({ loot: [bag] }), undefined) as CommandRequest).loot).toBe(1);
		const hurt = choices({ allies: [boss, { ...lou, down: true }, inez] });
		expect((targetOf("rescue", hurt, undefined) as CommandRequest).ally).toBe("lou");
	});

	it("is what the Boss points at when there are more, or has to be picked", () => {
		expect((targetOf("collect", choices(), { x: 58, z: 2 }) as CommandRequest).loot).toBe(2);
		expect(targetOf("collect", choices(), { x: 45, z: 0 })).toBe("ask");
		expect((targetOf("cover", choices(), { x: 4, z: 4 }) as CommandRequest).ally).toBe("lou");
		expect(targetOf("cover", choices(), undefined)).toBe("ask");
	});

	it("is looked up again by the server", () => {
		const order = orderFrom({ kind: "collect", loot: 2 }, choices()) as CrewOrder;
		expect(order.lootId).toBe(2);
		expect(order.point).toEqual(crate.position);
		// Somebody else was faster, or it was never there.
		expect(orderFrom({ kind: "collect", loot: 2 }, choices({ loot: [bag] }))).toBe("Too late for that one");
		expect(orderFrom({ kind: "rescue", ally: "lou" }, choices())).toBe("Nobody is down");
		expect(orderFrom({ kind: "cover", ally: "inez" }, choices())).toBe("That has changed");
	});

	it("never makes anybody drop a case without a yes", () => {
		const hurt = choices({ hands: "loot", allies: [boss, { ...lou, down: true }, inez] });
		expect(orderFrom({ kind: "rescue", ally: "lou" }, hurt)).toBe("Hands full");
		expect((orderFrom({ kind: "rescue", ally: "lou", drop: true }, hurt) as CrewOrder).allyId).toBe("lou");
	});
});

describe("On signal", () => {
	it("is for getting into place, never for a rescue", () => {
		expect(WHEEL.filter((command) => canStage(command))).toEqual(["hold", "cover", "collect"]);
	});

	it("waits close to the work, and out of a rival's reach", () => {
		const from = { x: 0, z: 0 };
		const near = stagingSpot(from, { x: 40, z: 0 }, []);
		expect(near.x).toBeCloseTo(31, 5);
		const careful = stagingSpot(from, { x: 40, z: 0 }, [{ id: "sentry", at: { x: 38, z: 0 } }]);
		expect(careful.x).toBeLessThan(20);
		expect(careful.x).toBeGreaterThan(10);
		// With nowhere better to go they wait where they are.
		expect(stagingSpot(from, { x: 40, z: 0 }, [{ id: "sentry", at: { x: 15, z: 0 } }])).toEqual(from);
		expect(stagingSpot(from, { x: 6, z: 0 }, [])).toEqual(from);
	});

	it("never quietly sends one half of a pair", () => {
		expect(signalFor(["ready", "ready"])).toBe("all");
		expect(signalFor(["ready", "blocked"])).toBe("some");
		expect(signalFor(["ready", "staging"])).toBe("some");
		expect(signalFor(["staging"])).toBe("none");
		expect(signalFor(["ready"])).toBe("all");
	});
});
