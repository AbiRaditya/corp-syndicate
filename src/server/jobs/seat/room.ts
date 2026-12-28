/** What all three evenings share: the dining room, the people at the table, the boards over their heads and the kitchen hatch. */

import { buildPlace } from "server/jobs/scenery";
import { Goal, Scenario, Scene } from "server/jobs/scene";
import { Actor, Look } from "server/jobs/tuesday/actor";
import { BodyPose, HANDS_UP, SEATED, SHOUT, UPRIGHT } from "server/jobs/tuesday/poses";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { buildSign } from "server/world/WorldBuilder";
import {
	hatchBoard,
	HATCH_REACH,
	HATCH_SLOTS,
	hatchSpot,
	Place,
	ROOM_BLOCKS,
	ROOM_DOOR,
	ROOM_FACING,
	ROOM_PAINTS,
	ROOM_START,
	ROOM_TRIM,
	ROOM_UNSEEN,
} from "shared/jobs/seatLayout";
import { Hatch, HATCH_LABELS, planHatch } from "shared/jobs/seatRules";
import { Block, Spot } from "shared/world/districtLayout";
import { Piece } from "shared/world/dressingLayout";
import { distance } from "shared/carry/carryRules";

const SOUTH = new Vector3(0, 0, 1);
const WALK = 13;
const WHITES = Color3.fromRGB(238, 236, 228);
export const LOOKS = {
	sal: { name: "Sal", jacket: Color3.fromRGB(120, 168, 160), hat: Color3.fromRGB(240, 236, 224), pockets: false },
	waiter: { name: "Waiter", jacket: Color3.fromRGB(40, 40, 46), hat: Color3.fromRGB(232, 224, 204), pockets: false },
	blue: { name: "Blue coat", jacket: Color3.fromRGB(56, 92, 170), hat: Color3.fromRGB(40, 62, 116), pockets: false },
	cream: {
		name: "Cream coat",
		jacket: Color3.fromRGB(228, 208, 160),
		hat: Color3.fromRGB(198, 176, 128),
		pockets: false,
	},
	red: { name: "Red coat", jacket: Color3.fromRGB(184, 54, 48), hat: Color3.fromRGB(120, 36, 34), pockets: false },
	collector: {
		name: "The collector",
		jacket: Color3.fromRGB(92, 96, 108),
		hat: Color3.fromRGB(70, 74, 84),
		pockets: false,
	},
} satisfies Record<string, Look>;
export type Person = keyof typeof LOOKS;

/** Both hands on the table is how everyone here sits, until they want something. */
export const WAVE: BodyPose = { ...SEATED, RightUpperArm: [0, 0, 160], RightLowerArm: [0, 0, 15] };
export const TALK: BodyPose = { ...SEATED, RightUpperArm: [80, 0, 0], RightLowerArm: [40, 0, 0] };

const YELLOW = Color3.fromRGB(255, 226, 170);
const GOOD = Color3.fromRGB(150, 240, 160);
const DIM = Color3.fromRGB(150, 140, 120);

/** A board with a few words on it. It can be told something else later. */
export class Board {
	private label: TextLabel | undefined;

	constructor(
		private readonly at: Vector3,
		private readonly width: number,
		private readonly parent: Instance,
	) {}

	public write(text: string, mood: "plain" | "good" | "dim" = "plain"): void {
		this.label ??= buildSign(text, this.at, SOUTH, this.width, this.parent);
		this.label.Text = text;
		this.label.TextColor3 = mood === "good" ? GOOD : mood === "dim" ? DIM : YELLOW;
	}

	public clear(): void {
		this.label?.Parent?.Parent?.Destroy();
		this.label = undefined;
	}
}

export abstract class SeatJob implements Scenario {
	public readonly start: Spot = ROOM_START;
	public readonly facing: Spot = ROOM_FACING;
	public readonly leave: string = "Walk Sal out";
	public readonly peaceful = true;
	protected level: Folder | undefined;
	protected readonly people = new Map<Person, Actor>();
	private readonly cooks = new Array<Actor>();
	private readonly replies = new Array<Board>();
	private readonly hatch: Hatch;
	/** The line Sal repeats, and what the voice can't help answering. */
	private bait: { readonly line: string; readonly slip: string; readonly end: string } | undefined;
	/** Everyone at the hatch has answered. */
	private answered = false;
	private due = new Array<{ readonly at: number; readonly run: () => void }>();

	constructor(protected readonly scene: Scene) {
		this.hatch = new Hatch(planHatch(scene.rng));
	}

	/** Furniture that only this evening needs. */
	protected abstract readonly solids: ReadonlyArray<Block>;
	protected abstract readonly trim: ReadonlyArray<Piece>;
	protected abstract furnish(level: Folder): void;
	public abstract begin(): void;
	public abstract task(): string;
	/** The right name has been said, here or at the hatch. */
	protected abstract isDone(): boolean;
	protected abstract finish(): void;
	protected abstract mainChore(boss: Body, here: Spot): Chore | undefined;
	protected abstract mainGoal(): Goal | undefined;

