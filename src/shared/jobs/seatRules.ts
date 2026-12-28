/**
 * A Seat for Sal: who the voice on the telephone is, and how each evening
 * gives him away. Every plan comes from the job's own seed, every clue points
 * at one person, and a wrong name always leads to the kitchen hatch.
 */

import { Guest, GUESTS, inEarshot, Paper, Seat, TABLE_IDS, TableId } from "shared/jobs/seatLayout";
import { Rng } from "shared/rng";

export const COATS: Record<Guest, string> = { blue: "Blue coat", cream: "Cream coat", red: "Red coat" };

function pick<T extends defined>(rng: Rng, from: ReadonlyArray<T>): T {
	return from[rng.nextInteger(0, from.size() - 1)];
}
function others<T extends defined>(all: ReadonlyArray<T>, but: T): Array<T> {
	return all.filter((each) => each !== but);
}
function shuffled<T extends defined>(rng: Rng, from: ReadonlyArray<T>): Array<T> {
	const left = [...from];
	const out = new Array<T>();
	while (left.size() > 0) out.push(left.remove(rng.nextInteger(0, left.size() - 1))!);
	return out;
}

// ── A seat at the table ────────────────────────────────────────────────────
const WORDS: Record<Paper, ReadonlyArray<string>> = {
	receipt: ["MONDAY", "TUESDAY", "FRIDAY", "SUNDAY"],
	address: ["BLUE DOOR", "GREEN DOOR", "RED DOOR", "WHITE DOOR"],
};
const HEADINGS: Record<Paper, string> = { receipt: "PAID", address: "12 PIER ROAD" };

export interface PaperPlan {
	/** Printed on it, for everyone to see. */
	readonly truth: string;
	/** What the voice says instead, because that is what he told the collectors. */
	readonly slip: string;
	/** Somebody harmless who gets it wrong as well, in his own way. */
	readonly fool: Guest;
	readonly mistake: string;
}

export interface TablePlan {
	readonly guilty: Guest;
	/** Besides the guilty one, this guest waves at the waiter too. He only wants his soup. */
	readonly hungry: Guest;
	readonly papers: Record<Paper, PaperPlan>;
}

export function planTable(rng: Rng): TablePlan {
	const guilty = pick(rng, GUESTS);
	const [hungry, fool] = shuffled(rng, others(GUESTS, guilty));
	const paper = (kind: Paper): PaperPlan => {
		const [truth, slip, mistake] = shuffled(rng, WORDS[kind]);
		return { truth, slip, mistake, fool };
	};
	// The hungry one reads it right and the fool never waves, so any chair and any paper leave one name.
	return { guilty, hungry, papers: { receipt: paper("receipt"), address: paper("address") } };
}

/** The one word a guest gives away when he sees this paper. */
export function wordOf({ guilty, papers }: TablePlan, paper: Paper, guest: Guest): string {
	const { truth, slip, mistake, fool } = papers[paper];
	if (guest === guilty) return slip;
	return guest === fool ? mistake : truth;
}

export function paperText({ papers }: TablePlan, paper: Paper): string {
	return `${HEADINGS[paper]} ${papers[paper].truth}`;
}

const REMARKS: Record<Paper, ReadonlyArray<string>> = {
	receipt: ["{}? I was at my sister's that day.", "I never eat out on a {}.", "{} is soup day, isn't it?"],
	address: ["A {}? Half the street has one.", "I'd remember a {}.", "My tailor has a {}."],
};
export function remark(paper: Paper, guest: Guest, word: string): string {
	const [text] = REMARKS[paper][GUESTS.indexOf(guest)].gsub("{}", word.lower());
	return text.sub(1, 1).upper() + text.sub(2);
}

/** Who lifts a hand behind his back. Only the mirror shows it. */
export function signallers({ guilty, hungry }: TablePlan): ReadonlyArray<Guest> {
	return GUESTS.filter((guest) => guest === guilty || guest === hungry);
}

