import { describe, expect, it } from "../framework";
import { CARRIER_RADIUS, contains, findTrap, grow, overlaps, reachable } from "../floorplan";
import { distance, Point } from "shared/carry/carryRules";
import { CARRY_SPEED, SPRINT_SPEED, WALK_SPEED } from "shared/config/balance";
import {
	AWNING_REACH,
	awningOf,
	canThrow,
	CART_REACH,
	CART_SPOT,
	crankSpot,
	Edition,
	EXTRA_START,
	extraTask,
	flight,
	goesIn,
	outOf,
	planExtra,
	SHOPS,
	SHUTTER_MAN_SPEED,
	SHUTTER_MAN_START,
	walkTo,
	WIND_SECONDS,
	windowOf,
} from "shared/jobs/extraRules";
import {
	Broadcast,
	boxOf,
	CYCLE,
	JAM_SECONDS,
	LINE_NAMES,
	LIVE_START,
	liveTask,
	MIC_REACH,
	micSpot,
	planLive,
	SQUEAL_SECONDS,
	TALK_SECONDS,
	TRAVEL_SECONDS,
	wire,
} from "shared/jobs/liveRules";
import {
	CATWALK,
	CATWALK_HEIGHT,
	DOOR_X,
	HALL_HEIGHT,
	HALL_Z,
	HATCH,
	PAPER_BLOCKS,
	PAPER_BOUNDS,
	PAPER_GIVE_UP,
	PAPER_PAINTS,
	PAPER_TRIM,
	PAPER_UNSEEN,
	SHOP_Z,
	STAIR_FOOT,
	STAIR_STEPS,
	STREET,
} from "shared/jobs/paperLayout";
import {
	BAND_SECONDS,
	BELT_SPEED,
	BRANCH_SPEED,
	catchSpot,
	chute,
	CHUTE_SPEED,
	FIRST_PAGE,
	FORK,
	GRAB_REACH,
	HALVES,
	HEAVY_POST,
	hideout,
	LEVER,
	LEVER_REACH,
	LOUD_REACH,
	LOUD_SPOT,
	NOTICE_SECONDS,
	otherSide,
	PAGE_GAP,
	planPress,
	plateSpot,
	PRESS_START,
	pressTask,
	PRINT_REACH,
	printSpot,
	Proof,
	RUNNER_POST,
	SIDES,
	tableOf,
	TO_FORK,
	toTable,
	toWindow,
	trayOf,
} from "shared/jobs/pressRules";
import { secondsFor } from "shared/jobs/track";
import { Rng } from "shared/rng";
import { MOST_TEXT } from "shared/tags";
import { Rect, Spot } from "shared/world/districtLayout";

const SPREAD = 4999;
/** The belts, presses, frames, signs and people of the busiest version. */
const MOVING_PARTS = 105;
/** Crew run at 18 a second when they have far to go, and slow down for the last 14 studs. */
const crewSeconds = (studs: number) => math.max(0, studs - 14) / 18 + math.min(14, studs) / 14;

function fits(text: string): void {
	if (text.size() > MOST_TEXT) throw `"${text}" is ${text.size()} long`;
}
function walk(way: ReadonlyArray<Point>): number {
	let total = 0;
	for (let i = 1; i < way.size(); i++) total += distance(way[i - 1], way[i]);
	return total;
}

