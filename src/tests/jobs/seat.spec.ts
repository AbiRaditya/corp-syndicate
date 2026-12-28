import { describe, expect, it } from "../framework";
import { contains, findTrap, grow, overlaps, reachable } from "../floorplan";
import { distance } from "shared/carry/carryRules";
import { WALK_SPEED } from "shared/config/balance";
import { JOBS } from "shared/jobs/catalog";
import {
	BOARD_AT,
	CARD_REACH,
	CHOICE_BLOCKS,
	CHOICE_TRIM,
	GLASS,
	GLASS_REACH,
	GUEST_PLACES,
	GUESTS,
	HATCH_REACH,
	HATCH_SLOTS,
	hatchSpot,
	inEarshot,
	leaveTable,
	NAME_REACH,
	OPEN_REACH,
	OPEN_UP,
	PAPER_REACH,
	PAPER_SPOTS,
	PAPERS,
	PARTY_BLOCKS,
	PARTY_TRIM,
	ROOM_BLOCKS,
	ROOM_BOUNDS,
	ROOM_DOOR,
	ROOM_START,
	ROOM_TRIM,
	SEAT_REACH,
	SEAT_SPOTS,
	SEATS,
	SMALL_BLOCKS,
	SMALL_TRIM,
	TABLE_IDS,
	TABLE_SPOTS,
	tablePlace,
	TWO_START,
	walkIn,
	walkOff,
} from "shared/jobs/seatLayout";
import {
	cardLabel,
	COATS,
	Hatch,
	HATCH_LABELS,
	HOURS,
	KITCHEN_WORDS,
	lineOf,
	nameLabel,
	orderSlip,
	PAPER_LABELS,
	paperText,
	PARTIES,
	passLabel,
	planHatch,
	planTable,
	planToast,
	planTwo,
	RAMBLE_SECONDS,
	remark,
	SEAT_LABELS,
	seatClue,
	signallers,
	stopLabel,
	SUSPECTS,
	TableForTwo,
	TableTalk,
	tableTask,
	tattle,
	Toast,
	toastTask,
	twoTask,
	wordOf,
} from "shared/jobs/seatRules";
import { Rng } from "shared/rng";
import { MOST_TEXT } from "shared/tags";
import { Block, Rect, Spot } from "shared/world/districtLayout";
import { Piece } from "shared/world/dressingLayout";

const MAX_LIGHTS = 10;
const FLAT = 0.4;
const HEAD = 7;
const GIVE_UP_REACH = 8;
const seeds = new Array<number>();
for (let i = 1; i <= 200; i++) seeds.push(i * 4999);

interface Evening {
	readonly blocks: ReadonlyArray<Block>;
	readonly pieces: ReadonlyArray<Piece>;
	readonly start: Spot;
}
const EVENINGS: Record<"table" | "toast" | "two", Evening> = {
	table: {
		blocks: [...ROOM_BLOCKS, ...PARTY_BLOCKS, ...CHOICE_BLOCKS],
		pieces: [...ROOM_TRIM, ...PARTY_TRIM, ...CHOICE_TRIM],
		start: ROOM_START,
	},
	toast: {
		blocks: [...ROOM_BLOCKS, ...PARTY_BLOCKS],
		pieces: [...ROOM_TRIM, ...PARTY_TRIM],
		start: ROOM_START,
	},
	two: { blocks: [...ROOM_BLOCKS, ...SMALL_BLOCKS], pieces: [...ROOM_TRIM, ...SMALL_TRIM], start: TWO_START },
};
const walkable = ({ blocks, start }: Evening) => reachable(ROOM_BOUNDS, blocks, start);

function standingNear(spot: Spot, reach: number, canReach: (spot: Spot) => boolean): boolean {
	for (let x = -reach; x <= reach; x++) {
		for (let z = -reach; z <= reach; z++) {
			const at = { x: spot.x + x, z: spot.z + z };
			if (distance(at, spot) <= reach - 0.5 && canReach(at)) return true;
		}
	}
	return false;
}

