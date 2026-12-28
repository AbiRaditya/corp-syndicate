/**
 * A Seat for Sal, first run: pick a chair for what you can see or hear from
 * it, put a paper on the table, and name the guest whose words don't fit.
 */

import { buildPaper, buildReflection, openPaper } from "server/jobs/seat/props";
import { Board, LOOKS, SeatJob, TALK, WAVE } from "server/jobs/seat/room";
import { Goal } from "server/jobs/scene";
import { HANDS_UP, SEATED, UPRIGHT } from "server/jobs/tuesday/poses";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import {
	BOARD_AT,
	CHOICE_BLOCKS,
	CHOICE_TRIM,
	Guest,
	GUEST_PLACES,
	GUESTS,
	leaveTable,
	NAME_REACH,
	Paper,
	PAPER_REACH,
	PAPER_SPOTS,
	PAPER_STANDS,
	PAPERS,
	PARTY_BLOCKS,
	PARTY_TRIM,
	SAL_PLACE,
	Seat,
	SEAT_REACH,
	SEAT_SPOTS,
	SEATS,
	WAITER_PLACE,
} from "shared/jobs/seatLayout";
import {
	COATS,
	nameLabel,
	PAPER_LABELS,
	paperText,
	planTable,
	remark,
	SEAT_LABELS,
	seatClue,
	signallers,
	TableTalk,
	tableTask,
	wordOf,
} from "shared/jobs/seatRules";
import { Spot } from "shared/world/districtLayout";

/** One after the other, so each can be read. */
const TURN_SECONDS = 1.9;

export class TableJob extends SeatJob {
	protected readonly solids = [...PARTY_BLOCKS, ...CHOICE_BLOCKS];
	protected readonly trim = [...PARTY_TRIM, ...CHOICE_TRIM];
	private readonly talk = new TableTalk(planTable(this.scene.rng));
	private readonly boards = new Map<Guest, Board>();
	private readonly folded = new Map<Paper, Part>();

	protected furnish(level: Folder): void {
		this.seat("sal", SAL_PLACE);
		this.seat("waiter", WAITER_PLACE, false);
		for (const guest of GUESTS) {
			this.seat(guest, GUEST_PLACES[guest]);
			this.boards.set(guest, this.board(BOARD_AT[guest], 9));
		}
		for (const paper of PAPERS) {
			const at = PAPER_STANDS[paper];
			const flat = this.scene.place({ x: at.X, z: at.Z }, 3.2);
			this.folded.set(paper, buildPaper(flat, level));
		}
	}

	public begin(): void {
		this.scene.say(
			"Sal",
			"One of these three is the voice on my phone. Take a chair, Boss. Either one tells you something.",
		);
	}

	// ── Sitting down ───────────────────────────────────────────────────────

	protected mainChore(boss: Body, here: Spot): Chore | undefined {
		const { talk } = this;
		if (talk.phase === "seat") {
			const seat = this.nearest(
				here,
				SEATS.map((each) => [each, SEAT_SPOTS[each]] as const),
				SEAT_REACH,
			);
			if (seat === undefined) return undefined;
			return { key: `seat ${seat}`, label: SEAT_LABELS[seat], seconds: 0, done: () => this.sit(boss, seat) };
		}
		if (talk.canName()) {
			const guest = this.nearest(
				here,
				GUESTS.map((each) => [each, GUEST_PLACES[each].at] as const),
				NAME_REACH,
			);
			if (guest !== undefined) {
				return { key: `name ${guest}`, label: nameLabel(guest), seconds: 0.5, done: () => this.name(guest) };
			}
		}
		const left = PAPERS.filter((each) => talk.canPlay(each)).map((each) => [each, PAPER_SPOTS[each]] as const);
		const paper = this.nearest(here, left, PAPER_REACH);
		if (paper === undefined) return undefined;
		return { key: `paper ${paper}`, label: PAPER_LABELS[paper], seconds: 0, done: () => this.play(paper) };
	}