describe("Paper Row", () => {
	const onFoot = reachable(PAPER_BOUNDS, PAPER_BLOCKS, PRESS_START);

	it("fits its bounds, has no way out and no gap people get stuck in", () => {
		for (const block of PAPER_BLOCKS) if (!contains(PAPER_BOUNDS, block)) throw `${block.name} sticks out`;
		expect(findTrap(PAPER_BLOCKS)).toBe(undefined);
		for (let x = PAPER_BOUNDS.x0; x < PAPER_BOUNDS.x1; x++) {
			for (const z of [-159, -140, -3]) if (onFoot({ x, z })) throw `out at (${x}, ${z})`;
		}
		for (let z = PAPER_BOUNDS.z0; z < PAPER_BOUNDS.z1; z++) {
			for (const x of [-89, 89]) if (onFoot({ x, z })) throw `out at (${x}, ${z})`;
		}
	});

	it("is closed higher than anyone can jump from the catwalk or a table", () => {
		const reachTop = CATWALK_HEIGHT + 7.2;
		for (const { name, y0, y1 } of PAPER_BLOCKS) {
			if (["House", "StreetEnd", "Shops", "DinerFront"].includes(name) && y0 === 0 && y1 > 9) {
				expect(y1).toBeGreaterThan(reachTop);
			}
		}
		expect(HALL_HEIGHT).toBeGreaterThan(reachTop);
	});

	it("leads from the hall to the street by either door", () => {
		const [west, east]: ReadonlyArray<Rect> = [
			{ x0: -DOOR_X[1], x1: -DOOR_X[0], z0: HALL_Z, z1: -82 },
			{ x0: DOOR_X[0], x1: DOOR_X[1], z0: HALL_Z, z1: -82 },
		];
		for (const closed of [west, east]) {
			expect(reachable(PAPER_BOUNDS, PAPER_BLOCKS, PRESS_START, [closed])(HATCH)).toBe(true);
		}
		expect(reachable(PAPER_BOUNDS, PAPER_BLOCKS, PRESS_START, [west, east])(HATCH)).toBe(false);
	});

	it("has stairs anyone can climb, onto a catwalk that runs over the street", () => {
		const steps = PAPER_BLOCKS.filter((block) => block.name === "Stair");
		expect(steps.size()).toBe(STAIR_STEPS);
		steps.forEach((step, i) => {
			expect(step.y1 - (i === 0 ? 0 : steps[i - 1].y1)).toBeLessThan(1);
			expect(step.z1).toBe(i === 0 ? STAIR_FOOT : steps[i - 1].z0);
		});
		expect(steps[steps.size() - 1].y1).toBeGreaterThan(CATWALK_HEIGHT - 0.01);
		expect(steps[steps.size() - 1].z0).toBe(CATWALK.z1);
		expect(onFoot({ x: 15, z: STAIR_FOOT + 3 })).toBe(true);
		// Nothing solid on the way along it, up to a head above the tallest.
		const way: Rect = { x0: 7, x1: 18, z0: CATWALK.z0, z1: CATWALK.z1 };
		for (const block of PAPER_BLOCKS) {
			if (block.y1 <= CATWALK_HEIGHT || block.y0 >= CATWALK_HEIGHT + 8) continue;
			if (overlaps(block, way)) throw `${block.name} blocks the catwalk`;
		}
		// People walk underneath it, and land in the street when they jump off the end.
		expect(onFoot({ x: 12, z: -92 })).toBe(true);
		expect(onFoot({ x: 12, z: CATWALK.z0 - 4 })).toBe(true);
	});

	it("stays small enough for phones, with nothing inside out", () => {
		const parts = PAPER_TRIM.size() + PAPER_BLOCKS.size() + MOVING_PARTS;
		if (parts > 350) throw `${parts} parts`;
		expect(PAPER_TRIM.filter((piece) => piece.light !== undefined).size()).toBeLessThanOrEqual(10);
		for (const piece of [...PAPER_TRIM, ...PAPER_BLOCKS]) {
			for (const length of [piece.x1 - piece.x0, piece.y1 - piece.y0, piece.z1 - piece.z0]) {
				if (length < 0.049 || length > 2048) throw `${piece.name} is ${length} studs`;
			}
		}
		const names = new Set<string>(PAPER_BLOCKS.map((block) => block.name));
		for (const name of PAPER_UNSEEN) expect(names.has(name)).toBe(true);
		for (const [name] of pairs(PAPER_PAINTS)) expect(names.has(name as string)).toBe(true);
	});

	it("never looks solid where people can walk through it", () => {
		const inside: ReadonlyArray<Rect> = [{ x0: -40, x1: 40, z0: -82, z1: -8 }, STREET];
		for (const piece of PAPER_TRIM) {
			if (piece.y1 <= 0.6 || piece.y0 >= 8 || !inside.some((room) => overlaps(room, piece))) continue;
			if (!PAPER_BLOCKS.some((block) => block.y1 > 1 && contains(grow(block, CARRIER_RADIUS / 2), piece))) {
				throw `${piece.name} at (${piece.x0}, ${piece.y0}, ${piece.z0}) stands where people walk`;
			}
		}
	});
});