export function seatClue(plan: TablePlan, seat: Seat): string {
	if (seat === "mirror") {
		const [one, two] = signallers(plan);
		return `${COATS[one]} and ${COATS[two].lower()} both wave the waiter over, behind their backs.`;
	}
	const { receipt, address } = plan.papers;
	return `"He told me what to say. It was ${receipt.slip.lower()}, and it was a ${address.slip.lower()}."`;
}

export type TablePhase = "seat" | "paper" | "name" | "hatch" | "done";

export class TableTalk {
	public phase: TablePhase = "seat";
	public seat: Seat | undefined;
	public readonly played = new Set<Paper>();
	/** Everyone has had his say about the last paper. */
	public listening = false;

	constructor(public readonly plan: TablePlan) {}

	public sit(seat: Seat): boolean {
		if (this.phase !== "seat") return false;
		this.seat = seat;
		this.phase = "paper";
		return true;
	}

	public canPlay(paper: Paper): boolean {
		return (this.phase === "paper" || this.phase === "name") && !this.listening && !this.played.has(paper);
	}

	public play(paper: Paper): boolean {
		if (!this.canPlay(paper)) return false;
		this.played.add(paper);
		this.phase = "name";
		this.listening = true;
		return true;
	}

	public canName(): boolean {
		return this.phase === "name" && !this.listening;
	}

	public name(guest: Guest): boolean {
		if (!this.canName()) return false;
		this.phase = guest === this.plan.guilty ? "done" : "hatch";
		return true;
	}

	/** Everyone the clues so far still allow. Used by the tests, and by nobody at the table. */
	public suspects(): ReadonlyArray<Guest> {
		const { plan, seat, played } = this;
		return GUESTS.filter((guest) => {
			for (const paper of played) {
				const word = wordOf(plan, paper, guest);
				if (word === plan.papers[paper].truth) return false;
				if (seat === "partition" && word !== plan.papers[paper].slip) return false;
			}
			return seat !== "mirror" || signallers(plan).includes(guest);
		});
	}
}

export const SEAT_LABELS: Record<Seat, string> = {
	mirror: "Take the chair by the mirror",
	partition: "Take the chair by the partition",
};
export const PAPER_LABELS: Record<Paper, string> = {
	receipt: "Put the false receipt on the table",
	address: "Put the cab address on the table",
};
export function nameLabel(guest: Guest): string {
	return `Name the ${COATS[guest].lower()}`;
}

export function tableTask({ phase, listening, seat }: TableTalk): string {
	if (phase === "seat") return "Pick a chair: by the mirror, or the partition";
	if (phase === "paper") return "Put the receipt or the address on the table";
	if (phase === "hatch") return "Who gives himself away? Listen at the hatch";
	if (phase === "done") return "Leave by the lit door";
	if (listening) return "Compare what they say with the paper";
	return seat === "mirror" ? "Name who got it wrong and waved" : "Name who says what the waiter whispered";
}

// ── The kitchen hatch ──────────────────────────────────────────────────────
export interface HatchPlan {
	/** Which of the three is our man, each time Sal asks. */
	readonly slots: ReadonlyArray<number>;
}
export const KITCHEN_WORDS: ReadonlyArray<string> = ["SOUP'S UP!", "MORE PLATES!"];

export function planHatch(rng: Rng): HatchPlan {
	return { slots: shuffled(rng, [0, 1, 2]) };
}

export class Hatch {
	private asked = 0;
	public caught = false;

	constructor(private readonly plan: HatchPlan) {}

	public slot(): number {
		return this.plan.slots[this.asked % this.plan.slots.size()];
	}

	/** What comes back from this place at the hatch when Sal repeats the line. */
	public reply(at: number, slip: string): string {
		const slot = this.slot();
		if (at === slot) return slip;
		return KITCHEN_WORDS[at < slot ? at : at - 1];
	}

	/** Miss, and they change places and Sal asks again. */
	public point(at: number): boolean {
		if (this.caught) return false;
		if (at === this.slot()) this.caught = true;
		else this.asked += 1;
		return this.caught;
	}
}
export const HATCH_LABELS: ReadonlyArray<string> = [
	"That one, on the left",
	"That one, in the middle",
	"That one, on the right",
];

