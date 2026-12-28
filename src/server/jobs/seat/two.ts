/**
 * A Seat for Sal, a return call: nobody has sat down yet. Move the place cards
 * so that Sal ends up beside the collector and the collector nowhere near the
 * door, let everyone in, and name whoever gives him his orders.
 */

import { buildDoorbell, quietBell } from "server/jobs/seat/props";
import { Board, SeatJob, TALK } from "server/jobs/seat/room";
import { Goal } from "server/jobs/scene";
import { HANDS_UP, SEATED, UPRIGHT } from "server/jobs/tuesday/poses";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import {
	CARD_REACH,
	OPEN_REACH,
	OPEN_UP,
	SMALL_BLOCKS,
	SMALL_TRIM,
	TABLE_IDS,
	TABLE_SPOTS,
	tableBoard,
	TableId,
	tablePlace,
	TWO_START,
	walkIn,
	walkOff,
} from "shared/jobs/seatLayout";
import {
	cardLabel,
	lineOf,
	nameLabel,
	orderSlip,
	PARTIES,
	Party,
	PARTY_NAMES,
	planTwo,
	Suspect,
	SUSPECTS,
	TableForTwo,
	TALKERS,
	tattle,
	twoTask,
} from "shared/jobs/seatRules";
import { Spot } from "shared/world/districtLayout";

const WALK = 15;
const TURN_SECONDS = 2;
/** They come in one behind the other. */
const APART = 0.7;

export class TwoJob extends SeatJob {
	public readonly start = TWO_START;
	protected readonly solids = SMALL_BLOCKS;
	protected readonly trim = SMALL_TRIM;
	private readonly two = new TableForTwo(planTwo(this.scene.rng));
	private readonly boards = new Map<TableId, Board>();
	private bell: Model | undefined;
	private onTheirWay = PARTIES.size();
	/** Sal is still repeating what he hears. */
	private talking = false;

	protected furnish(level: Folder): void {
		for (const id of TABLE_IDS) this.boards.set(id, this.board(tableBoard(id), 10));
		this.bell = buildDoorbell(this.scene.place(OPEN_UP), level);
		this.showCards();
	}

	private showCards(): void {
		for (const [id, board] of this.boards) {
			const party = this.two.cards.get(id);
			board.write(
				party !== undefined ? PARTY_NAMES[party].upper() : "FREE",
				party === undefined ? "dim" : party === "sal" ? "good" : "plain",
			);
		}
	}

	public begin(): void {
		this.scene.say(
			"Sal",
			"The man who collects from me eats here tonight, with whoever sends him. I don't know which of the two it is.",
		);
		this.scene.say(
			"Sal",
			"Put my card right next to his, and his away from the door, or he'll be gone before the soup.",
		);
	}

	// ── The cards ──────────────────────────────────────────────────────────

	protected mainChore(_boss: Body, here: Spot): Chore | undefined {
		const { two, scene } = this;
		if (two.phase === "cards") {
			if (two.canOpen() && scene.near(here, OPEN_UP, OPEN_REACH)) {
				return { key: "open", label: "Ring the bell and let them in", seconds: 0.4, done: () => this.open() };
			}
			const tables = TABLE_IDS.filter((each) => two.canTouch(each)).map(
				(each) => [each, TABLE_SPOTS[each]] as const,
			);
			const id = this.nearest(here, tables, CARD_REACH);
			if (id === undefined) return undefined;
			return { key: `card ${id}`, label: cardLabel(two, id), seconds: 0, done: () => this.touch(id) };
		}
		if (two.phase !== "listen" || this.talking) return undefined;
		const seated = new Array<readonly [Party, Spot]>();
		for (const party of TALKERS) {
			const id = two.tableOf(party);
			if (id !== undefined && (two.canHear(party) || two.canName(party))) seated.push([party, tablePlace(id).at]);
		}
		const party = this.nearest(here, seated, CARD_REACH);
		if (party === undefined) return undefined;
		if (two.canHear(party)) {
			const label = `Listen to ${party === "collector" ? "the collector" : `the ${PARTY_NAMES[party].lower()}`}`;
			return { key: `hear ${party}`, label, seconds: 0.5, done: () => this.hear(party) };
		}
		// Nobody can be named before there is something to compare him with.
		if ((party !== "blue" && party !== "red") || !SUSPECTS.every((each) => two.heard.has(each))) return undefined;
		return { key: `name ${party}`, label: nameLabel(party), seconds: 0.5, done: () => this.name(party) };
	}

	private touch(id: TableId): void {
		if (!this.two.touch(id)) return;
		this.showCards();
	}