describe("Stop the presses", () => {
	const onFoot = reachable(PAPER_BOUNDS, PAPER_BLOCKS, PRESS_START);
	const flat = (points: ReadonlyArray<Vector3>): Array<Spot> => points.map(({ X, Z }) => ({ x: X, z: Z }));

	it("puts every spot of both plans in reach, with one meaning to a place", () => {
		const spots: Array<Spot> = [LOUD_SPOT, HATCH, PAPER_GIVE_UP, RUNNER_POST, HEAVY_POST];
		for (const side of SIDES) spots.push(printSpot(side), plateSpot(side), trayOf(side), hideout(side));
		for (const spot of spots) if (!onFoot(spot)) throw `(${spot.x}, ${spot.z}) cannot be reached`;
		for (const side of SIDES) {
			expect(distance(printSpot(side), plateSpot(side))).toBeGreaterThan(PRINT_REACH);
			expect(distance(printSpot(side), LOUD_SPOT)).toBeGreaterThan(PRINT_REACH + LOUD_REACH);
			expect(distance(printSpot(side), PAPER_GIVE_UP)).toBeGreaterThan(20);
			// Near enough to a table to snatch a page from it.
			expect(onFoot(catchSpot(side))).toBe(true);
			expect(distance(catchSpot(side), tableOf(side)) + 2).toBeLessThan(GRAB_REACH);
		}
		expect(LEVER.x > CATWALK.x0 && LEVER.x < CATWALK.x1 && LEVER.z > CATWALK.z0 && LEVER.z < CATWALK.z1).toBe(true);
		expect(LEVER.y).toBe(CATWALK_HEIGHT);
		// Both the belt and the choice are a few steps from the start.
		expect(distance(PRESS_START, LOUD_SPOT)).toBeLessThan(15);
		expect(distance(PRESS_START, printSpot("west"))).toBeLessThan(40);
	});

	it("gives the Boss time to reach the lever before the first page, even at a walk", () => {
		const way = [LOUD_SPOT, { x: 13, z: -39 }, { x: 15, z: STAIR_FOOT }, { x: 15, z: CATWALK.z1 }];
		const studs = walk([...way, { x: LEVER.x + 4, z: LEVER.z + LEVER_REACH - 4 }]);
		const page = FIRST_PAGE + secondsFor({ points: TO_FORK, speed: BELT_SPEED });
		expect(studs / WALK_SPEED + 1).toBeLessThan(page - BAND_SECONDS);
		expect(PAGE_GAP).toBeGreaterThan(6);
	});

	it("beats the runner when the lever is thrown late, and never when it is left alone", () => {
		// He has crossed as soon as he can reach the other table.
		const studs = distance(catchSpot("west"), tableOf("east")) - GRAB_REACH;
		const crossing = NOTICE_SECONDS + studs / 18;
		for (const side of SIDES) {
			const branch = secondsFor({ points: toTable(side), speed: BRANCH_SPEED });
			expect(BAND_SECONDS + branch + 0.3).toBeLessThan(crossing);
			// Thrown long before, he has all the time he needs.
			expect(crossing).toBeLessThan(branch + PAGE_GAP);
			const page = FIRST_PAGE + secondsFor({ points: TO_FORK, speed: BELT_SPEED });
			// From his post to either table, with a second to load into the place first.
			const settles = 2 + NOTICE_SECONDS + 0.5 + crewSeconds(distance(RUNNER_POST, catchSpot(side)));
			expect(settles).toBeLessThan(page);
			// Low enough there for a man to reach, and out of everybody's way before.
			expect(toTable(side)[1].Y).toBeLessThan(6);
		}
		expect(FORK.Y - 1.5).toBeGreaterThan(CATWALK_HEIGHT);
	});

	it("never carries a page far, and puts the trays beside the hatch", () => {
		for (const side of SIDES) {
			expect(distance(trayOf(side), HATCH) / CARRY_SPEED).toBeLessThan(3);
			expect(distance(hideout(side), HATCH) / CARRY_SPEED).toBeLessThan(9);
			expect(secondsFor({ points: chute(side), speed: CHUTE_SPEED })).toBeLessThan(7);
			const last = flat(chute(side))[3];
			expect(last).toEqual(trayOf(side));
			expect(toWindow(side)[0]).toEqual(toTable(side)[1]);
			expect(toWindow(side)[1].Z).toBeGreaterThan(SHOP_Z);
		}
	});

	it("plays the same setup the same way, and uses every one", () => {
		const seen = new Set<string>();
		for (let seed = 1; seed <= 300; seed++) {
			const plan = planPress(new Rng(seed * SPREAD));
			expect(planPress(new Rng(seed * SPREAD))).toEqual(plan);
			seen.add(`${plan.plates.west} ${plan.plates.east}`);
			seen.add(plan.belt);
			seen.add(`${plan.first} first`);
		}
		expect(seen.size()).toBe(4 + 2 + 2);
	});

	it("can be done on the quiet presses from every setup, whatever is printed twice", () => {
		for (let seed = 1; seed <= 100; seed++) {
			const proof = new Proof(planPress(new Rng(seed * SPREAD)));
			expect(proof.choose("quiet")).toBe(true);
			expect(proof.choose("loud")).toBe(false);
			// The same half from both sides counts once.
			const half = proof.plates.west;
			if (proof.plates.east !== half) proof.turnPlate("east");
			expect(proof.deliver(proof.plates.west)).toBe(true);
			expect(proof.deliver(proof.plates.east)).toBe(false);
			expect(proof.isDone()).toBe(false);
			expect(proof.canPrint()).toBe(true);
			proof.turnPlate("east");
			expect(proof.missing()).toEqual([proof.plates.east]);
			expect(proof.deliver(proof.plates.east)).toBe(true);
			expect(proof.isDone()).toBe(true);
			expect(proof.canPrint()).toBe(false);
		}
	});

	it("keeps what Sal has when a page is stolen, and takes either the page or a new print of it", () => {
		for (const half of HALVES) {
			const proof = new Proof(planPress(new Rng(7)));
			proof.choose("loud");
			expect(proof.canPrint()).toBe(false);
			proof.steal(half);
			expect(proof.canPrint()).toBe(true);
			const other = half === "left" ? "right" : "left";
			expect(proof.deliver(other)).toBe(true);
			expect(proof.stolen).toBe(half);
			expect(proof.missing()).toEqual([half]);
			expect(proof.deliver(half)).toBe(true);
			expect(proof.stolen).toBe(undefined);
			expect(proof.isDone()).toBe(true);
			// The one he still had is worth nothing now.
			expect(proof.deliver(half)).toBe(false);
		}
		const proof = new Proof(planPress(new Rng(7)));
		const { belt } = proof;
		proof.flipBelt();
		expect(proof.belt).toBe(otherSide(belt));
	});

	it("says what to do next in lines that fit", () => {
		for (const plan of [undefined, "loud", "quiet"] as const) {
			for (let bits = 0; bits < 32; bits++) {
				const on = (bit: number) => math.floor(bits / bit) % 2 === 1;
				const proof = new Proof(planPress(new Rng(3)));
				if (plan !== undefined) proof.choose(plan);
				if (on(1)) proof.steal("right");
				if (on(2)) proof.deliver("left");
				const loose = on(8) ? ("right" as const) : undefined;
				fits(pressTask({ proof, onBelt: on(4), loose, carrying: on(16) }));
			}
		}
		fits("Turn the plate to the right half");
	});
});