// ── The toast ──────────────────────────────────────────────────────────────
export const HOURS: ReadonlyArray<string> = ["EIGHT", "NINE", "TEN"];
const SOUNDS: ReadonlyArray<string> = ["THUNDER", "THE BELL", "THE WHISTLE", "A BAND"];
const ELSEWHERE: ReadonlyArray<string> = ["GULLS", "A RADIO", "NOTHING"];
/** Nobody at the table hurries a guest, but he can only be interrupted while his line is still in the air. */
export const RAMBLE_SECONDS = 3.2;

export interface ToastPlan {
	readonly liar: Guest;
	readonly honest: Guest;
	/** Was nowhere near the cab office. */
	readonly bystander: Guest;
	/** What was really heard outside the cab office, hour by hour. It hangs on the wall. */
	readonly truth: ReadonlyArray<string>;
	/** The hour the liar gets wrong, and what he says he heard. */
	readonly hour: number;
	readonly slip: string;
	/** Which hour each of them starts with. */
	readonly starts: Record<Guest, number>;
}

export function planToast(rng: Rng): ToastPlan {
	const [liar, honest, bystander] = shuffled(rng, GUESTS);
	const sounds = shuffled(rng, SOUNDS);
	const truth = [sounds[0], sounds[1], sounds[2]];
	const hour = rng.nextInteger(0, 2);
	const first = rng.nextInteger(0, 2);
	const starts: Record<Guest, number> = { blue: 0, cream: 0, red: 0 };
	starts[liar] = first;
	// Never in step from the beginning, or there would be nothing to arrange.
	starts[honest] = (first + rng.nextInteger(1, 2)) % 3;
	starts[bystander] = rng.nextInteger(0, 2);
	return { liar, honest, bystander, truth, hour, slip: sounds[3], starts };
}

export type ToastPhase = "pass" | "name" | "hatch" | "done";

export class Toast {
	public phase: ToastPhase = "pass";
	/** The hour each guest is telling about now. Missing until he has had the word. */
	public readonly telling = new Map<Guest, number>();
	/** After a false alarm the honest one sticks to his story, and the others talk on by themselves. */
	public rambling = false;

	constructor(public readonly plan: ToastPlan) {}

	public pass(guest: Guest): boolean {
		if (this.phase !== "pass" || (this.rambling && guest === this.plan.honest)) return false;
		const now = this.telling.get(guest);
		this.telling.set(guest, now === undefined ? this.plan.starts[guest] : (now + 1) % HOURS.size());
		return true;
	}

	public heard(guest: Guest): string {
		const { liar, bystander, truth, hour, slip } = this.plan;
		const now = this.telling.get(guest) ?? 0;
		if (guest === bystander) return ELSEWHERE[now];
		return guest === liar && now === hour ? slip : truth[now];
	}

	public place(guest: Guest): string {
		return guest === this.plan.bystander ? "PIER" : "CAB OFFICE";
	}

	/** One corner, one hour, and two different sounds. */
	public clashes(): boolean {
		const { liar, honest, hour } = this.plan;
		return this.telling.get(liar) === hour && this.telling.get(honest) === hour;
	}

	public tapGlass(): "clash" | "nothing" | "not yet" {
		if (this.phase !== "pass" || this.telling.size() < 2) return "not yet";
		if (this.clashes()) {
			this.phase = "name";
			return "clash";
		}
		this.rambling = true;
		this.telling.set(this.plan.honest, this.plan.hour);
		return "nothing";
	}

	/** Every so often, once they talk without waiting to be asked. */
	public ramble(): boolean {
		if (!this.rambling || this.phase !== "pass") return false;
		this.pass(this.plan.liar);
		this.pass(this.plan.bystander);
		return true;
	}

	public canName(guest: Guest): boolean {
		return this.phase === "name" && guest !== this.plan.bystander;
	}