	private open(): void {
		const { two, scene } = this;
		if (!two.open()) return;
		if (this.bell !== undefined) quietBell(this.bell);
		scene.say("The bell", "Ding! The door opens and four people look for their names.");
		PARTIES.forEach((party, i) => {
			const id = two.tableOf(party)!;
			this.later(i * APART, () => this.comeIn(party, id));
		});
	}

	private comeIn(party: Party, id: TableId): void {
		const { facing } = tablePlace(id);
		const route = walkIn(id);
		const actor = this.seat(party, { at: route[0], facing }, false);
		actor.walk(
			route.map(({ x, z }) => new Vector3(x, 0, z)),
			WALK,
			() => {
				actor.face(facing);
				actor.act(SEATED, true);
				this.onTheirWay -= 1;
				if (this.onTheirWay === 0) this.later(0.6, () => this.allSeated());
			},
		);
	}

	// ── The conversation ───────────────────────────────────────────────────

	private allSeated(): void {
		const { two, scene } = this;
		two.seated();
		if (two.phase === "hatch") {
			scene.say("The collector", "Sal? Here? I never sit down hungry. Excuse me!");
			this.boards.get("door")!.clear();
			const { orders, day } = two.plan;
			const bait = {
				line: `Who told that man to come on ${day}?`,
				slip: tattle(two.plan),
				end: `So it's the ${PARTY_NAMES[orders].lower()}! Thank you, kitchen. The door's right there, Boss.`,
			};
			this.escape("collector", walkOff("door"), bait, "He slipped out! Listen at the kitchen hatch");
			return;
		}
		for (const party of TALKERS) this.boardOf(party).write("...", "dim");
		if (!two.salHears()) {
			scene.say("Sal", "I can't hear a word from here, Boss! You'll have to walk past and listen.");
			return;
		}
		this.talking = true;
		TALKERS.forEach((party, i) => this.later(i * TURN_SECONDS, () => this.speak(party)));
		this.later(TALKERS.size() * TURN_SECONDS - 0.5, () => (this.talking = false));
	}

	private boardOf(party: Party): Board {
		return this.boards.get(this.two.tableOf(party) ?? "door")!;
	}

	private hear(party: Party): void {
		if (this.two.hear(party)) this.speak(party);
	}

	private speak(party: Party): void {
		const { board, says } = lineOf(this.two.plan, party);
		this.boardOf(party).write(board);
		this.people.get(party)?.act(TALK, true);
		this.scene.say(PARTY_NAMES[party], says);
	}

	// ── Naming one ─────────────────────────────────────────────────────────

	private name(suspect: Suspect): void {
		const { two, scene } = this;
		if (!two.name(suspect)) return;
		if (two.phase === "done") {
			this.finish();
			this.people.get(suspect)?.act(HANDS_UP);
			scene.say(PARTY_NAMES[suspect], "I only pass it on! Somebody rings me!");
			scene.say("Sal", "I heard every word. That's all we came for, Boss.");
			return;
		}
		const { orders, day } = two.plan;
		scene.say(PARTY_NAMES[suspect], "Orders? I ordered the fish!");
		this.boardOf(orders).clear();
		const bait = {
			line: `Tell him not to come on ${day}, then!`,
			slip: orderSlip(two.plan),
			end: "That's who gives the orders! The door's right there, Boss.",
		};
		this.escape(orders, walkOff(two.tableOf(orders) ?? "door"), bait);
	}

	protected finish(): void {
		this.two.phase = "done";
		this.people.get("sal")?.act(UPRIGHT);
	}

	protected isDone(): boolean {
		return this.two.phase === "done";
	}

	public task(): string {
		return this.talking ? "Listen. Who tells the collector what to do?" : twoTask(this.two);
	}

	protected mainGoal(): Goal | undefined {
		const { two } = this;
		const spot = (party: Party) => TABLE_SPOTS[two.tableOf(party) ?? "door"];
		if (two.phase === "cards") {
			if (two.hand === undefined && two.slipsOut()) return { at: spot("collector"), label: "His card" };
			if (two.hand === undefined && two.salHears()) return { at: OPEN_UP, label: "The bell" };
			return { at: two.hand === undefined ? spot("sal") : TABLE_SPOTS["near right"], label: "The tables" };
		}
		if (two.phase === "listen" && !two.salHears()) {
			const quiet = SUSPECTS.find((each) => !two.heard.has(each));
			if (quiet !== undefined) return { at: spot(quiet), label: PARTY_NAMES[quiet] };
		}
		return { at: spot("collector"), label: "The collector" };
	}
}
