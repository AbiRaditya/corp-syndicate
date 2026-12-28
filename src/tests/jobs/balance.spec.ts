import { describe, expect, it } from "../framework";
import { checkGround, checkScenery } from "../placeChecks";
import { distance } from "shared/carry/carryRules";
import {
	Balance,
	BALANCE_BLOCKS,
	BOOK_EXIT,
	BookMove,
	LATCH,
	LATCH_REACH,
	NAMES,
	NOTCH_GAP,
	NOTCHES,
	onBeam,
	PAN_ARM,
	PAN_DROP,
	planBalance,
	RACK_REACH,
	RACKS,
	tiltOf,
	WEIGHT_DROP,
	weightSpot,
} from "shared/jobs/balanceRules";
import { FREIGHT_BOUNDS, FREIGHT_GIVE_UP, FREIGHT_START, YARD } from "shared/jobs/freightLayout";
import {
	BALANCE_BOARDS,
	BALANCE_SCENERY,
	beamPieces,
	palletPieces,
	panPieces,
	weightPieces,
	YARD_BOARDS,
	YARD_SCENERY,
} from "shared/jobs/freightScenery";
import { Rng } from "shared/rng";
import { MOST_TEXT } from "shared/tags";
import { Spot } from "shared/world/districtLayout";

const NOTCH_LIST = [1, 2, 3, 4, 5, 6];
/** In front of each rack, and in the aisle behind it. */
const FRONTS = RACKS.map(({ x, z }) => ({ x, z: z + 7.5 }));
const BACKS = RACKS.map(({ x, z }) => ({ x, z: z - 7.5 }));
const pushOut = (notch: number): Spot => ({ x: weightSpot(notch).x + 3, z: weightSpot(notch).z + 4 });
const pushIn = (notch: number): Spot => ({ x: weightSpot(notch).x - 3, z: weightSpot(notch).z + 4 });

function make(book: Balance, move: BookMove): void {
	if (move.kind === "slide") book.slide(move.to);
	else if (move.kind === "tip") book.tip();
	else {
		book.rollBack();
		if (move.kind === "roll on") book.rollOn(move.pallet);
	}
}

/** Weigh every pallet against its own tag, the way a careful Boss would. */
function solve(book: Balance): number {
	let moves = 0;
	const step = (at: Spot) => {
		const move = book.offer(at);
		if (move === undefined) throw `nothing to do at (${at.x}, ${at.z})`;
		make(book, move);
		moves += 1;
		return move;
	};
	if (book.onPan !== undefined) {
		book.rollBack();
		moves += 1;
	}
	for (let i = 0; i < 3 && !book.isDone(); i++) {
		if (book.places[i] !== "rack") continue;
		step(FRONTS[i]);
		const { tag } = book.plan.pallets[i];
		while (book.notch !== tag) step(book.notch < tag ? pushOut(book.notch) : pushIn(book.notch));
		if (book.tilt() > 0) {
			const { kind } = step(LATCH);
			expect(kind).toBe("tip");
		}
	}
	return moves;
}

describe("Short Weight beam scale yard", () => {
	it("can be walked all round, and not left", () => {
		const weights = NOTCH_LIST.map((notch) => pushOut(notch));
		const others = NOTCH_LIST.map((notch) => pushIn(notch));
		const spots = [...FRONTS, ...BACKS, ...weights, ...others, LATCH, BOOK_EXIT, FREIGHT_GIVE_UP];
		checkGround(FREIGHT_BOUNDS, BALANCE_BLOCKS, FREIGHT_START, spots);
	});

	it("puts the first pallet close by and the slip beside the last lever", () => {
		expect(distance(FREIGHT_START, FRONTS[0])).toBeLessThanOrEqual(20);
		expect(distance(LATCH, BOOK_EXIT)).toBeLessThanOrEqual(6);
		expect(distance(FREIGHT_GIVE_UP, FREIGHT_START)).toBeGreaterThan(30);
	});

	it("stays small enough for a phone and honest about what is solid", () => {
		const machine = beamPieces().size() + NOTCHES + panPieces().size() + weightPieces().size();
		const pallets = palletPieces(0, false).size() * 3 + 1 + 12;
		checkScenery(
			{ ...YARD, z0: -85 },
			BALANCE_BLOCKS,
			[...YARD_SCENERY, ...BALANCE_SCENERY],
			[...YARD_BOARDS, ...BALANCE_BOARDS],
			30 + machine + pallets + 5,
		);
	});
});

