import { describe, expect, it } from "../framework";
import { CARRIER_RADIUS, contains, findTrap, grow, overlaps, reachable } from "../floorplan";
import { distance } from "shared/carry/carryRules";
import {
	AirCall,
	airTask,
	CALL_IDS,
	cardReader,
	DESTINATIONS,
	FACTS,
	GRACE_SECONDS,
	LIGHT_SECONDS,
	MIC_REACH,
	MIC_SPOTS,
	PATIENCE,
	planAir,
} from "shared/jobs/airRules";
import { JOBS } from "shared/jobs/catalog";
import {
	BENCH,
	BOARD_X,
	DEPOT_BLOCKS,
	DEPOT_BOUNDS,
	DEPOT_GIVE_UP,
	DEPOT_HEIGHT,
	DEPOT_PAINTS,
	DEPOT_START,
	DEPOT_TRIM,
	DEPOT_UNSEEN,
	SIDE_X,
	WALL_Z,
} from "shared/jobs/depotLayout";
import {
	bellClue,
	CALLS,
	CUT_SPOT,
	NOTCHES,
	OTHERS_SAY,
	planTape,
	RHYTHMS,
	sharpEar,
	slideClue,
	STATIONS,
	TAPE_REACH,
	TAPE_START,
	TapeDeck,
	tapeTask,
	VOICE_FROM,
} from "shared/jobs/tapeRules";
import {
	BLOCK_LENGTH,
	CAB_SPEED,
	CATCH_SECONDS,
	CLEAR,
	clearView,
	CORNER_SPOTS,
	cornerAt,
	cornerNear,
	CORNERS,
	DeadChannel,
	deadTask,
	FULL_SIGNAL,
	Mast,
	MASTS,
	middleOf,
	PIECES,
	planDead,
	ROUTE_LENGTH,
	SWITCH_REACH,
	SWITCH_SPOT,
	wayBetween,
} from "shared/jobs/deadRules";
import { Rng } from "shared/rng";
import { MOST_TEXT } from "shared/tags";
import { Rect } from "shared/world/districtLayout";

const SPREAD = 4999;
/** What the bigger board adds: strokes, cassettes, handles, two cabs, a car and signs. */
const BOARD_PARTS = 150;

function fits(text: string): void {
	if (text.size() > MOST_TEXT) throw `"${text}" is ${text.size()} long`;
}

describe("Cab depot", () => {
	const onFoot = reachable(DEPOT_BOUNDS, DEPOT_BLOCKS, DEPOT_START);

	it("fits its bounds, has no way out and no gap people get stuck in", () => {
		for (const block of DEPOT_BLOCKS) if (!contains(DEPOT_BOUNDS, block)) throw `${block.name} sticks out`;
		expect(findTrap(DEPOT_BLOCKS)).toBe(undefined);
		for (let x = DEPOT_BOUNDS.x0; x < DEPOT_BOUNDS.x1; x++) {
			for (const z of [-103, -1]) if (onFoot({ x, z })) throw `out at (${x}, ${z})`;
		}
		for (let z = DEPOT_BOUNDS.z0; z < DEPOT_BOUNDS.z1; z++) {
			for (const x of [-59, 59]) if (onFoot({ x, z })) throw `out at (${x}, ${z})`;
		}
		// Off a cab or a tire rack, nobody gets over the wall of the yard.
		for (const { name, y1 } of DEPOT_BLOCKS) {
			if (name.sub(1, 4) === "Yard" && name !== "YardFloor") expect(y1).toBeGreaterThan(5 + 7.2);
		}
		expect(DEPOT_HEIGHT).toBeGreaterThanOrEqual(14);
	});

	it("can be walked right through, with giving up far from everything else", () => {
		for (const spot of [TAPE_START, DEPOT_GIVE_UP, { x: 0, z: -84 }, { x: -27, z: -60 }, { x: 27, z: -60 }]) {
			if (!onFoot(spot)) throw `(${spot.x}, ${spot.z}) cannot be reached`;
		}
		for (const start of [DEPOT_START, TAPE_START]) expect(distance(start, DEPOT_GIVE_UP)).toBeGreaterThan(20);
	});

	it("stays small enough for phones, with nothing inside out", () => {
		const parts = DEPOT_TRIM.size() + DEPOT_BLOCKS.size() + BOARD_PARTS;
		if (parts > 350) throw `${parts} parts`;
		expect(DEPOT_TRIM.filter((piece) => piece.light !== undefined).size()).toBeLessThanOrEqual(10);
		for (const piece of [...DEPOT_TRIM, ...DEPOT_BLOCKS]) {
			for (const length of [piece.x1 - piece.x0, piece.y1 - piece.y0, piece.z1 - piece.z0]) {
				if (length < 0.049 || length > 2048) throw `${piece.name} is ${length} studs`;
			}
		}
		const names = new Set<string>(DEPOT_BLOCKS.map((block) => block.name));
		for (const name of DEPOT_UNSEEN) expect(names.has(name)).toBe(true);
		for (const [name] of pairs(DEPOT_PAINTS)) expect(names.has(name as string)).toBe(true);
	});

	it("never looks solid where people can walk through it", () => {
		const inside: ReadonlyArray<Rect> = [
			{ x0: -SIDE_X, x1: SIDE_X, z0: WALL_Z, z1: -24 },
			{ x0: -30, x1: 30, z0: -22, z1: -2 },
		];
		for (const piece of DEPOT_TRIM) {
			if (piece.y1 <= 0.6 || piece.y0 >= 8 || !inside.some((room) => overlaps(room, piece))) continue;
			if (!DEPOT_BLOCKS.some((block) => block.y1 > 1 && contains(grow(block, CARRIER_RADIUS / 2), piece))) {
				throw `${piece.name} at (${piece.x0}, ${piece.y0}, ${piece.z0}) stands where people walk`;
			}
		}
	});
});