	public name(guest: Guest): boolean {
		if (!this.canName(guest)) return false;
		this.phase = guest === this.plan.liar ? "done" : "hatch";
		return true;
	}
}

export function passLabel(guest: Guest): string {
	return `Give the word to the ${COATS[guest].lower()}`;
}
export function stopLabel(guest: Guest): string {
	return `The ${COATS[guest].lower()} never heard that`;
}
export function toastTask({ phase, rambling, telling }: Toast): string {
	if (phase === "hatch") return "Who gives himself away? Listen at the hatch";
	if (phase === "done") return "Leave by the lit door";
	if (phase === "name") return "Who never heard it? Check the board on the wall";
	if (rambling) return "Tap the glass when two hours match but not lines";
	if (telling.size() < 2) return "Give the word to a guest, then to another";
	return "Same place and hour, two stories? Tap the glass";
}

// ── Table for two ──────────────────────────────────────────────────────────
export type Party = "sal" | "collector" | "blue" | "red";
export const PARTIES: ReadonlyArray<Party> = ["sal", "collector", "blue", "red"];
export const PARTY_NAMES: Record<Party, string> = {
	sal: "Sal",
	collector: "The collector",
	blue: "Blue coat",
	red: "Red coat",
};
export type Suspect = "blue" | "red";
export const SUSPECTS: ReadonlyArray<Suspect> = ["blue", "red"];

export interface TwoPlan {
	readonly orders: Suspect;
	readonly day: string;
	/** Which order, and which bit of small talk. */
	readonly order: number;
	readonly chat: number;
	readonly cards: ReadonlyMap<TableId, Party>;
}
interface Line {
	readonly board: string;
	readonly says: string;
}
const DAYS: ReadonlyArray<string> = ["Monday", "Thursday", "Saturday"];
const ORDERS: ReadonlyArray<Line> = [
	{ board: "BE THERE {}", says: "Be there on {}. Bring me the money and nothing else." },
	{ board: "NO RECEIPT {}", says: "Collect on {}, and leave no receipt this time." },
	{ board: "I'LL RING {}", says: "I'll ring Sal before {}. You just turn up." },
];
const CHATS: ReadonlyArray<Line> = [
	{ board: "PICTURES {}", says: "{}? I'm going to the pictures on {}." },
	{ board: "FISH {}", says: "They say the fish is good on a {}." },
	{ board: "SISTER {}", says: "My sister always calls on {}." },
];

export function planTwo(rng: Rng): TwoPlan {
	const cards = new Map<TableId, Party>();
	cards.set("door", "collector");
	const free = pick(rng, others(TABLE_IDS, "door"));
	// Sal starts across the corner from the free table, so one move is never enough.
	const across = others(TABLE_IDS, "door").find((id) => id !== free && !inEarshot(id, free))!;
	cards.set(across, "sal");
	const rest = shuffled(
		rng,
		others(TABLE_IDS, "door").filter((id) => id !== free && id !== across),
	);
	cards.set(rest[0], "blue");
	cards.set(rest[1], "red");
	return {
		orders: pick(rng, SUSPECTS),
		day: pick(rng, DAYS),
		order: rng.nextInteger(0, ORDERS.size() - 1),
		chat: rng.nextInteger(0, CHATS.size() - 1),
		cards,
	};
}

export type TwoPhase = "cards" | "arriving" | "listen" | "hatch" | "done";

export class TableForTwo {
	public phase: TwoPhase = "cards";
	public readonly cards = new Map<TableId, Party>();
	public hand: Party | undefined;
	/** Where the card in hand came from. */
	private from: TableId | undefined;
	/** Lines that have been caught, by Sal or by the Boss himself. */
	public readonly heard = new Set<Party>();

	constructor(public readonly plan: TwoPlan) {
		for (const [id, party] of plan.cards) this.cards.set(id, party);
	}

	public canTouch(id: TableId): boolean {
		if (this.phase !== "cards") return false;
		return this.hand !== undefined || this.cards.get(id) !== undefined;
	}