/** A walk that goes through furniture, apart from getting up from or sitting down on a chair. */
function bumps(route: ReadonlyArray<Spot>, blocks: ReadonlyArray<Block>, free: "first" | "last"): string | undefined {
	for (let i = 1; i < route.size(); i++) {
		if (free === "first" ? i === 1 : i === route.size() - 1) continue;
		const steps = math.ceil(distance(route[i - 1], route[i])) + 1;
		for (let step = 0; step <= steps; step++) {
			const x = route[i - 1].x + ((route[i].x - route[i - 1].x) * step) / steps;
			const z = route[i - 1].z + ((route[i].z - route[i - 1].z) * step) / steps;
			const body: Rect = { x0: x - 0.8, x1: x + 0.8, z0: z - 0.8, z1: z + 0.8 };
			const hit = blocks.find((block) => block.y1 > 0.2 && block.y0 < 5 && overlaps(body, block));
			if (hit !== undefined) return `${hit.name} at (${math.floor(x)}, ${math.floor(z)})`;
		}
	}
	return undefined;
}

describe("Sal's dining room", () => {
	it("reaches the hatch and the way out on every evening, with no gap and no other way out", () => {
		for (const [name, evening] of pairs(EVENINGS)) {
			const canReach = walkable(evening);
			for (const spot of [ROOM_DOOR, hatchSpot(0), hatchSpot(1), hatchSpot(2)]) {
				if (!canReach(spot) && !standingNear(spot, HATCH_REACH, canReach))
					throw `${name}: (${spot.x}, ${spot.z})`;
			}
			expect(canReach(ROOM_DOOR)).toBe(true);
			const trap = findTrap(evening.blocks);
			if (trap !== undefined) throw `${name}: ${trap}`;
			for (let x = -90; x < 90; x++) {
				for (const z of [-129, -97, -85, -15, -1]) if (canReach({ x, z })) throw `${name}: out at (${x}, ${z})`;
			}
			for (let z = -130; z < 0; z++) {
				for (const x of [-89, -37, 37, 89]) if (canReach({ x, z })) throw `${name}: out at (${x}, ${z})`;
			}
		}
	});

	it("ends a few steps from the last thing to do", () => {
		for (const slot of [0, 1, 2]) expect(distance(hatchSpot(slot), ROOM_DOOR) / WALK_SPEED).toBeLessThan(2.1);
		for (const guest of GUESTS) expect(distance(GUEST_PLACES[guest].at, ROOM_DOOR) / WALK_SPEED).toBeLessThan(3.5);
		expect(distance(ROOM_START, ROOM_DOOR)).toBeGreaterThan(GIVE_UP_REACH);
		expect(distance(TWO_START, ROOM_DOOR)).toBeGreaterThan(GIVE_UP_REACH);
	});

	it("is small enough for phones, with nothing inside out", () => {
		for (const [name, { blocks, pieces }] of pairs(EVENINGS)) {
			// Seven people with hats, and the boards and papers.
			const parts = blocks.size() + pieces.size() + 7 * 19 + 30;
			if (parts > 370) throw `${name}: ${parts} parts`;
			expect(pieces.filter((piece) => piece.light !== undefined).size()).toBeLessThanOrEqual(MAX_LIGHTS);
			for (const piece of [...pieces, ...blocks]) {
				for (const length of [piece.x1 - piece.x0, piece.y1 - piece.y0, piece.z1 - piece.z0]) {
					if (length < 0.049 || length > 2048) throw `${piece.name} is ${length} studs`;
				}
			}
		}
	});

	it("never looks solid where people can walk through it", () => {
		const room: Rect = { x0: -34, x1: 34, z0: -76, z1: -20 };
		for (const [name, { blocks, pieces }] of pairs(EVENINGS)) {
			for (const piece of pieces) {
				if (piece.y1 <= FLAT || piece.y0 >= HEAD || !overlaps(room, piece)) continue;
				if (!blocks.some((block) => block.y1 > 1 && contains(grow(block, 1), piece))) {
					throw `${name}: ${piece.name} at (${piece.x0}, ${piece.y0}, ${piece.z0}) stands where people walk`;
				}
			}
		}
	});

	it("keeps the boards apart, so each can be read", () => {
		const boards = GUESTS.map((guest) => BOARD_AT[guest]);
		for (let i = 0; i < boards.size(); i++) {
			for (let j = i + 1; j < boards.size(); j++) {
				const apart = math.abs(boards[i].X - boards[j].X) > 10.5 || math.abs(boards[i].Y - boards[j].Y) > 3.4;
				if (!apart) throw `${GUESTS[i]} and ${GUESTS[j]} overlap`;
			}
		}
	});
});