describe("Extra edition", () => {
	const onFoot = reachable(PAPER_BOUNDS, PAPER_BLOCKS, EXTRA_START);
	/** Where somebody in a hurry would stop to throw. */
	const throwFrom = (index: number): Spot => {
		const shop = SHOPS[index];
		const { x, z } = windowOf(shop);
		return { x: x - 4 * (x > 0 ? 1 : -1), z: z + outOf(shop) * 20 };
	};

	it("puts the cart, every window and every awning in reach", () => {
		expect(onFoot(CART_SPOT)).toBe(true);
		expect(distance(EXTRA_START, CART_SPOT)).toBeLessThanOrEqual(CART_REACH);
		SHOPS.forEach((shop, i) => {
			const from = throwFrom(i);
			if (!onFoot(from)) throw `cannot throw at the ${shop.name}`;
			expect(canThrow(shop, from) && goesIn(shop, from)).toBe(true);
			expect(onFoot(awningOf(shop))).toBe(true);
			expect(onFoot(crankSpot(shop))).toBe(true);
			// One button never means two things: no other window can be thrown at from here.
			for (const other of SHOPS) if (other.side !== shop.side) expect(canThrow(other, from)).toBe(false);
			expect(distance(awningOf(shop), HATCH)).toBeGreaterThan(AWNING_REACH);
			for (const point of walkTo(SHUTTER_MAN_START, shop)) expect(onFoot(point)).toBe(true);
		});
	});

	it("walks the shutter man round everything solid", () => {
		for (const first of SHOPS) {
			for (const second of SHOPS) {
				if (first.side === second.side) continue;
				const way = [...walkTo(SHUTTER_MAN_START, first), ...walkTo(crankSpot(first), second)];
				for (let i = 1; i < way.size(); i++) {
					const [a, b] = [way[i - 1], way[i]];
					const steps = math.max(1, math.ceil(distance(a, b)));
					for (let step = 0; step <= steps; step++) {
						const share = step / steps;
						const at = { x: a.x + (b.x - a.x) * share, z: a.z + (b.z - a.z) * share };
						if (!onFoot(at)) throw `he walks into something at (${at.x}, ${at.z})`;
					}
				}
			}
		}
	});

	it("is won by going where he goes first, and costs a detour otherwise", () => {
		SHOPS.forEach((first, i) => {
			SHOPS.forEach((second, k) => {
				if (first.side === second.side) return;
				const [a, b] = [throwFrom(i), throwFrom(k)];
				const his = walk(walkTo(SHUTTER_MAN_START, first)) / SHUTTER_MAN_SPEED + WIND_SECONDS;
				const later = his + walk(walkTo(crankSpot(first), second)) / SHUTTER_MAN_SPEED + WIND_SECONDS;
				// Even at a walk, with a moment to line up each throw.
				expect(distance(CART_SPOT, a) / WALK_SPEED + 1.5).toBeLessThan(his);
				expect((distance(CART_SPOT, a) + distance(a, b)) / WALK_SPEED + 4).toBeLessThan(later);
				// The other way round, his first window is shut by the time anyone is back.
				expect((distance(CART_SPOT, b) + distance(a, b)) / SPRINT_SPEED + 2.5).toBeGreaterThan(his);
			});
		});
	});

	it("sends a good throw through the window and a bad one to the pavement", () => {
		for (const shop of SHOPS) {
			const { x, z } = windowOf(shop);
			const out = outOf(shop);
			const good = flight(shop, { x: x + 3, z: z + out * 15 });
			expect(math.abs(good[good.size() - 1].Z - z)).toBeLessThan(1);
			const badly = { x: x + 9, z: z + out * 15 };
			expect(canThrow(shop, badly)).toBe(true);
			expect(goesIn(shop, badly)).toBe(false);
			const bad = flight(shop, badly);
			expect(bad[bad.size() - 1].Y).toBeLessThan(1);
			expect(canThrow(shop, { x, z: z - out * 5 })).toBe(false);
		}
	});

	it("can always be finished, whichever shutters come down", () => {
		const seen = new Set<string>();
		for (let seed = 1; seed <= 200; seed++) {
			const plan = planExtra(new Rng(seed * SPREAD));
			expect(planExtra(new Rng(seed * SPREAD))).toEqual(plan);
			seen.add(`${plan.orders.west.name} ${plan.orders.east.name} ${plan.first}`);
			for (let shut = 0; shut < 4; shut++) {
				const run = new Edition(plan);
				SIDES.forEach((side, i) => {
					expect(run.handIn(side)).toBe(false);
					if (math.floor(shut / 2 ** i) % 2 === 1) {
						expect(run.shut(side)).toBe(true);
						expect(run.throwIn(side)).toBe(false);
						fits(extraTask(run, true));
						expect(run.handIn(side)).toBe(true);
					} else expect(run.throwIn(side)).toBe(true);
					expect(run.shut(side)).toBe(false);
					fits(extraTask(run, i === 0));
				});
				expect(run.isSoldOut()).toBe(true);
				expect(run.stillOpen().size()).toBe(0);
			}
			expect(new Edition(plan).stillOpen()[0]).toBe(plan.first);
		}
		expect(seen.size()).toBe(8);
		for (const { name } of SHOPS) fits(`Throw a bundle at the ${name.lower()}`);
	});
});

