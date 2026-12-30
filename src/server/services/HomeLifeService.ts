/**
 * Life at the pool hall between jobs. Everyone who is off duty has somewhere
 * to be, goes about it in their own way, and can be talked to. The Boss may
 * join in for a moment. None of it pays, and none of it waits.
 */

import { bossId, crewId, CrewService } from "server/services/CrewService";
import { Family, FamilyService } from "server/services/FamilyService";
import { Body, FighterService } from "server/services/FighterService";
import { Chore, HandsService } from "server/services/HandsService";
import { Hall } from "server/services/home/Hall";
import { distance, Point } from "shared/carry/carryRules";
import { findRecruit } from "shared/family/familyRules";
import { Recruit } from "shared/family/familyTypes";
import { farewellFor, finishFarewell, waitingFarewell } from "shared/family/home/farewell";
import { attempt, HANDS, Hidden, hide, TryId, WAYS } from "shared/family/home/games";
import { GestureId, writeGesture } from "shared/family/home/gestures";
import { HALL_SPOTS } from "shared/family/home/spots";
import { answerTo, Conversation, talkTo } from "shared/family/home/talk";
import { RemoteName } from "shared/remotes";
import { Rng } from "shared/rng";
import { FighterAttribute } from "shared/tags";
import { Spot } from "shared/world/districtLayout";

const Workspace = game.GetService("Workspace");
const REACH = 7;
/** Something in the hall is only meant when the Boss is right in front of it. */
const AT_HAND = 3.2;
/** Let them look round first. */
const FAREWELL_AFTER = 3;
const TALKS_FOR = 9;
/** Somebody this near has an opinion about it. */
const LOOKS_ON_WITHIN = 24;
/** This far from where they were asked, the Boss has walked away. */
const WALKED_OFF = 6;

interface Asked {
	readonly about: Conversation["about"];
	readonly at: Point;
}

interface Riddle {
	readonly id: number;
	readonly hidden: Hidden;
}

export class HomeLifeService {
	private readonly halls = new Map<Family, Hall>();
	private readonly rng = new Rng(os.time() + 5);
	private readonly mourning = new Set<Family>();
	private readonly riddles = new Map<Family, Riddle>();
	/** What the Boss was asked to join in with, and where they stood. */
	private readonly asked = new Map<Family, Asked>();
	private gestures = 0;

	constructor(
		private readonly fighters: FighterService,
		private readonly families: FamilyService,
		private readonly crew: CrewService,
		private readonly remotes: Map<RemoteName, RemoteEvent>,
		hands: HandsService,
	) {
		hands.offer((body) => this.choreFor(body));
	}

	private isAbout(family: Family): boolean {
		return family.where === "home" && !family.gone && family.activity === undefined;
	}

	/** Put everyone who is off duty where they belong, or clear the room when the family is out. */
	public refresh(family: Family): void {
		if (!this.isAbout(family)) {
			this.close(family);
			return;
		}
		this.sayGoodbye(family);
		let hall = this.halls.get(family);
		if (hall === undefined) {
			hall = new Hall(family, this.fighters, this.crew, this.rng, Workspace);
			this.halls.set(family, hall);
		}
		hall.refresh();
	}

	/** Call it often. Nobody does much, and only while the Boss is at home. */
	public step(): void {
		for (const [family, hall] of this.halls) {
			if (!this.isAbout(family)) continue;
			this.noticeLeaving(family, hall);
			hall.step();
		}
	}

	/** Walking away is an answer too. The question goes, and so does whoever was waiting for it. */
	private noticeLeaving(family: Family, hall: Hall): void {
		const asked = this.asked.get(family);
		if (asked === undefined) return;
		const now = hall.bossSpot();
		if (now !== undefined && distance(now, asked.at) < WALKED_OFF) return;
		this.asked.delete(family);
		if (this.riddles.delete(family)) hall.cut();
		this.remotes.get(RemoteName.Talk)!.FireClient(family.player, undefined);
	}

