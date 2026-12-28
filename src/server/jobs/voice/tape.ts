/**
 * A Familiar Voice, first run: find Sal among three calls, find the bell that
 * rings behind him, slide one over the other and cut out whoever is left.
 */

import { Goal } from "server/jobs/scene";
import { DepotJob, VEGA } from "server/jobs/voice/depot";
import { TapeWall } from "server/jobs/voice/wall";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { distance } from "shared/carry/carryRules";
import {
	bellClue,
	CALL_SPOTS,
	CUT_SPOT,
	LEFT_SPOT,
	OTHERS_SAY,
	planTape,
	REPLY_SAYS,
	RIGHT_SPOT,
	SAL_SAYS,
	sharpEar,
	slideClue,
	Station,
	STATIONS,
	TAPE_REACH,
	TAPE_START,
	TapeDeck,
	tapeTask,
} from "shared/jobs/tapeRules";
import { Spot } from "shared/world/districtLayout";

/** Anywhere from the bench to a little in front of it. */
const BENCH_SIDE_Z = -80;

export class TapeJob extends DepotJob {
	public readonly start = TAPE_START;
	public readonly leave = "Send the clip to Mrs. Vega";
	protected readonly vegaAt: Spot = { x: 33, z: -86 };
	protected readonly vegaFaces: Spot = { x: -1, z: 0.4 };
	private readonly deck = new TapeDeck(planTape(this.scene.rng));
	private wall!: TapeWall;

	protected furnish(level: Instance): void {
		this.wall = new TapeWall(this.scene, this.deck, level);
	}

	public begin(): void {
		this.scene.say(
			VEGA,
			"Three calls, and Sal is on one of them. His card is on the wall. Which tape looks like him?",
		);
	}

	public choreFor(_boss: Body, here: Spot): Chore | undefined {
		if (this.deck.done) return undefined;
		let best: Station | undefined;
		let gap = TAPE_REACH;
		for (const { id, at } of STATIONS) {
			const away = distance(here, at);
			if (away >= gap || !this.isOpen(id)) continue;
			best = id;
			gap = away;
		}
		return best !== undefined ? this.choreAt(best) : undefined;
	}

	private isOpen(station: Station): boolean {
		const { deck } = this;
		if (station === "left") return deck.canSlide(-1);
		if (station === "right") return deck.canSlide(1);
		if (station === "cut") return deck.bell !== undefined;
		return deck.canPlay(this.callOf(station));
	}

	private callOf(station: Station): number {
		return CALL_SPOTS.findIndex((_, call) => station === `call ${call}`);
	}

	private choreAt(station: Station): Chore {
		const { deck } = this;
		if (station === "left" || station === "right") {
			const by = station === "left" ? -1 : 1;
			return { key: station, label: `Slide Sal ${station}`, seconds: 0, done: () => this.slide(by) };
		}
		if (station === "cut") return { key: "cut", label: "Cut out the reply", seconds: 0.5, done: () => this.cut() };
		const call = this.callOf(station);
		const label = `Call ${call + 1}: play the ${deck.hasSal() ? "bell" : "voice"}`;
		return { key: `${station} ${label}`, label, seconds: 0, done: () => this.play(call) };
	}

	private play(call: number): void {
		const { scene, deck, wall } = this;
		if (!deck.canPlay(call)) return;
		const played = deck.play(call);
		wall.show();
		if (played === "sal") {
			scene.say("Sal, on tape", SAL_SAYS);
			scene.say(VEGA, `That's him, so he stays up there. ${bellClue(deck)}`);
		} else if (played === "other voice") {
			scene.say(`Call ${call + 1}`, OTHERS_SAY[call]);
			scene.say(VEGA, "That's not Sal. Look at his card again.");
		} else if (played === "right bell") {
			scene.say(VEGA, "Same crossing, same minute! Slide Sal until his echoes sit on the bells.");
		} else scene.say(VEGA, bellClue(deck));
	}

	private slide(by: -1 | 1): void {
		const { deck } = this;
		if (!deck.slide(by)) return;
		this.wall.show();
		if (deck.isAligned()) this.scene.say(VEGA, "Stop there! All three line up. Now cut out what's left.");
	}

	private cut(): void {
		const { scene, deck } = this;
		const result = deck.cut();
		if (result !== "reply") {
			scene.say("On the tape", "Ding! Send the... ding! ...anyway...");
			scene.say(VEGA, result === "covered" ? slideClue(deck) : bellClue(deck));
			return;
		}
		this.wall.cut();
		this.finishAt = CUT_SPOT;
		scene.say("Dispatcher, on tape", REPLY_SAYS);
		scene.say(
			VEGA,
			this.firstTime("familiar voice")
				? "I know that voice. He books my cabs from Bell Street. I'm circling his number, 417."
				: "Him again. Number 417, same as ever.",
		);
	}

	/** A Lookout has the ears for this. Anyone else just goes where they are sent. */
	public pointed(recruit: Body, at: Spot): string | undefined {
		if (this.deck.done || at.z > BENCH_SIDE_Z || !this.isA(recruit, "lookout")) return undefined;
		return sharpEar(this.deck);
	}

	public units(): number {
		return this.deck.done ? 1 : 0;
	}

	public task(): string {
		return tapeTask(this.deck);
	}

	public goal(): Goal {
		const { deck } = this;
		if (deck.done || deck.isAligned()) return { at: CUT_SPOT, label: deck.done ? VEGA : "Cut" };
		if (deck.hasBell()) return { at: deck.offset > 0 ? LEFT_SPOT : RIGHT_SPOT, label: "Slide" };
		return { at: CALL_SPOTS[1], label: "The tapes" };
	}
}
