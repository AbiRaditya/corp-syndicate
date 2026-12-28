/**
 * A Seat for Sal, a return call: you are the host. Pass the word round until
 * two guests tell of the same corner at the same hour, tap the glass the
 * moment their stories clash, and stop the one who never heard what he says.
 */

import { buildGlass, buildNews, shineGlass } from "server/jobs/seat/props";
import { Board, SeatJob, TALK } from "server/jobs/seat/room";
import { Goal } from "server/jobs/scene";
import { HANDS_UP, SEATED, UPRIGHT } from "server/jobs/tuesday/poses";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import {
	BOARD_AT,
	GLASS,
	GLASS_REACH,
	Guest,
	GUEST_PLACES,
	GUESTS,
	leaveTable,
	NAME_REACH,
	NEWS_AT,
	PARTY_BLOCKS,
	PARTY_TRIM,
	SAL_PLACE,
} from "shared/jobs/seatLayout";
import { COATS, HOURS, passLabel, planToast, RAMBLE_SECONDS, stopLabel, Toast, toastTask } from "shared/jobs/seatRules";
import { Spot } from "shared/world/districtLayout";

export class ToastJob extends SeatJob {
	public readonly leave = "Say good night";
	protected readonly solids = PARTY_BLOCKS;
	protected readonly trim = PARTY_TRIM;
	private readonly toast = new Toast(planToast(this.scene.rng));
	private readonly boards = new Map<Guest, Board>();
	private glass: Model | undefined;
	private rambleAt = math.huge;

	protected furnish(level: Folder): void {
		this.seat("sal", SAL_PLACE);
		for (const guest of GUESTS) {
			this.seat(guest, GUEST_PLACES[guest]);
			this.boards.set(guest, this.board(BOARD_AT[guest], 10.5));
		}
		this.glass = buildGlass(this.scene.place(GLASS), level);
		const { truth } = this.toast.plan;
		const lines = HOURS.map((hour, i) => `${hour}: ${truth[i]}`);
		buildNews(this.scene.place({ x: NEWS_AT.X, z: NEWS_AT.Z }, NEWS_AT.Y), "HEARD AT THE CAB OFFICE", lines, level);
	}

	public begin(): void {
		this.scene.say(
			"Sal",
			"You're the host, Boss. Two of them say they stood outside the cab office on Tuesday, and one never did.",
		);
		this.scene.say("Sal", "Hand the word round. When two stories clash, tap the glass and I'll write it down.");
	}

	// ── Whose turn it is ───────────────────────────────────────────────────

	protected mainChore(_boss: Body, here: Spot): Chore | undefined {
		const { toast, scene } = this;
		if (toast.phase === "pass" && toast.telling.size() >= 2 && scene.near(here, GLASS, GLASS_REACH)) {
			return { key: "glass", label: "Tap the glass", seconds: 0, done: () => this.tap() };
		}
		const guest = this.nearest(
			here,
			GUESTS.map((each) => [each, GUEST_PLACES[each].at] as const),
			NAME_REACH,
		);
		if (guest === undefined) return undefined;
		if (toast.canName(guest)) {
			return { key: `stop ${guest}`, label: stopLabel(guest), seconds: 0.5, done: () => this.stop(guest) };
		}
		if (toast.phase !== "pass" || (toast.rambling && guest === toast.plan.honest)) return undefined;
		return { key: `pass ${guest}`, label: passLabel(guest), seconds: 0, done: () => this.pass(guest) };
	}

	private pass(guest: Guest): void {
		if (!this.toast.pass(guest)) return;
		this.tell(guest, true);
	}

	/** On the board over his head, and out loud when he was asked. */
	private tell(guest: Guest, aloud: boolean): void {
		const { toast, scene } = this;
		const hour = HOURS[toast.telling.get(guest) ?? 0];
		const [place, sound] = [toast.place(guest), toast.heard(guest)];
		this.boards.get(guest)!.write(`${hour}, ${place}: ${sound}`);
		const actor = this.people.get(guest);
		actor?.act(TALK, true);
		this.later(2, () => {
			if (toast.phase === "pass" || toast.phase === "name") actor?.act(SEATED, true);
		});
		if (!aloud) return;
		const where = guest === toast.plan.bystander ? "down on the pier" : "outside the cab office";
		scene.say(COATS[guest], `At ${hour.lower()} I was ${where}, and I heard ${sound.lower()}.`);
	}

	private tap(): void {
		const { toast, scene } = this;
		const { honest, liar } = toast.plan;
		const result = toast.tapGlass();
		if (result === "not yet") return;
		if (this.glass !== undefined) {
			const { glass } = this;
			shineGlass(glass, true);
			this.later(0.8, () => shineGlass(glass, false));
		}
		if (result === "clash") {
			this.boards.get(toast.plan.bystander)!.clear();
			for (const guest of [honest, liar]) {
				this.tell(guest, false);
				this.people.get(guest)?.act(UPRIGHT);
			}
			scene.say(
				"Sal",
				"One corner, one hour, two different sounds! Who never heard what he says? It's on the wall.",
			);
			return;
		}
		this.tell(honest, false);
		this.rambleAt = scene.now() + RAMBLE_SECONDS;
		scene.say(COATS[honest], "Nothing wrong with that! I heard what I heard, and I'll say it all night!");
		scene.say("Sal", "Now they all talk at once. Tap it when another one gets to the same hour.");
	}

	public step(): void {
		super.step();
		const { toast, scene } = this;
		if (scene.now() < this.rambleAt || !toast.ramble()) return;
		this.rambleAt = scene.now() + RAMBLE_SECONDS;
		this.tell(toast.plan.liar, false);
		this.tell(toast.plan.bystander, false);
	}

	// ── Who made it up ─────────────────────────────────────────────────────

	private stop(guest: Guest): void {
		const { toast, scene } = this;
		if (!toast.name(guest)) return;
		const { liar, truth, hour, slip } = toast.plan;
		if (toast.phase === "done") {
			this.finish();
			this.people.get(guest)?.act(HANDS_UP);
			scene.say(COATS[guest], "So I was on the phone! What of it?");
			scene.say("Sal", "Corrected, signed and dated. That's enough for tonight, Boss.");
			return;
		}
		scene.say(COATS[guest], `But it's true! It was ${truth[hour].lower()}. Look at the wall!`);
		scene.say(COATS[liar], "What a lovely evening. I'll just thank the cook.");
		this.boards.get(liar)!.clear();
		this.escape(liar, leaveTable(liar), {
			line: `Everybody heard ${truth[hour].lower()} at ${HOURS[hour].lower()}!`,
			slip: `NO, ${slip}!`,
			end: "Still telling the same story! Corrected and signed. The door's right there, Boss.",
		});
	}

	protected finish(): void {
		this.toast.phase = "done";
		this.people.get("sal")?.act(UPRIGHT);
	}

	protected isDone(): boolean {
		return this.toast.phase === "done";
	}

	public task(): string {
		return toastTask(this.toast);
	}

	protected mainGoal(): Goal | undefined {
		const { toast } = this;
		if (toast.phase === "pass" && (toast.telling.size() >= 2 || toast.rambling))
			return { at: GLASS, label: "The glass" };
		return { at: { x: 0, z: -50 }, label: "The guests" };
	}
}