describe("Cut the tape", () => {
	const decks = new Array<TapeDeck>();
	for (let seed = 1; seed <= 300; seed++) decks.push(new TapeDeck(planTape(new Rng(seed * SPREAD))));

	it("plays the same setup the same way, and uses every call and rhythm", () => {
		const seen = new Set<string>();
		for (let seed = 1; seed <= 300; seed++) {
			const plan = planTape(new Rng(seed * SPREAD));
			expect(planTape(new Rng(seed * SPREAD))).toEqual(plan);
			expect(plan.sal !== plan.bell).toBe(true);
			expect(plan.voices.size()).toBe(CALLS);
			expect(new Set(plan.voices.map((shape) => shape.join(""))).size()).toBe(CALLS);
			expect(new Set(plan.rhythms.map((each) => each.name)).size()).toBe(RHYTHMS.size());
			expect(math.abs(plan.offset)).toBeGreaterThan(1);
			seen.add(`${plan.sal} ${plan.bell}`);
			seen.add(plan.rhythms[plan.bell].name);
		}
		expect(seen.size()).toBe(6 + 3);
	});

	it("is solved by reading the shapes, in a handful of presses", () => {
		for (const deck of decks) {
			expect(deck.play(deck.plan.sal)).toBe("sal");
			expect(deck.play(deck.plan.bell)).toBe("right bell");
			expect(deck.matches().size()).toBeLessThan(3);
			let presses = 0;
			while (deck.offset !== 0 && presses < 10) {
				expect(deck.slide(deck.offset > 0 ? -1 : 1)).toBe(true);
				presses += 1;
			}
			expect(presses).toBeLessThanOrEqual(4);
			expect(deck.matches()).toEqual(deck.strokes());
			expect(deck.cut()).toBe("reply");
			expect(deck.done).toBe(true);
			expect(deck.canSlide(1) || deck.canPlay(0)).toBe(false);
		}
	});

	it("always lets a wrong voice, bell or cut be put right, and keeps what was found", () => {
		for (let seed = 1; seed <= 100; seed++) {
			const deck = new TapeDeck(planTape(new Rng(seed * SPREAD)));
			const { sal, bell } = deck.plan;
			const other = 3 - sal - bell;
			expect(deck.play(other)).toBe("other voice");
			expect(deck.canPlay(sal)).toBe(true);
			deck.play(sal);
			expect(deck.canPlay(sal)).toBe(false);
			expect(deck.play(other)).toBe("other bell");
			expect(deck.hasSal()).toBe(true);
			// However it is slid, the wrong bell never looks like the right one.
			for (const by of [-1, 1] as const) {
				while (deck.canSlide(by)) {
					deck.slide(by);
					expect(deck.matches().size()).toBeLessThan(3);
					expect(deck.isAligned()).toBe(false);
				}
			}
			expect(deck.cut()).toBe("other bell");
			expect(deck.play(bell)).toBe("right bell");
			expect(deck.cut()).toBe("covered");
			while (deck.offset !== 0) deck.slide(deck.offset > 0 ? -1 : 1);
			expect(deck.cut()).toBe("reply");
		}
	});

	it("lines up all three bells in one place only, clear of the reply", () => {
		for (let seed = 1; seed <= 60; seed++) {
			const deck = new TapeDeck(planTape(new Rng(seed * SPREAD)));
			deck.play(deck.plan.sal);
			deck.play(deck.plan.bell);
			while (deck.canSlide(-1)) deck.slide(-1);
			let lined = 0;
			while (deck.canSlide(1)) {
				if (deck.matches().size() === 3) lined += 1;
				expect(deck.matches().size() === 3).toBe(deck.isAligned());
				for (const at of [...deck.echoes(), ...deck.murmur(), deck.startsAt() + VOICE_FROM + 4]) {
					if (at < 0 || at >= NOTCHES) throw `notch ${at} is off the board`;
				}
				for (const at of deck.murmur()) expect(deck.echoes().includes(at)).toBe(false);
				deck.slide(1);
			}
			expect(lined).toBe(1);
		}
		expect(((NOTCHES - 1) * 2) / 2).toBeLessThan(BOARD_X[1]);
	});

	it("has every station in reach along the bench, and one for each step in sight of the start", () => {
		const onFoot = reachable(DEPOT_BOUNDS, DEPOT_BLOCKS, TAPE_START);
		for (const { at, id } of STATIONS) {
			if (!onFoot(at)) throw `${id} cannot be reached`;
			expect(at.z - BENCH.z1).toBeLessThan(TAPE_REACH);
			for (const other of STATIONS) {
				if (other.id !== id) expect(distance(at, other.at)).toBeGreaterThan(TAPE_REACH);
			}
		}
		expect(distance(TAPE_START, STATIONS[2].at)).toBeLessThan(TAPE_REACH);
		expect(onFoot(CUT_SPOT)).toBe(true);
	});

	it("says everything in lines that fit", () => {
		for (const deck of decks) {
			const fresh = new TapeDeck(deck.plan);
			const check = () => {
				fits(tapeTask(fresh));
				fits(sharpEar(fresh));
				expect(bellClue(fresh).size()).toBeLessThan(130);
				expect(slideClue(fresh).size()).toBeLessThan(100);
			};
			check();
			fresh.play(fresh.plan.sal);
			check();
			fresh.play(fresh.plan.bell);
			check();
			while (fresh.offset !== 0) fresh.slide(fresh.offset > 0 ? -1 : 1);
			check();
			fresh.cut();
			check();
		}
		expect(OTHERS_SAY.size()).toBe(CALLS);
		expect(JOBS["familiar voice"].versions[0].released).toBe(true);
	});
});