describe("Live correction", () => {
	const STEP = 0.15;
	const plans = new Array<ReturnType<typeof planLive>>();
	for (let seed = 1; seed <= 150; seed++) plans.push(planLive(new Rng(seed * SPREAD)));

	/** Seconds until a half is out, for someone at this box from `from` on who starts when `ready` says so. */
	function talk(live: Broadcast, line: "west" | "east", from: number, ready: (now: number) => boolean): number {
		let since: number | undefined;
		let attempt = -1;
		for (let now = from; now < from + 120; now += STEP) {
			const last = live.lastBurst(line, now);
			if (since !== undefined && last !== attempt) {
				live.talkedOver(line, now);
				since = undefined;
			}
			if (since === undefined && live.isClear(line, now) && ready(now)) {
				since = now;
				attempt = last;
			}
			if (since !== undefined && now - since >= TALK_SECONDS) {
				live.send(line);
				return now - from;
			}
		}
		throw "never got through";
	}
	/** No burst anywhere on the wire. */
	const isEmpty = (live: Broadcast, line: "west" | "east", now: number) => {
		for (let index = 0; index < 60; index++) {
			const { at } = live.burst(line, index);
			if (live.counts(line, index) && at > now && at - TRAVEL_SECONDS * 0.75 < now) return false;
		}
		return true;
	};

	it("plays the same setup the same way, and not every setup alike", () => {
		const seen = new Set<string>();
		plans.forEach((plan, i) => {
			expect(planLive(new Rng((i + 1) * SPREAD))).toEqual(plan);
			seen.add(plan.gaps.west.join(" "));
			for (const line of SIDES) {
				let total = 0;
				for (const gap of plan.gaps[line]) total += gap;
				expect(math.abs(total - CYCLE)).toBeLessThan(0.001);
				// The first burst has the whole wire to come down.
				expect(plan.first[line]).toBeGreaterThan(TRAVEL_SECONDS);
			}
		});
		expect(seen.size()).toBeGreaterThan(6);
	});

	it("counts bursts in order, the same whenever it is asked", () => {
		const live = new Broadcast(plans[0]);
		for (const line of SIDES) {
			expect(live.lastBurst(line, 0)).toBe(-1);
			for (let index = 0; index < 20; index++) {
				const { at } = live.burst(line, index);
				expect(live.burst(line, index + 1).at).toBeGreaterThan(at + 1);
				expect(live.lastBurst(line, at + 0.01)).toBe(index);
				expect(live.isClear(line, at + 0.01)).toBe(false);
				expect(live.isClear(line, at + JAM_SECONDS + 0.01)).toBe(true);
			}
		}
	});

	it("rewards waiting for an empty wire, and gets there in the end by just holding on", () => {
		for (const plan of plans) {
			for (const line of SIDES) {
				const patient = new Broadcast(plan);
				const waited = talk(patient, line, 8, (now) => isEmpty(patient, line, now));
				expect(waited).toBeLessThan(CYCLE + TALK_SECONDS);
				const stubborn = new Broadcast(plan);
				expect(talk(stubborn, line, 8, () => true)).toBeLessThan(CYCLE * 2 + TALK_SECONDS);
			}
		}
		expect(SQUEAL_SECONDS).toBeGreaterThan(JAM_SECONDS);
	});

	it("is quicker on a line that a Fixer has cleaned", () => {
		let [plain, clean] = [0, 0];
		for (const plan of plans) {
			const live = new Broadcast(plan);
			plain += talk(live, "west", 8, (now) => isEmpty(live, "west", now));
			const fixed = new Broadcast(plan);
			fixed.filter("west");
			clean += talk(fixed, "west", 8, (now) => isEmpty(fixed, "west", now));
		}
		expect(clean).toBeLessThan(plain);
	});

	it("never counts backwards on a cleaned line, or somebody talking would have to start over", () => {
		for (const plan of plans) {
			const live = new Broadcast(plan);
			live.filter("east");
			let last = -1;
			for (let now = 0; now < 60; now += STEP) {
				const count = live.lastBurst("east", now);
				expect(count).toBeGreaterThanOrEqual(last);
				last = count;
			}
		}
	});

	it("needs one half on each line, in either order", () => {
		for (const [first, second] of [
			["west", "east"],
			["east", "west"],
		] as const) {
			const live = new Broadcast(plans[1]);
			fits(liveTask(live));
			expect(live.send(first)).toBe("left");
			fits(liveTask(live));
			expect(live.send(first)).toBe(undefined);
			expect(live.canTalk(first)).toBe(false);
			expect(live.isDone()).toBe(false);
			expect(live.send(second)).toBe("right");
			expect(live.isDone()).toBe(true);
			fits(liveTask(live));
		}
		for (const line of SIDES) fits(`Hold to talk on the ${LINE_NAMES[line]} line`);
	});

	it("puts both boxes beside Sal's hatch, with the wires overhead", () => {
		const onFoot = reachable(PAPER_BOUNDS, PAPER_BLOCKS, LIVE_START);
		for (const line of SIDES) {
			expect(onFoot(micSpot(line))).toBe(true);
			expect(distance(micSpot(line), HATCH)).toBeLessThan(20);
			expect(distance(micSpot(line), HATCH)).toBeGreaterThan(MIC_REACH);
			expect(distance(LIVE_START, micSpot(line)) / WALK_SPEED).toBeLessThan(3);
			const [far, corner, foot] = wire(line);
			expect(far.Y).toBeGreaterThan(8);
			expect(corner.X).toBe(boxOf(line).x);
			expect(foot.Y).toBeLessThan(corner.Y);
			expect(math.abs(far.X)).toBeLessThan(STREET.x1);
		}
	});
});