describe("The kitchen hatch", () => {
	it("always has one voice that gives itself away, and always ends", () => {
		for (const seed of seeds) {
			for (let misses = 0; misses < 5; misses++) {
				const hatch = new Hatch(planHatch(new Rng(seed)));
				for (let i = 0; i < misses; i++) {
					const before = hatch.slot();
					expect(hatch.point((before + 1 + (i % 2)) % 3)).toBe(false);
					// They really do change places.
					expect(hatch.slot() !== before).toBe(true);
				}
				const replies = HATCH_SLOTS.map((_, slot) => hatch.reply(slot, "NO, FRIDAY!"));
				expect(replies.filter((each) => each === "NO, FRIDAY!").size()).toBe(1);
				for (const word of KITCHEN_WORDS) expect(replies.includes(word)).toBe(true);
				expect(hatch.point(replies.indexOf("NO, FRIDAY!"))).toBe(true);
				expect(hatch.caught).toBe(true);
			}
		}
		for (const label of HATCH_LABELS) expect(label.size()).toBeLessThanOrEqual(MOST_TEXT);
	});
});

describe("A seat at the table", () => {
	const plans = seeds.map((seed) => planTable(new Rng(seed)));

	it("leaves exactly one name for any chair and any paper", () => {
		for (const plan of plans) {
			for (const seat of SEATS) {
				for (const papers of [["receipt"], ["address"], ["receipt", "address"]] as const) {
					const talk = new TableTalk(plan);
					expect(talk.sit(seat)).toBe(true);
					for (const paper of papers) {
						expect(talk.play(paper)).toBe(true);
						talk.listening = false;
					}
					expect(talk.suspects()).toEqual([plan.guilty]);
					expect(talk.name(plan.guilty)).toBe(true);
					expect(talk.phase).toBe("done");
				}
			}
		}
	});

	it("needs both the chair and the paper: neither alone is enough", () => {
		for (const plan of plans) {
			for (const paper of PAPERS) {
				const wrong = GUESTS.filter((guest) => wordOf(plan, paper, guest) !== plan.papers[paper].truth);
				expect(wrong.size()).toBe(2);
				expect(wrong.includes(plan.guilty)).toBe(true);
				// Everyone says something, and the two mistakes can be told apart.
				expect(new Set(GUESTS.map((guest) => wordOf(plan, paper, guest))).size()).toBe(3);
			}
			expect(signallers(plan).size()).toBe(2);
			expect(signallers(plan).includes(plan.guilty)).toBe(true);
		}
	});

	it("whispers the very words the guilty one says later", () => {
		for (const plan of plans) {
			const clue = seatClue(plan, "partition");
			for (const paper of PAPERS) expect(clue).toContain(wordOf(plan, paper, plan.guilty).lower());
			for (const guest of signallers(plan))
				expect(seatClue(plan, "mirror").lower()).toContain(COATS[guest].lower());
		}
	});

	it("goes one step at a time, and a wrong name opens the hatch", () => {
		const plan = plans[0];
		const talk = new TableTalk(plan);
		expect(talk.play("receipt")).toBe(false);
		expect(talk.name(plan.guilty)).toBe(false);
		expect(talk.sit("mirror")).toBe(true);
		expect(talk.sit("partition")).toBe(false);
		expect(talk.play("receipt")).toBe(true);
		expect(talk.canPlay("address")).toBe(false);
		expect(talk.name(plan.guilty)).toBe(false);
		talk.listening = false;
		expect(talk.play("receipt")).toBe(false);
		expect(talk.name(GUESTS.find((guest) => guest !== plan.guilty)!)).toBe(true);
		expect(talk.phase).toBe("hatch");
	});

	it("puts everything within reach, a few steps from the start", () => {
		const canReach = walkable(EVENINGS.table);
		for (const seat of SEATS) {
			expect(canReach(SEAT_SPOTS[seat])).toBe(true);
			expect((distance(ROOM_START, SEAT_SPOTS[seat]) - SEAT_REACH) / WALK_SPEED).toBeLessThan(2);
		}
		expect(distance(SEAT_SPOTS.mirror, SEAT_SPOTS.partition)).toBeGreaterThan(SEAT_REACH * 2);
		for (const paper of PAPERS) {
			expect(canReach(PAPER_SPOTS[paper])).toBe(true);
			// Standing at the papers never names anybody.
			for (const guest of GUESTS) {
				expect(distance(PAPER_SPOTS[paper], GUEST_PLACES[guest].at)).toBeGreaterThan(NAME_REACH);
			}
		}
		for (const guest of GUESTS) {
			expect(standingNear(GUEST_PLACES[guest].at, NAME_REACH, canReach)).toBe(true);
			expect(bumps(leaveTable(guest), EVENINGS.table.blocks, "first")).toBe(undefined);
		}
		expect(PAPER_REACH).toBeGreaterThan(5);
	});

	it("differs from run to run, repeats itself on a retry, and fits on the screen", () => {
		const kinds = new Set<string>();
		for (const seed of seeds) {
			const plan = planTable(new Rng(seed));
			kinds.add(`${plan.guilty} ${plan.hungry}`);
			expect(plan).toEqual(planTable(new Rng(seed)));
			for (const paper of PAPERS) {
				expect(paperText(plan, paper).size()).toBeLessThanOrEqual(MOST_TEXT);
				for (const guest of GUESTS) {
					const text = remark(paper, guest, wordOf(plan, paper, guest));
					expect(text.find("{", 1, true)[0]).toBe(undefined);
					expect(text.lower()).toContain(wordOf(plan, paper, guest).lower());
				}
			}
		}
		expect(kinds.size()).toBe(6);
		for (const seat of SEATS) expect(SEAT_LABELS[seat].size()).toBeLessThanOrEqual(MOST_TEXT);
		for (const paper of PAPERS) expect(PAPER_LABELS[paper].size()).toBeLessThanOrEqual(MOST_TEXT);
		for (const guest of GUESTS) expect(nameLabel(guest).size()).toBeLessThanOrEqual(MOST_TEXT);
		for (const phase of ["seat", "paper", "name", "hatch", "done"] as const) {
			for (const seat of SEATS) {
				for (const listening of [true, false]) {
					const talk = new TableTalk(plans[0]);
					talk.phase = phase;
					talk.seat = seat;
					talk.listening = listening;
					if (tableTask(talk).size() > MOST_TEXT) throw tableTask(talk);
				}
			}
		}
		expect(JOBS["seat for sal"].versions[0].released).toBe(true);
	});
});

