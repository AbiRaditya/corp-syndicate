/**
 * Life at the pool hall between jobs. Everyone who is off duty has somewhere
 * to be, goes about it in their own way, and can be talked to. The Boss may
 * join in for a moment. None of it pays, and none of it waits.
 */

import { bossId, crewId, CrewService } from "server/services/CrewService";
import { Family, FamilyService } from "server/services/FamilyService";
import { Body, FighterService } from "server/services/FighterService";
import { Chore, HandsService } from "server/services/HandsService";
import { DistrictService } from "server/services/DistrictService";
import { Hall } from "server/services/home/Hall";
import { ToyBox } from "server/services/home/ToyBox";
import { aimCue, giveProp } from "server/world/HandProps";
import { distance, Point } from "shared/carry/carryRules";
import { findRecruit } from "shared/family/familyRules";
import { Recruit } from "shared/family/familyTypes";
import { farewellFor, finishFarewell, waitingFarewell } from "shared/family/home/farewell";
import { attempt, HANDS, Hidden, hide, WAYS } from "shared/family/home/games";
import { GestureId, writeGesture } from "shared/family/home/gestures";
import { HALL_SPOTS, Prop } from "shared/family/home/spots";
import { ToyAsk } from "shared/family/home/toyNews";
import { Flat, long, OUTER } from "shared/family/pool/physics";
import { wayAround } from "shared/family/pool/stance";
import { PLAIN } from "shared/family/pool/style";
import { HARDEST, PoolAsk, PoolEnd, PoolView } from "shared/family/pool/view";
import { answerTo, Conversation, talkTo } from "shared/family/home/talk";
import { RemoteName } from "shared/remotes";
import { Rng } from "shared/rng";
import { FighterAttribute } from "shared/tags";
import { Strike } from "shared/combat/weapons";
import { Spot } from "shared/world/districtLayout";
import { homeSite, SITES } from "shared/world/sites";
import { toWorld } from "shared/world/worldMap";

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
/** A table is long, and whoever plays walks around it. */
const WALKS_AT_MOST = 3;
const NEAR_ENOUGH = 0.9;
const LEFT_TABLE = 18;
const MOST_NAMES = 4;
/** What the Boss holds is put away again after this. */
const PUT_AWAY_AFTER = 1.6;

interface Asked {
	readonly about: Conversation["about"];
	readonly at: Point;
	/** Whose names are on the buttons. */
	readonly names?: ReadonlyArray<number>;
}

interface Riddle {
	readonly id: number;
	readonly hidden: Hidden;
}

export class HomeLifeService {
	private readonly halls = new Map<Family, Hall>();
	/** Everything in there that answers when somebody touches it. */
	private readonly toys = new Map<Family, ToyBox>();
	private readonly rng = new Rng(os.time() + 5);
	private readonly mourning = new Set<Family>();
	private readonly riddles = new Map<Family, Riddle>();
	/** What the Boss was asked to join in with, and where they stood. */
	private readonly asked = new Map<Family, Asked>();
	/** Where the Boss is playing pool. */
	private readonly tables = new Map<Family, Point>();
	/** The Boss on the way around the table. */
	private readonly walks = new Map<
		Family,
		{ route: Array<Vector3>; readonly faces: Vector3; readonly giveUpAt: number }
	>();
	private gestures = 0;