	/** On the first visit after someone is gone for good. */
	private sayGoodbye(family: Family): void {
		const grave = waitingFarewell(family.state);
		if (grave === undefined || this.mourning.has(family)) return;
		this.mourning.add(family);
		task.delay(FAREWELL_AFTER, () => {
			this.mourning.delete(family);
			if (family.gone || family.activity !== undefined || family.where !== "home") return;
			if (waitingFarewell(family.state) !== grave) return;
			const { name, line, answers, speaker } = farewellFor(family.state, grave);
			const talk: Conversation = { id: speaker ?? 0, name, line, answers, about: "farewell" };
			this.tell(family, talk);
		});
	}

	/** Everybody back to work, or out of sight. */
	public close(family: Family): void {
		this.halls.get(family)?.close();
		this.halls.delete(family);
		this.riddles.delete(family);
		this.asked.delete(family);
	}

	// ── What the Boss can do here ──────────────────────────────────────────

	private choreFor(body: Body): Chore | undefined {
		const family = this.families.get(body.setup.owner);
		if (family === undefined || family.activity !== undefined || family.where !== "home") return undefined;
		if (body.setup.id !== bossId(family.id)) return undefined;
		const near = this.nearest(family, body);
		const gap = near?.gap ?? math.huge;
		const pastime = this.gameFor(family, gap);
		if (pastime !== undefined) return pastime;
		if (near === undefined) return undefined;
		const { id, name } = near.recruit;
		return {
			key: `talk ${id}`,
			label: `Talk to ${name.split(" ")[0]}`,
			seconds: 0,
			done: () => this.talk(family, id),
		};
	}

	/** Something to join in with, unless somebody stands even closer. */
	private gameFor(family: Family, gap: number): Chore | undefined {
		const hall = this.halls.get(family);
		const at = hall?.bossSpot();
		if (hall === undefined || at === undefined || this.riddles.has(family)) return undefined;
		const near = (kind: string) =>
			HALL_SPOTS.some((spot) => spot.kind === kind && distance(spot, at) < math.min(AT_HAND, gap));
		const chore = (key: string, label: string, done: () => void): Chore => ({ key, label, seconds: 0, done });
		if (near("table")) return chore("pool", "Take a shot", () => this.offerTry(family, hall, "shot"));
		if (near("darts")) return chore("darts", "Throw a dart", () => this.offerTry(family, hall, "throw"));
		if (near("jukebox")) return chore("jukebox", "Next song", () => this.nextSong(family, hall));
		if (!near("game")) return undefined;
		const partner = hall.nearest(math.huge);
		if (partner === undefined) return undefined;
		return chore("hand", 'Play "Which hand?"', () => this.askIn(family, hall, partner));
	}

	private tell(family: Family, talk: Conversation): void {
		this.remotes.get(RemoteName.Talk)!.FireClient(family.player, talk);
	}

	/** The Boss's own hands, for everybody to see. */
	private gesture(family: Family, gesture: GestureId, seconds: number): void {
		const boss = this.fighters.get(bossId(family.id));
		if (boss === undefined) return;
		this.gestures += 1;
		const value = writeGesture(gesture, this.gestures);
		boss.record.SetAttribute(FighterAttribute.Mood, value);
		task.delay(seconds, () => {
			if (boss.record.GetAttribute(FighterAttribute.Mood) === value)
				boss.record.SetAttribute(FighterAttribute.Mood, undefined);
		});
	}

	/** Ask the Boss to join in. It holds for as long as they stay. */
	private ask(family: Family, hall: Hall, talk: Conversation): void {
		const at = hall.bossSpot();
		if (at === undefined) return;
		this.asked.set(family, { about: talk.about, at });
		this.tell(family, talk);
	}

	private offerTry(family: Family, hall: Hall, about: TryId): void {
		const witness = hall.nearest(LOOKS_ON_WITHIN);
		const place = about === "shot" ? "Pool table" : "Dartboard";
		const line = witness !== undefined ? "Go on, Boss. Show us." : "Nobody's looking. Perfect.";
		this.gesture(family, about === "shot" ? "line up" : "aim dart", 6);
		this.ask(family, hall, {
			...{ id: witness?.id ?? 0, name: witness?.name ?? place, line },
			...{ answers: WAYS[about], about },
		});
	}

	private nextSong(family: Family, hall: Hall): void {
		hall.nextSong();
		this.gesture(family, "sway", 5);
	}