	private sit(boss: Body, seat: Seat): void {
		const { scene, talk } = this;
		if (!talk.sit(seat)) return;
		// Right behind the chair, turned towards the table.
		const spot = SEAT_SPOTS[seat];
		scene.on.fighters.place(boss.setup.id, scene.world(spot), 0, new Vector3(-spot.x * 0.7, 0, -14));
		const who = seat === "mirror" ? "In the mirror" : "Waiter, behind the partition";
		scene.say(who, seatClue(talk.plan, seat));
		if (seat === "partition") return;
		signallers(talk.plan).forEach((guest, i) => {
			const { jacket, hat } = LOOKS[guest];
			buildReflection(scene.place({ x: 0, z: 0 }), i === 0 ? 0.25 : 0.72, jacket, hat, this.level!);
			this.people.get(guest)?.act(WAVE, true);
			this.later(5, () => {
				if (talk.phase !== "hatch" && talk.phase !== "done") this.people.get(guest)?.act(SEATED, true);
			});
		});
	}

	// ── Putting something on the table ─────────────────────────────────────

	private play(paper: Paper): void {
		const { scene, talk } = this;
		if (!talk.play(paper)) return;
		const at = PAPER_STANDS[paper];
		const folded = this.folded.get(paper)!;
		folded.Position = scene.place({ x: at.X, z: at.Z }, at.Y);
		openPaper(folded, paperText(talk.plan, paper));
		scene.say("On the paper", `${paperText(talk.plan, paper)}.`);
		for (const [, board] of this.boards) board.write("...", "dim");
		GUESTS.forEach((guest, i) => {
			this.later(0.8 + i * TURN_SECONDS, () => {
				const word = wordOf(talk.plan, paper, guest);
				this.people.get(guest)?.act(TALK, true);
				this.boards.get(guest)!.write(`"${word}"`);
				scene.say(COATS[guest], remark(paper, guest, word));
			});
		});
		this.later(0.8 + GUESTS.size() * TURN_SECONDS, () => {
			talk.listening = false;
			for (const guest of GUESTS) this.people.get(guest)?.act(SEATED, true);
		});
	}

	// ── Naming one ─────────────────────────────────────────────────────────

	private name(guest: Guest): void {
		const { scene, talk } = this;
		if (!talk.name(guest)) return;
		const { guilty, papers } = talk.plan;
		if (talk.phase === "done") {
			this.finish();
			this.people.get(guest)?.act(HANDS_UP);
			scene.say(COATS[guest], "All right! I only made the calls!");
			scene.say("Sal", "That's him. That's the voice. Let's get out of here, Boss.");
			return;
		}
		scene.say(COATS[guest], "Me? I came for the soup!");
		scene.say(COATS[guilty], "Excuse me one moment. I must see the cook.");
		this.boards.get(guilty)!.clear();
		const paper = talk.played.has("receipt") ? "receipt" : "address";
		const { truth, slip } = papers[paper];
		this.escape(guilty, leaveTable(guilty), {
			line: `So it was ${truth.lower()}, was it?`,
			slip: `NO, ${slip}!`,
			end: "That's the voice! I'd know it anywhere. The door's right there, Boss.",
		});
	}

	protected finish(): void {
		this.talk.phase = "done";
		this.people.get("sal")?.act(UPRIGHT);
	}

	protected isDone(): boolean {
		return this.talk.phase === "done";
	}

	public task(): string {
		return tableTask(this.talk);
	}

	protected mainGoal(): Goal | undefined {
		const { phase } = this.talk;
		if (phase === "seat") return { at: SEAT_SPOTS.mirror, label: "By the mirror" };
		if (phase === "paper") return { at: { x: 0, z: PAPER_SPOTS.receipt.z }, label: "The papers" };
		return { at: { x: 0, z: -50 }, label: "The guests" };
	}
}