	constructor(
		private readonly fighters: FighterService,
		private readonly families: FamilyService,
		private readonly crew: CrewService,
		private readonly remotes: Map<RemoteName, RemoteEvent>,
		private readonly districts: DistrictService,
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
			hall = new Hall(family, this.fighters, this.crew, this.rng, Workspace, this.remotes);
			this.halls.set(family, hall);
			const block = this.districts.blockOf(family.home);
			const publish = () => this.families.publish(family);
			const { fighters, remotes, rng } = this;
			this.toys.set(family, new ToyBox(family, fighters, hall, remotes, rng, block, Workspace, publish));
		}
		hall.refresh();
	}

	/** Call it often. Nobody does much, and only while the Boss is at home. */
	public step(): void {
		for (const [family, hall] of this.halls) {
			if (!this.isAbout(family)) continue;
			this.noticeLeaving(family, hall);
			this.keepWalking(family);
			hall.step();
			this.toys.get(family)?.step();
		}
	}

	/** Walking away is an answer too. The question goes, and so does whoever was waiting for it. */
	private noticeLeaving(family: Family, hall: Hall): void {
		const now = hall.bossSpot();
		const slate = this.tables.get(family);
		if (slate !== undefined && hall.match() === undefined) this.tables.delete(family);
		else if (slate !== undefined && (now === undefined || distance(now, slate) > LEFT_TABLE)) hall.cut();
		const asked = this.asked.get(family);
		if (asked === undefined) return;
		if (now !== undefined && distance(now, asked.at) < WALKED_OFF) return;
		this.forget(family, hall);
		this.remotes.get(RemoteName.Talk)!.FireClient(family.player, undefined);
	}

	/** The question is off the table, whatever became of it. */
	private forget(family: Family, hall: Hall): void {
		this.asked.delete(family);
		this.hold(family, "none");
		if (this.riddles.delete(family)) hall.cut();
	}

	private hold(family: Family, prop: Prop): void {
		const boss = this.fighters.get(bossId(family.id));
		if (boss !== undefined) giveProp(boss.model, prop);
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
		this.toys.get(family)?.close();
		this.toys.delete(family);
		this.halls.get(family)?.close();
		this.halls.delete(family);
		this.riddles.delete(family);
		this.asked.delete(family);
		this.tables.delete(family);
		this.walks.delete(family);
	}

	// ── What the Boss can do here ──────────────────────────────────────────

	private choreFor(body: Body): Chore | undefined {
		const family = this.families.get(body.setup.owner);
		if (family === undefined || family.activity !== undefined || family.where !== "home") return undefined;
		if (body.setup.id !== bossId(family.id)) return undefined;
		const near = this.nearest(family, body);
		const gap = near?.gap ?? math.huge;
		const pastime = this.gameFor(family, gap);
		const busy = this.riddles.has(family) || this.tables.has(family);
		const toy = busy ? undefined : this.toys.get(family)?.choreFor(body, pastime?.far ?? gap);
		if (toy !== undefined) return toy;
		if (pastime !== undefined) return pastime.chore;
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
	private gameFor(family: Family, gap: number): { readonly chore: Chore; readonly far: number } | undefined {
		const hall = this.halls.get(family);
		const at = hall?.bossSpot();
		if (hall === undefined || at === undefined || this.riddles.has(family)) return undefined;
		let far = math.huge;
		const near = (kind: string) => {
			far = math.huge;
			for (const spot of HALL_SPOTS) if (spot.kind === kind) far = math.min(far, distance(spot, at));
			return far < math.min(AT_HAND, gap);
		};
		const chore = (key: string, label: string, done: () => void) => ({
			chore: { key, label, seconds: 0, done },
			far,
		});
		if (hall.match() !== undefined) return undefined;
		if (near("table")) return chore("pool", "Play pool", () => this.whoPlays(family, hall));
		if (near("darts")) return chore("darts", "Throw a dart", () => this.offerDart(family, hall));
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
	private ask(family: Family, hall: Hall, talk: Conversation, names?: ReadonlyArray<number>): void {
		const at = hall.bossSpot();
		if (at === undefined) return;
		this.asked.set(family, { about: talk.about, at, names });
		this.tell(family, talk);
	}

	/** The Boss turns to what it is about, and so does the player's camera. */
	private turnTo(family: Family, spot: Point): Vector3 {
		const { x, z } = toWorld(SITES[homeSite(family.home)], spot);
		const boss = this.fighters.get(bossId(family.id));
		if (boss !== undefined) {
			const { X, Y, Z } = boss.root.Position;
			if (math.abs(X - x) + math.abs(Z - z) > 0.5)
				boss.root.CFrame = CFrame.lookAt(boss.root.Position, new Vector3(x, Y, z));
		}
		return new Vector3(x, 4, z);
	}

	private offerDart(family: Family, hall: Hall): void {
		const witness = hall.nearest(LOOKS_ON_WITHIN);
		const line = witness !== undefined ? "Go on, Boss. Show us." : "Nobody's looking. Perfect.";
		const look = this.turnTo(family, { x: 83, z: -116.6 });
		this.hold(family, "dart");
		this.gesture(family, "aim dart", 20);
		this.ask(family, hall, {
			...{ id: witness?.id ?? 0, name: witness?.name ?? "Dartboard", line },
			...{ answers: WAYS, about: "throw" as const, look },
		});
	}

	private whoPlays(family: Family, hall: Hall): void {
		const people = hall.players(MOST_NAMES);
		if (people.size() === 0) {
			this.say(family, "Pool table", "Nobody is free for a game right now.");
			return;
		}
		const answers = people.map(({ name }) => name.split(" ")[0]);
		const names = people.map(({ id }) => id);
		const line = "Solids, stripes, and the 8 last. Who's playing?";
		this.ask(family, hall, { id: 0, name: "Pool table", line, answers, about: "pool" }, names);
	}

	private nextSong(family: Family, hall: Hall): void {
		hall.nextSong();
		this.gesture(family, "sway", 5);
	}

	private askIn(family: Family, hall: Hall, partner: Recruit): void {
		const riddle = hide(partner.trait, this.rng);
		hall.invite(partner.id, riddle.shown, () => {
			if (this.halls.get(family) !== hall) return;
			this.riddles.set(family, { id: partner.id, hidden: riddle.hidden });
			this.ask(family, hall, {
				...{ id: partner.id, name: partner.name, line: riddle.text },
				...{ answers: HANDS, about: "hand" as const, look: this.turnTo(family, hall.seatOf(partner.id)) },
			});
			// Whoever walks away has not answered, and that is fine.
			task.delay(45, () => {
				if (this.riddles.get(family)?.id === partner.id) this.riddles.delete(family);
			});
		});
	}

	/** What the Boss answered: a name, a way to throw, or a hand. Less than nothing is "another time". */
	public playAlong(family: Family, about: "pool" | "throw" | "hand", choice: number): void {
		const hall = this.halls.get(family);
		const asked = this.asked.get(family);
		if (hall === undefined || !this.isAbout(family) || asked?.about !== about) return;
		if (choice < 0) this.forget(family, hall);
		else if (about === "hand") this.guess(family, hall, choice);
		else if (about === "throw") this.throwDart(family, hall, choice);
		else {
			const id = asked.names?.[choice];
			if (id === undefined) return;
			this.asked.delete(family);
			const at = hall.bossSpot();
			const tell = (view: PoolView | PoolEnd) => {
				if (view.kind === "end") this.hold(family, "none");
				this.remotes.get(RemoteName.Pool)!.FireClient(family.player, view);
			};
			if (at === undefined || !hall.challenge(id, tell)) return;
			this.tables.set(family, at);
			this.hold(family, "cue");
			this.stepBack(family, hall);
		}
	}

	private throwDart(family: Family, hall: Hall, way: number): void {
		const result = attempt(way, this.rng);
		if (result === undefined) return;
		this.asked.delete(family);
		const witness = hall.nearest(LOOKS_ON_WITHIN);
		this.gesture(family, "throw", 0.8);
		task.delay(0.34, () => {
			const hand = this.fighters.get(bossId(family.id))?.model.FindFirstChild("RightHand");
			this.hold(family, "none");
			if (hand?.IsA("BasePart") === true && this.halls.get(family) === hall)
				hall.throwDart(hand.Position, result.hit);
		});
		task.delay(1, () => {
			if (family.gone) return;
			this.say(family, "Dartboard", result.text);
			if (witness !== undefined && this.halls.get(family) === hall) hall.comment(witness.id, result.good);
		});
	}

	/** The Boss waits beside the table, where the player can see them and they can see the game. */
	private stepBack(family: Family, hall: Hall): void {
		const match = hall.match();
		const middle = match?.middle();
		if (match === undefined || middle === undefined) return;
		const away = match.away();
		const boss = this.fighters.get(bossId(family.id));
		if (boss !== undefined) aimCue(boss.model, undefined);
		this.walkTo(family, middle, { x: away * (OUTER.x + 1.6), z: 3.4 });
	}

	/** Around the table, on their own two feet. */
	private walkTo(family: Family, middle: Vector3, to: Flat): void {
		const boss = this.fighters.get(bossId(family.id));
		if (boss === undefined) return;
		const { x, z } = this.fighters.pointOf(boss);
		const from = { x: x - middle.X, z: z - middle.Z };
		const inWorld = (at: Flat) => new Vector3(middle.X + at.x, boss.root.Position.Y, middle.Z + at.z);
		this.walks.set(family, {
			route: wayAround(from, to).map(inWorld),
			faces: middle,
			giveUpAt: os.clock() + WALKS_AT_MOST,
		});
	}

	private keepWalking(family: Family): void {
		const walk = this.walks.get(family);
		const boss = this.fighters.get(bossId(family.id));
		if (walk === undefined || boss === undefined) return;
		const { faces, giveUpAt, route } = walk;
		const flat = new Vector3(1, 0, 1);
		while (route.size() > 0 && route[0].sub(boss.root.Position).mul(flat).Magnitude < NEAR_ENOUGH) route.remove(0);
		if (route.size() > 0 && os.clock() < giveUpAt) {
			boss.humanoid.MoveTo(route[0]);
			return;
		}
		// There, or something is in the way. Either way they turn to the table.
		this.walks.delete(family);
		const at = this.fighters.pointOf(boss);
		boss.humanoid.MoveTo(boss.root.Position);
		this.fighters.place(boss.setup.id, at, 0, faces.sub(boss.root.Position).mul(flat).Unit);
	}

	/** Everything the player does at the table. Whether it counts is up to the game. */
	public atTable(family: Family, ask: PoolAsk): void {
		const hall = this.halls.get(family);
		const match = hall?.match();
		const boss = this.fighters.get(bossId(family.id));
		if (hall === undefined || match === undefined || boss === undefined || !this.isAbout(family)) return;
		if (ask.kind === "leave") hall.cut();
		else if (ask.kind === "wake") match.wakeUp();
		else if (ask.kind === "again") match.again(os.clock());
		else if (ask.kind === "aim") {
			const stand = match.standsFor(ask);
			if (stand !== undefined) this.walkTo(family, match.middle(), stand);
		} else {
			const stand = match.standsFor(ask);
			if (stand === undefined) return;
			this.walks.delete(family);
			const middle = match.middle();
			const { x, z } = ask.stroke;
			const ahead = new Vector3(x, 0, z).Unit;
			this.fighters.place(boss.setup.id, { x: middle.X + stand.x, z: middle.Z + stand.z }, 0, ahead);
			this.hold(family, "cue");
			const white = ask.from ?? match.white();
			const style = { ...PLAIN, drawn: 0.4 + math.min(1, long(ask.stroke) / HARDEST) * 0.8 };
			aimCue(boss.model, { middle, way: ahead, style, white: middle.add(new Vector3(white.x, 0, white.z)) });
			this.gesture(family, "shoot", PUT_AWAY_AFTER);
			match.shoot(ask);
			// Upright again once the ball is on its way, and with their eyes on the table.
			task.delay(PUT_AWAY_AFTER, () => this.stepBack(family, hall));
		}
	}

	private guess(family: Family, hall: Hall, choice: number): void {
		const riddle = this.riddles.get(family);
		if (riddle === undefined || HANDS[choice] === undefined) return;
		this.riddles.delete(family);
		this.asked.delete(family);
		const right = choice === riddle.hidden;
		if (!hall.reveal(riddle.id, riddle.hidden, right)) return;
		const where = HANDS[riddle.hidden].lower();
		const truth = riddle.hidden === 2 ? "Nothing in either hand." : `It was the one on the ${where}.`;
		this.say(family, right ? "You got it" : "Not this time", truth);
	}

	/** Something a player does with the thing in front of them: a key of the piano, or getting up from it. */
	public atToy(family: Family, body: Body, ask: ToyAsk): void {
		if (this.isAbout(family)) this.toys.get(family)?.ask(body, ask);
	}

	/** A Boss has struck at something. At home that can only be a bag. */
	public struck(family: Family, body: Body, strike: Strike): void {
		if (this.isAbout(family)) this.toys.get(family)?.struck(body, strike);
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