	private askIn(family: Family, hall: Hall, partner: Recruit): void {
		const riddle = hide(partner.trait, this.rng);
		hall.invite(partner.id, () => {
			if (this.halls.get(family) !== hall) return;
			this.riddles.set(family, { id: partner.id, hidden: riddle.hidden });
			this.ask(family, hall, {
				...{ id: partner.id, name: partner.name, line: riddle.text },
				...{ answers: HANDS, about: "hand" as const },
			});
			// Whoever walks away has not answered, and that is fine.
			task.delay(45, () => {
				if (this.riddles.get(family)?.id === partner.id) this.riddles.delete(family);
			});
		});
	}

	/** What came of a shot, a throw or a guess. */
	public playAlong(family: Family, about: TryId | "hand", choice: number): void {
		const hall = this.halls.get(family);
		if (hall === undefined || !this.isAbout(family) || this.asked.get(family)?.about !== about) return;
		if (about === "hand") {
			this.guess(family, hall, choice);
			return;
		}
		const result = attempt(about, choice, this.rng);
		if (result === undefined) return;
		this.asked.delete(family);
		const witness = hall.nearest(LOOKS_ON_WITHIN);
		this.gesture(family, about === "shot" ? "shoot" : "throw", 0.8);
		task.delay(0.8, () => {
			if (family.gone) return;
			this.say(family, about === "shot" ? "Pool table" : "Dartboard", result.text);
			if (witness !== undefined && this.halls.get(family) === hall) hall.comment(witness.id, result.good);
		});
	}

	private guess(family: Family, hall: Hall, choice: number): void {
		const riddle = this.riddles.get(family);
		if (riddle === undefined || HANDS[choice] === undefined) return;
		this.riddles.delete(family);
		this.asked.delete(family);
		const right = choice === riddle.hidden;
		if (!hall.reveal(riddle.id, right)) return;
		const where = HANDS[riddle.hidden].lower();
		const truth = riddle.hidden === 2 ? "Nothing in either hand." : `It was in the ${where} hand.`;
		this.say(family, right ? "You got it" : "Not this time", truth);
	}

	// ── Talking ────────────────────────────────────────────────────────────

	private nearest(family: Family, body: Body): { readonly recruit: Recruit; readonly gap: number } | undefined {
		const here = this.fighters.pointOf(body);
		let best: Recruit | undefined;
		let gap = REACH;
		const look = (id: number, at: Spot | Point) => {
			const far = distance(here, at);
			if (far >= gap) return;
			best = findRecruit(family.state, id);
			gap = far;
		};
		for (const [id, at] of this.halls.get(family)?.residents() ?? []) look(id, at);
		for (const [slot, id] of family.seats) {
			const other = this.fighters.get(crewId(family.id, slot));
			if (other !== undefined && other.site === body.site) look(id, this.fighters.pointOf(other));
		}
		return best !== undefined ? { recruit: best, gap } : undefined;
	}

	public talk(family: Family, id: number): void {
		const recruit = findRecruit(family.state, id);
		if (recruit === undefined || family.gone) return;
		const said = talkTo(family.state, recruit, this.rng);
		if (said === undefined) return;
		// They stop for it, and look the Boss in the face.
		this.halls.get(family)?.listen(id, TALKS_FOR);
		if (said.answers.size() > 0) this.tell(family, said);
		else this.say(family, said.name, said.line);
	}

	/** Say it back to them. Whatever is decided is kept once, and pays the same as any other answer. */
	public answer(family: Family, id: number, about: Conversation["about"], choice: number): void {
		const now = Workspace.GetServerTimeNow();
		const recruit = findRecruit(family.state, id);
		if (about === "farewell") {
			const grave = waitingFarewell(family.state);
			if (grave !== undefined) this.say(family, recruit?.name ?? "You", finishFarewell(family.state, grave, now));
		} else {
			const reply = recruit !== undefined ? answerTo(family.state, recruit, about, choice, now) : undefined;
			if (recruit === undefined || reply === undefined) return;
			this.say(family, recruit.name, reply);
		}
		this.families.showDistrict(family);
		this.families.publish(family);
	}

	private say(family: Family, who: string, line: string): void {
		this.remotes.get(RemoteName.Caption)!.FireClient(family.player, who, line);
	}
}