describe("The toast", () => {
	const plans = seeds.map((seed) => planToast(new Rng(seed)));
	/** Give somebody the word until he tells of this hour. Returns how often that took. */
	const passUntil = (toast: Toast, guest: (typeof GUESTS)[number], hour: number) => {
		let passes = 0;
		while (toast.telling.get(guest) !== hour) {
			expect(toast.pass(guest)).toBe(true);
			passes += 1;
			if (passes > 3) throw "never gets there";
		}
		return passes;
	};

	it("can always be brought to a clash, in six turns at most and never in two", () => {
		for (const plan of plans) {
			const toast = new Toast(plan);
			const passes = passUntil(toast, plan.liar, plan.hour) + passUntil(toast, plan.honest, plan.hour);
			expect(passes).toBeGreaterThan(2);
			expect(passes).toBeLessThanOrEqual(6);
			expect(toast.clashes()).toBe(true);
			expect(toast.tapGlass()).toBe("clash");
			expect(toast.name(plan.liar)).toBe(true);
			expect(toast.phase).toBe("done");
		}
	});

	it("only clashes where the stories really differ, and the wall says who is right", () => {
		for (const plan of plans) {
			for (let a = 0; a < 3; a++) {
				for (let b = 0; b < 3; b++) {
					const toast = new Toast(plan);
					toast.telling.set(plan.liar, a);
					toast.telling.set(plan.honest, b);
					const sameHour = a === b;
					const differs = toast.heard(plan.liar) !== toast.heard(plan.honest);
					expect(toast.clashes()).toBe(sameHour && differs);
					expect(toast.heard(plan.honest)).toBe(plan.truth[b]);
				}
			}
			expect(plan.truth.includes(plan.slip)).toBe(false);
			const toast = new Toast(plan);
			expect(toast.place(plan.liar)).toBe(toast.place(plan.honest));
			expect(toast.place(plan.bystander) !== toast.place(plan.honest)).toBe(true);
		}
	});

	it("turns a false alarm into a second chance that comes round by itself", () => {
		for (const plan of plans) {
			const toast = new Toast(plan);
			toast.pass(plan.bystander);
			expect(toast.tapGlass()).toBe("not yet");
			toast.pass(plan.liar);
			expect(toast.tapGlass()).toBe("nothing");
			expect(toast.pass(plan.honest)).toBe(false);
			let turns = 0;
			while (!toast.clashes()) {
				expect(toast.ramble()).toBe(true);
				turns += 1;
				if (turns > 3) throw "never comes round";
			}
			expect(turns * RAMBLE_SECONDS).toBeLessThan(11);
			expect(toast.tapGlass()).toBe("clash");
			expect(toast.ramble()).toBe(false);
			// Naming the honest one opens the hatch, and nobody can name the bystander.
			expect(toast.name(plan.bystander)).toBe(false);
			expect(toast.phase).toBe("name");
			expect(toast.name(plan.honest)).toBe(true);
			expect(toast.phase).toBe("hatch");
		}
	});

	it("keeps the glass and the guests apart, all within reach", () => {
		const canReach = walkable(EVENINGS.toast);
		expect(standingNear(GLASS, GLASS_REACH, canReach)).toBe(true);
		for (const guest of GUESTS) {
			expect(distance(GLASS, GUEST_PLACES[guest].at)).toBeGreaterThan(NAME_REACH);
			expect(standingNear(GUEST_PLACES[guest].at, NAME_REACH, canReach)).toBe(true);
			expect(bumps(leaveTable(guest), EVENINGS.toast.blocks, "first")).toBe(undefined);
		}
	});

	it("differs from run to run, repeats itself on a retry, and fits on the screen", () => {
		const kinds = new Set<string>();
		for (const seed of seeds) {
			const plan = planToast(new Rng(seed));
			kinds.add(`${plan.liar} ${plan.hour}`);
			expect(plan).toEqual(planToast(new Rng(seed)));
		}
		expect(kinds.size()).toBe(9);
		expect(HOURS.size()).toBe(3);
		for (const guest of GUESTS) {
			expect(passLabel(guest).size()).toBeLessThanOrEqual(MOST_TEXT);
			expect(stopLabel(guest).size()).toBeLessThanOrEqual(MOST_TEXT);
		}
		for (const phase of ["pass", "name", "hatch", "done"] as const) {
			for (const rambling of [true, false]) {
				for (const passes of [0, 2]) {
					const toast = new Toast(plans[0]);
					for (let i = 0; i < passes; i++) toast.telling.set(GUESTS[i], 0);
					toast.phase = phase;
					toast.rambling = rambling;
					if (toastTask(toast).size() > MOST_TEXT) throw toastTask(toast);
				}
			}
		}
		expect(JOBS["seat for sal"].versions[1].released).toBe(true);
	});
});