describe("Short Weight beam scale", () => {
	it("has one pallet lighter than its tag, always one the scale can weigh", () => {
		const seen = new Set<string>();
		for (let seed = 1; seed <= 300; seed++) {
			const plan = planBalance(new Rng(seed * 7919));
			expect(planBalance(new Rng(seed * 7919))).toEqual(plan);
			expect(plan.pallets.size()).toBe(3);
			expect(new Set<number>(plan.pallets.map((pallet) => pallet.tag)).size()).toBe(3);
			plan.pallets.forEach(({ tag, real }, i) => {
				expect(real >= 1 && tag <= NOTCHES).toBe(true);
				expect(real < tag).toBe(i === plan.hollow);
			});
			seen.add(`${plan.hollow}`);
			seen.add(`missing ${plan.pallets[plan.hollow].tag - plan.pallets[plan.hollow].real}`);
		}
		expect(seen.size()).toBe(5);
	});

	it("can be worked out by weighing each pallet against its own tag", () => {
		for (let seed = 1; seed <= 200; seed++) {
			const book = new Balance(planBalance(new Rng(seed * 104729)));
			const moves = solve(book);
			expect(book.isDone()).toBe(true);
			expect(moves).toBeLessThanOrEqual(16);
		}
	});

	it("never comes to a dead end, whatever is slid, rolled or tipped", () => {
		const places = [...FRONTS, ...BACKS, LATCH];
		for (let seed = 1; seed <= 200; seed++) {
			const rng = new Rng(seed * 15485863);
			const book = new Balance(planBalance(rng));
			for (let i = 0; i < 40 && !book.isDone(); i++) {
				const pick = rng.nextInteger(0, places.size() + 1);
				const at = places[pick] ?? (pick === places.size() ? pushOut(book.notch) : pushIn(book.notch));
				const move = book.offer(at);
				if (move !== undefined) {
					expect(move.label.size()).toBeLessThanOrEqual(MOST_TEXT);
					make(book, move);
				}
				expect(book.task().size()).toBeLessThanOrEqual(MOST_TEXT);
			}
			solve(book);
			expect(book.isDone()).toBe(true);
			// Every honest pallet that was tipped is out of the way, and the false one never is.
			expect(book.places[book.plan.hollow]).toBe("pad");
		}
	});

	it("pushes the weight away from whoever pushes, one notch at a time", () => {
		const book = new Balance(planBalance(new Rng(5)));
		expect(book.offer(pushOut(4))).toEqual({ kind: "slide", to: 5, label: "Slide it out to 500 lb" });
		expect(book.offer(pushIn(4))).toEqual({ kind: "slide", to: 3, label: "Slide it in to 300 lb" });
		book.slide(6);
		expect(book.offer(pushOut(6))?.label).toBe("Slide it in to 500 lb");
		book.slide(1);
		expect(book.offer(pushIn(1))?.label).toBe("Slide it out to 200 lb");
	});

	it("keeps the weight, the racks and the latch out of each other's way", () => {
		for (const notch of NOTCH_LIST) {
			const { x, z } = weightSpot(notch);
			for (const rack of RACKS) expect(distance({ x, z }, rack)).toBeGreaterThan(RACK_REACH + 10);
			expect(distance({ x, z }, LATCH)).toBeGreaterThan(LATCH_REACH + 10);
		}
		for (const rack of RACKS) expect(distance(rack, LATCH)).toBeGreaterThan(RACK_REACH);
		for (const name of NAMES) expect(name.size()).toBe(1);
	});

	it("tips far enough to see, and never through the ground", () => {
		for (const notch of NOTCH_LIST) {
			for (let load = 0; load <= 6; load++) {
				const tilt = tiltOf(notch, load);
				expect(tilt === 0).toBe(notch === load);
				const rise = onBeam(tilt, PAN_ARM).Y - onBeam(0, PAN_ARM).Y;
				if (notch !== load) expect(math.abs(rise)).toBeGreaterThan(1.4);
				expect(onBeam(tilt, PAN_ARM).Y - PAN_DROP - 0.6).toBeGreaterThan(0);
				expect(onBeam(tilt, -notch * NOTCH_GAP).Y - WEIGHT_DROP - 2).toBeGreaterThan(0);
			}
		}
	});
});