describe("On the air", () => {
	const plans = new Array<ReturnType<typeof planAir>>();
	for (let seed = 1; seed <= 200; seed++) plans.push(planAir(new Rng(seed * SPREAD)));

	it("plays the same setup the same way, with one slip in every round that is on no card", () => {
		plans.forEach((plan, i) => {
			expect(planAir(new Rng((i + 1) * SPREAD))).toEqual(plan);
			for (const id of CALL_IDS) {
				let last = "";
				for (const round of plan.talk[id]) {
					expect(round.size()).toBe(FACTS.size() + 1);
					expect(round[0].fact !== undefined).toBe(true);
					const slips = round.filter((remark) => remark.fact === undefined);
					expect(slips.size()).toBe(1);
					expect(slips[0].says !== last).toBe(true);
					last = slips[0].says;
					for (const { says, fact } of round) {
						expect(says.size()).toBeLessThan(80);
						// What is on the card is said word for word. What isn't has no word of it.
						for (const each of FACTS) {
							const [found] = says.lower().find(plan.card[each].lower(), 1, true);
							expect(found !== undefined).toBe(each === fact);
						}
					}
				}
			}
		});
	});

	it("is won by cutting in on the slip, from either cab, while he says it or just after", () => {
		for (const plan of plans) {
			for (const id of CALL_IDS) {
				for (const late of [false, true]) {
					const call = new AirCall(plan);
					expect(call.call(id, 100)).toBe(true);
					expect(call.interrupt(99)).toBe(undefined);
					const { pace } = DESTINATIONS[id];
					let now = 100;
					while (call.remark()!.fact !== undefined) {
						now += pace;
						expect(call.tick(now)).toBe(true);
					}
					// Three things on a card and a slip: nobody waits longer than that.
					expect(now - 100).toBeLessThanOrEqual(pace * 3);
					if (late) {
						now += pace;
						call.tick(now);
						now += GRACE_SECONDS - 0.1;
					}
					expect(call.interrupt(now)).toBe("caught");
					expect(call.canCall("west") || call.canCall("east")).toBe(false);
				}
			}
		}
	});

	it("turns wrong guesses into a call from the other cab, for as long as it takes", () => {
		for (const plan of plans) {
			const call = new AirCall(plan);
			let now = 0;
			for (const id of ["west", "east", "west"] as const) {
				expect(call.call(id, now)).toBe(true);
				expect(call.patience).toBe(PATIENCE);
				let guesses = 0;
				while (call.on !== undefined && guesses < 20) {
					now += DESTINATIONS[id].pace;
					call.tick(now);
					now += GRACE_SECONDS + 0.1;
					if (call.remark()!.fact === undefined) continue;
					guesses += 1;
					expect(call.interrupt(now)).toBe(guesses < PATIENCE ? "wrong" : "hung up");
				}
				expect(call.canCall(id)).toBe(false);
				expect(call.canCall(id === "west" ? "east" : "west")).toBe(true);
			}
		}
	});

	it("lights the card for anyone who doesn't read along, with time left to act", () => {
		for (const id of CALL_IDS) expect(DESTINATIONS[id].pace - LIGHT_SECONDS).toBeGreaterThan(2);
		const call = new AirCall(plans[0]);
		call.call("east", 0);
		expect(call.litFact(LIGHT_SECONDS - 0.1)).toBe(undefined);
		expect(call.litFact(LIGHT_SECONDS)).toBe(call.remark()!.fact);
	});

	it("has both cabs in reach, one as near as the other", () => {
		const onFoot = reachable(DEPOT_BOUNDS, DEPOT_BLOCKS, DEPOT_START);
		for (const id of CALL_IDS) expect(onFoot(MIC_SPOTS[id])).toBe(true);
		expect(distance(DEPOT_START, MIC_SPOTS.west)).toBe(distance(DEPOT_START, MIC_SPOTS.east));
		expect(distance(DEPOT_START, MIC_SPOTS.west)).toBeGreaterThan(MIC_REACH);
		// Mrs. Vega brings the tape round the houses of the town.
		for (const side of [-1, 1]) {
			for (const spot of [
				{ x: side * 21, z: -41 },
				{ x: side * 22, z: -53 },
			]) {
				expect(onFoot(spot)).toBe(true);
			}
		}
	});

	it("says everything in lines that fit", () => {
		const call = new AirCall(plans[0]);
		const check = () => {
			fits(airTask(call));
			fits(cardReader(call));
		};
		check();
		call.call("west", 0);
		for (let now = 1; now < 30; now++) {
			call.tick(now);
			check();
		}
	});
});