	/** Take the card here, or leave the one in hand and send whatever was here to where it came from. */
	public touch(id: TableId): boolean {
		if (!this.canTouch(id)) return false;
		const here = this.cards.get(id);
		if (this.hand === undefined) {
			this.hand = here;
			this.from = id;
			this.cards.delete(id);
			return true;
		}
		if (here !== undefined && this.from !== undefined) this.cards.set(this.from, here);
		this.cards.set(id, this.hand);
		this.hand = undefined;
		this.from = undefined;
		return true;
	}

	public tableOf(party: Party): TableId | undefined {
		for (const [id, who] of this.cards) if (who === party) return id;
		return undefined;
	}

	public salHears(): boolean {
		const [sal, collector] = [this.tableOf("sal"), this.tableOf("collector")];
		return sal !== undefined && collector !== undefined && inEarshot(sal, collector);
	}

	public slipsOut(): boolean {
		return this.tableOf("collector") === "door";
	}

	public canOpen(): boolean {
		return this.phase === "cards" && this.hand === undefined;
	}

	public open(): boolean {
		if (!this.canOpen()) return false;
		this.phase = "arriving";
		return true;
	}

	/** Everyone sits. The collector by the door takes one look round and goes. */
	public seated(): void {
		if (this.phase !== "arriving") return;
		this.phase = this.slipsOut() ? "hatch" : "listen";
		if (this.phase === "listen" && this.salHears()) for (const party of TALKERS) this.heard.add(party);
	}

	public canHear(party: Party): boolean {
		return this.phase === "listen" && party !== "sal" && !this.heard.has(party);
	}

	public hear(party: Party): boolean {
		if (!this.canHear(party)) return false;
		this.heard.add(party);
		return true;
	}

	public canName(suspect: Party): boolean {
		return this.phase === "listen" && suspect !== "sal" && suspect !== "collector" && this.heard.has(suspect);
	}

	public name(suspect: Party): boolean {
		if (!this.canName(suspect)) return false;
		this.phase = suspect === this.plan.orders ? "done" : "hatch";
		return true;
	}
}

/** Everyone whose words matter, in the order they speak. */
export const TALKERS: ReadonlyArray<Party> = ["blue", "red", "collector"];

export function lineOf({ orders, order, chat, day }: TwoPlan, party: Party): Line {
	const { board, says } =
		party === "collector"
			? { board: "YES, BOSS", says: "Yes, boss. {} it is." }
			: party === orders
				? ORDERS[order]
				: CHATS[chat];
	return { board: board.gsub("{}", day.upper())[0], says: says.gsub("{}", day)[0] };
}
/** What the voice shouts from the kitchen when Sal repeats his own order to him. */
export function orderSlip({ day }: TwoPlan): string {
	return `${day.upper()}, I SAID!`;
}
/** Or what the collector shouts, when it was him who got away. */
export function tattle({ orders }: TwoPlan): string {
	return `${PARTY_NAMES[orders].upper()} DID!`;
}

export function cardLabel(two: TableForTwo, id: TableId): string {
	const here = two.cards.get(id);
	if (two.hand === undefined) return here !== undefined ? `Pick up: ${PARTY_NAMES[here]}` : "";
	return here === undefined ? `Put here: ${PARTY_NAMES[two.hand]}` : `Swap with: ${PARTY_NAMES[here]}`;
}
export function twoTask(two: TableForTwo): string {
	const { phase, hand } = two;
	if (phase === "cards") {
		if (hand !== undefined) return `Put this card on a table: ${PARTY_NAMES[hand]}`;
		if (two.slipsOut()) return "Move the collector's card away from the door";
		return two.salHears() ? "Good. Ring the bell to let them in" : "Put Sal right next to the collector";
	}
	if (phase === "arriving") return "They're coming in. Watch where they sit";
	if (phase === "hatch") return "Who answers Sal? Listen at the kitchen hatch";
	if (phase === "done") return "Leave by the lit door";
	return SUSPECTS.every((each) => two.heard.has(each))
		? "Who gives the collector his orders? Name him"
		: "Sal can't hear. Listen at the tables yourself";
}