describe("Table for two", () => {
	const plans = seeds.map((seed) => planTwo(new Rng(seed)));
	const free = (two: TableForTwo) => TABLE_IDS.find((id) => id !== "door" && two.cards.get(id) === undefined)!;
	const beside = (id: (typeof TABLE_IDS)[number]) => TABLE_IDS.find((each) => inEarshot(id, each))!;

	it("starts with everything wrong, and two moves put it right", () => {
		for (const plan of plans) {
			const two = new TableForTwo(plan);
			expect(two.slipsOut()).toBe(true);
			expect(two.salHears()).toBe(false);
			expect(two.cards.size()).toBe(4);
			expect(two.touch("door")).toBe(true);
			expect(two.canOpen()).toBe(false);
			expect(two.touch(free(two))).toBe(true);
			expect(two.slipsOut()).toBe(false);
			// One move alone never does it.
			expect(two.salHears()).toBe(false);
			expect(two.touch(two.tableOf("sal")!)).toBe(true);
			expect(two.touch(beside(two.tableOf("collector")!))).toBe(true);
			expect(two.salHears()).toBe(true);
			expect(two.open()).toBe(true);
			two.seated();
			expect(two.phase).toBe("listen");
			expect(two.canName(plan.orders)).toBe(true);
			expect(two.name(plan.orders)).toBe(true);
			expect(two.phase).toBe("done");
		}
	});

	it("never loses a card, whatever is swapped with what", () => {
		for (const seed of seeds) {
			const rng = new Rng(seed);
			const two = new TableForTwo(planTwo(rng));
			for (let i = 0; i < 30; i++) {
				two.touch(TABLE_IDS[rng.nextInteger(0, TABLE_IDS.size() - 1)]);
				const all = PARTIES.filter((party) => two.hand === party || two.tableOf(party) !== undefined);
				expect(all.size()).toBe(4);
			}
		}
	});

	it("can be finished from every seating", () => {
		for (const plan of plans) {
			const early = new TableForTwo(plan);
			early.open();
			early.seated();
			expect(early.phase).toBe("hatch");

			const deaf = new TableForTwo(plan);
			deaf.touch("door");
			deaf.touch(free(deaf));
			deaf.open();
			deaf.seated();
			expect(deaf.phase).toBe("listen");
			expect(deaf.canName(plan.orders)).toBe(false);
			for (const suspect of SUSPECTS) expect(deaf.hear(suspect)).toBe(true);
			expect(deaf.name(SUSPECTS.find((each) => each !== plan.orders)!)).toBe(true);
			expect(deaf.phase).toBe("hatch");
		}
	});

	it("gives the order to one of them and small talk to the other", () => {
		for (const plan of plans) {
			const [a, b] = SUSPECTS.map((each) => lineOf(plan, each));
			expect(a.board !== b.board).toBe(true);
			for (const party of ["blue", "red", "collector"] as const) {
				const { board, says } = lineOf(plan, party);
				expect(board.size()).toBeLessThanOrEqual(24);
				expect(says).toContain(plan.day);
				expect(says.find("{", 1, true)[0]).toBe(undefined);
			}
			expect(orderSlip(plan)).toContain(plan.day.upper());
			expect(tattle(plan)).toContain(COATS[plan.orders].upper());
		}
	});

	it("reaches every card, the bell and every ear, and walks guests round the tables", () => {
		const canReach = walkable(EVENINGS.two);
		expect(canReach(OPEN_UP)).toBe(true);
		for (const id of TABLE_IDS) {
			expect(standingNear(TABLE_SPOTS[id], CARD_REACH, canReach)).toBe(true);
			expect(standingNear(tablePlace(id).at, CARD_REACH, canReach)).toBe(true);
			// The bell never gets in the way of a card.
			expect(distance(TABLE_SPOTS[id], OPEN_UP)).toBeGreaterThan(OPEN_REACH + 2);
			for (const [route, loose] of [
				[walkIn(id), "last"],
				[walkOff(id), "first"],
			] as const) {
				const hit = bumps(route, EVENINGS.two.blocks, loose);
				if (hit !== undefined) throw `${id} ${loose}: ${hit}`;
			}
		}
		for (const id of TABLE_IDS)
			expect(TABLE_IDS.filter((each) => inEarshot(id, each)).size()).toBe(id === "door" ? 0 : 2);
	});

	it("differs from run to run, repeats itself on a retry, and fits on the screen", () => {
		const kinds = new Set<string>();
		for (const seed of seeds) {
			const plan = planTwo(new Rng(seed));
			const again = planTwo(new Rng(seed));
			for (const id of TABLE_IDS) expect(plan.cards.get(id)).toBe(again.cards.get(id));
			expect([plan.orders, plan.day, plan.order, plan.chat]).toEqual([
				again.orders,
				again.day,
				again.order,
				again.chat,
			]);
			kinds.add(`${plan.orders} ${new TableForTwo(plan).tableOf("sal")}`);
			const two = new TableForTwo(plan);
			const check = () => {
				for (const id of TABLE_IDS) expect(cardLabel(two, id).size()).toBeLessThanOrEqual(MOST_TEXT);
				if (twoTask(two).size() > MOST_TEXT) throw twoTask(two);
			};
			check();
			for (const id of TABLE_IDS) {
				two.touch(id);
				check();
			}
			for (const phase of ["arriving", "listen", "hatch", "done"] as const) {
				two.phase = phase;
				check();
			}
			for (const suspect of SUSPECTS) two.heard.add(suspect);
			two.phase = "listen";
			check();
		}
		expect(kinds.size()).toBe(8);
		expect(JOBS["seat for sal"].versions[2].released).toBe(true);
	});
});