	public build(): Instance {
		const { scene } = this;
		const map = {
			name: "DiningRoom",
			blocks: [...ROOM_BLOCKS, ...this.solids],
			paints: ROOM_PAINTS,
			unseen: ROOM_UNSEEN,
			pieces: [...ROOM_TRIM, ...this.trim],
		};
		this.level = buildPlace(map, scene.placement);
		this.furnish(this.level);
		return this.level;
	}

	protected seat(who: Person, { at, facing }: Place, seated = true): Actor {
		const actor = new Actor(this.scene, LOOKS[who], this.level!, at, facing);
		actor.act(seated ? SEATED : UPRIGHT, seated);
		this.people.set(who, actor);
		return actor;
	}

	protected board(at: Vector3, width: number): Board {
		return new Board(this.scene.place({ x: at.X, z: at.Z }, at.Y), width, this.level!);
	}

	protected later(seconds: number, run: () => void): void {
		this.due.push({ at: this.scene.now() + seconds, run });
	}

	protected nearest<T extends defined>(
		here: Spot,
		spots: ReadonlyArray<readonly [T, Spot]>,
		reach: number,
	): T | undefined {
		let best: T | undefined;
		let gap = reach;
		for (const [what, at] of spots) {
			const away = distance(here, at);
			if (away > gap) continue;
			best = what;
			gap = away;
		}
		return best;
	}

	public step(): void {
		const now = this.scene.now();
		const ready = this.due.filter((each) => each.at <= now);
		if (ready.size() > 0) {
			this.due = this.due.filter((each) => each.at > now);
			for (const each of ready) each.run();
		}
		for (const [, actor] of this.people) actor.step();
		for (const cook of this.cooks) cook.step();
	}

	// ── The kitchen hatch ──────────────────────────────────────────────────

	/** The one who should have been named goes to hide among the cooks. Nobody chases him: Sal baits him instead. */
	protected escape(
		who: Person,
		route: ReadonlyArray<Spot>,
		bait: { readonly line: string; readonly slip: string; readonly end: string },
		news = "Wrong man! Listen at the kitchen hatch",
	): void {
		const { scene } = this;
		this.bait = bait;
		scene.tell(news);
		const actor = this.people.get(who);
		actor?.walk(
			route.map(({ x, z }) => new Vector3(x, 0, z)),
			WALK,
			() => {
				actor.vanish();
				this.people.delete(who);
			},
		);
		// They all come up to the hatch together, or the last one to arrive would give himself away.
		for (const at of HATCH_SLOTS) {
			const look: Look = { name: "Cook", jacket: WHITES, hat: WHITES, pockets: false };
			this.cooks.push(new Actor(scene, look, this.level!, at, { x: 0, z: 1 }));
		}
		HATCH_SLOTS.forEach((_, slot) => this.replies.push(this.board(hatchBoard(slot), 7.4)));
		this.later(2.5, () => this.ask());
	}

	private ask(): void {
		const { scene, bait, hatch } = this;
		if (bait === undefined || hatch.caught) return;
		scene.say("Sal, loudly", bait.line);
		this.later(1.2, () => {
			const heard = HATCH_SLOTS.map((_, slot) => hatch.reply(slot, bait.slip));
			heard.forEach((words, slot) => {
				this.replies[slot].write(words);
				this.cooks[slot].act(SHOUT);
			});
			scene.say("From the kitchen", `Left: ${heard[0]} Middle: ${heard[1]} Right: ${heard[2]}`);
			this.answered = true;
		});
	}

	private hatchChore(here: Spot): Chore | undefined {
		if (!this.answered || this.hatch.caught) return undefined;
		const spots = HATCH_SLOTS.map((_, slot) => [slot, hatchSpot(slot)] as const);
		const slot = this.nearest(here, spots, HATCH_REACH);
		if (slot === undefined) return undefined;
		return { key: `hatch ${slot}`, label: HATCH_LABELS[slot], seconds: 0.4, done: () => this.point(slot) };
	}

	private point(slot: number): void {
		const { scene, hatch, bait } = this;
		if (!this.answered || bait === undefined) return;
		if (hatch.point(slot)) {
			this.replies.forEach((board, i) => {
				if (i === slot) board.write("THAT'S HIM", "good");
				else board.clear();
			});
			this.cooks[slot].act(HANDS_UP);
			this.finish();
			scene.say("Sal", bait.end);
			return;
		}
		this.answered = false;
		for (const board of this.replies) board.write("...", "dim");
		for (const cook of this.cooks) cook.act(UPRIGHT);
		scene.say("Cook", "Me? I only do the potatoes!");
		scene.say("Sal", "They've changed places. I'll say it again.");
		this.later(2, () => this.ask());
	}

	// ── What every evening answers the same way ────────────────────────────

	public choreFor(boss: Body, here: Spot): Chore | undefined {
		if (this.isDone()) return undefined;
		return this.bait !== undefined ? this.hatchChore(here) : this.mainChore(boss, here);
	}

	public exit(): Spot {
		return ROOM_DOOR;
	}

	public units(): number {
		return this.isDone() ? 1 : 0;
	}

	public goal(): Goal | undefined {
		if (this.isDone()) return { at: ROOM_DOOR, label: "Way out" };
		return this.bait !== undefined ? { at: hatchSpot(1), label: "Kitchen hatch" } : this.mainGoal();
	}
}