describe("Dead channel", () => {
	const STEP = 0.15;
	const plans = new Array<ReturnType<typeof planDead>>();
	for (let seed = 1; seed <= 200; seed++) plans.push(planDead(new Rng(seed * SPREAD)));

	/** Drive through town once. `pick` says which mast to have on, and `reacts` how long that takes at each corner. */
	function cross(channel: DeadChannel, pick: (corner: number) => Mast, reacts: number, back = false): void {
		let at = 0;
		let entered = 0;
		let last: number | undefined;
		while (at < ROUTE_LENGTH) {
			const corner = cornerAt(back ? ROUTE_LENGTH - at : at);
			if (corner !== last) {
				last = corner;
				entered = at;
			}
			if ((at - entered) / CAB_SPEED >= reacts && channel.active !== pick(corner)) channel.flip();
			channel.listen(corner, STEP);
			at += STEP * CAB_SPEED;
		}
	}

	it("plays the same setup the same way, with one corner that both masts reach", () => {
		const seen = new Set<string>();
		plans.forEach((plan, i) => {
			expect(planDead(new Rng((i + 1) * SPREAD))).toEqual(plan);
			expect(plan.message.size()).toBe(PIECES);
			const strong = new Set<Mast>();
			plan.signals.forEach((signal, corner) => {
				const clear = MASTS.filter((mast) => signal[mast] >= CLEAR);
				expect(clear.size()).toBe(corner === plan.best ? 2 : 1);
				expect(math.max(signal.west, signal.east)).toBe(corner === plan.best ? FULL_SIGNAL : CLEAR);
				if (corner !== plan.best) strong.add(clear[0]);
			});
			// Nobody gets it all without ever switching.
			expect(strong.size()).toBe(2);
			seen.add(`best ${plan.best}`);
		});
		expect(seen.size()).toBe(3);
	});

	it("comes through whole in one crossing for someone who switches in time", () => {
		for (const plan of plans) {
			const channel = new DeadChannel(plan);
			cross(channel, (corner) => (plan.signals[corner].west >= CLEAR ? "west" : "east"), 2.5);
			expect(channel.isDone()).toBe(true);
			expect(channel.transcript()).toBe(plan.message.join(" "));
		}
		expect(BLOCK_LENGTH / CAB_SPEED - CATCH_SECONDS).toBeGreaterThan(3);
	});

	it("keeps what was heard, and brings the rest on the way back", () => {
		for (const plan of plans) {
			const channel = new DeadChannel(plan);
			cross(channel, () => "west", 0);
			const heard = channel.heard.size();
			expect(heard).toBeGreaterThan(0);
			expect(heard).toBeLessThan(PIECES);
			expect(channel.transcript().find("...", 1, true)[0] !== undefined).toBe(true);
			cross(channel, () => "east", 0, true);
			expect(channel.isDone()).toBe(true);
		}
	});

	it("gives everything at the right marker and one more piece at a wrong one", () => {
		for (const plan of plans) {
			for (let corner = 0; corner < PIECES; corner++) {
				const channel = new DeadChannel(plan);
				expect(channel.mark(corner)).toBe(true);
				expect(channel.mark(corner)).toBe(false);
				expect(channel.stopAtMarker()).toBe(corner === plan.best ? "whole" : "piece");
				expect(channel.heard.size()).toBe(corner === plan.best ? PIECES : 1);
				expect(channel.marker).toBe(undefined);
			}
		}
	});

	it("takes the cab down the streets, never through a house", () => {
		const onFoot = reachable(DEPOT_BOUNDS, DEPOT_BLOCKS, DEPOT_START);
		for (let at = 0; at <= ROUTE_LENGTH; at++) {
			const [spot] = wayBetween(at, at);
			if (!onFoot(spot)) throw `(${spot.x}, ${spot.z}) is inside a house`;
		}
		// However it is cut up, a way is as long as the studs between its ends.
		for (const [a, b] of [
			[0, ROUTE_LENGTH],
			[ROUTE_LENGTH, 0],
			[middleOf(3), middleOf(1)],
			[5, 11],
		] as ReadonlyArray<readonly [number, number]>) {
			let total = 0;
			const way = wayBetween(a, b);
			for (let i = 1; i < way.size(); i++) total += distance(way[i - 1], way[i]);
			expect(math.abs(total - math.abs(a - b))).toBeLessThan(0.01);
		}
	});

	it("puts the switch at the edge of town and every corner in reach on foot", () => {
		const onFoot = reachable(DEPOT_BOUNDS, DEPOT_BLOCKS, DEPOT_START);
		expect(onFoot(SWITCH_SPOT)).toBe(true);
		expect(distance(DEPOT_START, SWITCH_SPOT)).toBeLessThan(SWITCH_REACH);
		CORNER_SPOTS.forEach((spot, corner) => {
			if (!onFoot(spot)) throw `corner ${corner} cannot be reached`;
			expect(cornerNear(spot)).toBe(corner);
			// One button never means two things.
			expect(distance(spot, SWITCH_SPOT)).toBeGreaterThan(SWITCH_REACH + 3);
			// She has not gone by before anyone could walk there from the switch and back.
			expect(distance(spot, SWITCH_SPOT) / 12).toBeLessThan(4);
		});
		expect(new Set(CORNERS.map((corner) => corner.name)).size()).toBe(PIECES);
	});

	it("says everything in lines that fit", () => {
		for (const plan of plans) {
			const channel = new DeadChannel(plan);
			fits(clearView(channel));
			fits(deadTask(channel));
			for (let corner = 0; corner < PIECES; corner++) {
				channel.mark(corner);
				fits(deadTask(channel));
			}
			channel.mark(plan.best);
			channel.stopAtMarker();
			fits(deadTask(channel));
		}
	});
});
