/**
 * Life at the pool hall between jobs. Everyone who is off duty has somewhere
 * to be, goes about it in their own way, and can be talked to. None of it pays,
 * and none of it waits.
 */

import { bossId, crewId, CrewService } from "server/services/CrewService";
import { Family, FamilyService, FIELD_SLOTS } from "server/services/FamilyService";
import { Body, FighterService } from "server/services/FighterService";
import { Chore, HandsService } from "server/services/HandsService";
import { Resident } from "server/services/home/Resident";
import { distance, Point } from "shared/carry/carryRules";
import { findRecruit } from "shared/family/familyRules";
import { Recruit } from "shared/family/familyTypes";
import { bondOf, closenessOf } from "shared/family/home/bonds";
import { farewellFor, finishFarewell, waitingFarewell } from "shared/family/home/farewell";
import { Guest, isDrawnAway, isInHall, nextPastime, Pastime, Room } from "shared/family/home/freeTime";
import { Activity, ENTRANCE, whoIsAbout } from "shared/family/home/spots";
import { answerTo, Conversation, talkTo } from "shared/family/home/talk";
import { PARTS } from "shared/family/wardrobe/outfit";
import { RemoteName } from "shared/remotes";
import { Rng } from "shared/rng";
import { Spot } from "shared/world/districtLayout";
import { homeSite, SITES } from "shared/world/sites";
import { toLocal, toWorld } from "shared/world/worldMap";

const Workspace = game.GetService("Workspace");
const REACH = 7;
/** Let them look round first. */
const FAREWELL_AFTER = 3;
/** How often anybody looks up from what they are doing. */
const LOOK_SECONDS = 0.2;
/** The Boss has to stand still this long before anyone comes over. */
const STANDS_STILL = 1.2;
const TALKS_FOR = 9;
/** With nowhere to go they try again after this. */
const TRIES_AGAIN = 5;
const FRIGHTS: ReadonlyArray<string> = ["Aah!", "Not funny!", "My heart!", "Every time!"];
const SURPRISED: ReadonlyArray<string> = ["Eep! Oh. It's you.", "Don't sneak up on me!", "I wasn't doing anything!"];

/** Somebody who is at home. One of those who come along has a body of their own, which fights too. */
interface Person {
	readonly recruit: Recruit;
	/** What they look like and whether they are free. When that changes they start again. */
	readonly key: string;
	readonly resident?: Resident;
	readonly fighterId?: string;
	readonly busy: boolean;
	pastime: Pastime;
	/** When they get up, or nothing while they are on their way. */
	stopsAt: number | undefined;
}

interface Household {
	readonly folder: Folder;
	readonly people: Map<number, Person>;
	bossAt: Point | undefined;
	bossSince: number;
	/** Whether the Boss was in the hall when anybody last looked. */
	bossIn: boolean;
	lookAt: number;
}

function stay({ x, z, facing, id, prop, seated }: Activity): Pastime {
	return { at: { x, z }, facing, spot: id, prop, seated, stays: math.huge };
}

function keyOf(recruit: Recruit, at: Activity | undefined): string {
	return `${at?.id ?? "free"}:${recruit.trait}:${PARTS.map((part) => recruit.wardrobe.home[part]).join(",")}`;
}

export class HomeLifeService {
	private readonly homes = new Map<Family, Household>();
	private readonly rng = new Rng(os.time() + 5);
	private readonly mourning = new Set<Family>();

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
		let home = this.homes.get(family);
		if (home === undefined) {
			const folder = new Instance("Folder");
			// Two families can both have a Lou.
			folder.Name = `Residents ${family.id}`;
			folder.Parent = Workspace;
			home = {
				folder,
				people: new Map<number, Person>(),
				bossAt: undefined,
				bossSince: os.clock(),
				bossIn: false,
				lookAt: 0,
			};
			this.homes.set(family, home);
		}
		const wanted = new Map<number, string>();
		for (const { recruit, at } of whoIsAbout(family.state)) wanted.set(recruit.id, keyOf(recruit, at));
		for (const [id, { key, resident }] of home.people) {
			if (resident === undefined || wanted.get(id) === key) continue;
			resident.leave();
			home.people.delete(id);
		}
		for (const { recruit, at } of whoIsAbout(family.state))
			if (!home.people.has(recruit.id)) this.moveIn(family, home, recruit, at);
	}

	private moveIn(family: Family, home: Household, recruit: Recruit, at: Activity | undefined): void {
		const guest = this.guestFor(family, recruit, { at: ENTRANCE, facing: 90, sits: true });
		const pastime = at !== undefined ? stay(at) : nextPastime(guest, this.roomOf(family, home), this.rng);
		if (pastime === undefined) return;
		const resident = new Resident(
			recruit,
			home.folder,
			(spot) => toWorld(SITES[homeSite(family.home)], spot),
			pastime,
		);
		// Whoever has just arrived does not all get up at the same moment.
		const stopsAt = os.clock() + pastime.stays * (0.4 + this.rng.nextNumber() * 0.6);
		home.people.set(recruit.id, {
			recruit,
			key: keyOf(recruit, at),
			resident,
			busy: at !== undefined,
			pastime,
			stopsAt,
		});
	}

	// ── What everybody is up to ────────────────────────────────────────────

	/** Call it often. Nobody does much, and only while the Boss is at home. */
	public step(): void {
		const now = os.clock();
		for (const [family, home] of this.homes) {
			for (const [, { resident }] of home.people) resident?.walk();
			if (now < home.lookAt) continue;
			home.lookAt = now + LOOK_SECONDS;
			if (!this.isAbout(family)) continue;
			this.callIn(family, home, now);
			this.watchBoss(family, home, now);
			const room = this.roomOf(family, home);
			for (const [, person] of home.people) {
				if (person.busy) continue;
				if (person.stopsAt === undefined) {
					this.checkArrival(family, home, person, now);
					continue;
				}
				const guest = room.guests.find((each) => each.id === person.recruit.id);
				if (guest === undefined) continue;
				if (now < person.stopsAt && !isDrawnAway(guest, room, person.pastime.at)) continue;
				const pastime = nextPastime(guest, room, this.rng);
				if (pastime === undefined) person.stopsAt = now + TRIES_AGAIN;
				else this.send(family, home, person, pastime);
				// One at a time, or two of them would head for the same place.
				break;
			}
		}
	}

	/** The two who come along are off duty too, until there is something to do. */
	private callIn(family: Family, home: Household, now: number): void {
		const here = new Set<number>();
		for (const slot of FIELD_SLOTS) {
			const id = family.seats.get(slot);
			const fighterId = crewId(family.id, slot);
			const body = this.fighters.get(fighterId);
			const recruit = id !== undefined ? findRecruit(family.state, id) : undefined;
			if (recruit === undefined || body === undefined || !this.crew.isFree(fighterId)) continue;
			here.add(recruit.id);
			if (home.people.get(recruit.id)?.fighterId === fighterId) continue;
			home.people.get(recruit.id)?.resident?.leave();
			const at = toLocal(SITES[homeSite(family.home)], this.fighters.pointOf(body));
			const pastime: Pastime = { at, facing: 90, prop: "none", stays: 0 };
			// A moment beside the Boss first, as people do when they come in.
			const stopsAt = now + 1 + slot;
			home.people.set(recruit.id, { recruit, key: "field", fighterId, busy: false, pastime, stopsAt });
		}
		for (const [id, { fighterId }] of home.people)
			if (fighterId !== undefined && !here.has(id)) home.people.delete(id);
	}

	private watchBoss(family: Family, home: Household, now: number): void {
		const at = this.bossSpot(family);
		if (at === undefined || home.bossAt === undefined || distance(at, home.bossAt) > 1.5) {
			home.bossAt = at;
			home.bossSince = now;
		}
		const inside = at !== undefined && isInHall(at);
		const arrives = inside && !home.bossIn;
		home.bossIn = inside;
		if (!arrives) return;
		for (const [, person] of home.people) {
			if (person.busy || person.stopsAt === undefined) continue;
			if (person.recruit.trait === "scaredy") this.startle(person, SURPRISED);
			else if (person.recruit.trait === "cautious") this.lookAt(family, person, at);
		}
	}

	private bossSpot(family: Family): Point | undefined {
		const boss = this.fighters.get(bossId(family.id));
		if (boss === undefined || boss.site !== homeSite(family.home) || boss.root.Position.Y > 15) return undefined;
		return toLocal(SITES[boss.site], this.fighters.pointOf(boss));
	}

	private roomOf(family: Family, home: Household): Room {
		const guests = new Array<Guest>();
		for (const [, { recruit, pastime, busy, fighterId }] of home.people) {
			const { at, facing, spot } = pastime;
			guests.push(this.guestFor(family, recruit, { at, facing, spot, busy, sits: fighterId === undefined }));
		}
		const { bossAt } = home;
		const standing = os.clock() - home.bossSince >= STANDS_STILL;
		return { guests, boss: bossAt !== undefined ? { at: bossAt, standing } : undefined };
	}

	private guestFor(
		{ state }: Family,
		recruit: Recruit,
		rest: Omit<Guest, "id" | "trait" | "friends" | "quarrels">,
	): Guest {
		const friends = new Array<number>();
		const quarrels = new Array<number>();
		for (const { id } of state.recruits) {
			if (id === recruit.id) continue;
			const bond = bondOf(state, recruit.id, id);
			if (bond?.quarrel !== undefined) quarrels.push(id);
			else if (closenessOf(bond) === "partners") friends.push(id);
		}
		return { id: recruit.id, trait: recruit.trait, friends, quarrels, ...rest };
	}

	private send(family: Family, home: Household, person: Person, pastime: Pastime): void {
		person.pastime = pastime;
		person.stopsAt = undefined;
		const { resident, fighterId } = person;
		resident?.go(pastime, () => this.arrive(family, home, person));
		if (fighterId === undefined) return;
		const at = toWorld(SITES[homeSite(family.home)], pastime.at);
		this.crew.relax(fighterId, { at, facing: pastime.facing, mood: pastime.mood, sneaks: pastime.sneaks === true });
	}

	/** Those with a body of their own say when they are there. The others are asked. */
	private checkArrival(family: Family, home: Household, person: Person, now: number): void {
		const { fighterId } = person;
		if (fighterId === undefined) return;
		if (this.crew.hasSettled(fighterId)) this.arrive(family, home, person);
		else if (!this.crew.isRelaxing(fighterId)) person.stopsAt = now + TRIES_AGAIN;
	}

	private arrive(family: Family, home: Household, person: Person): void {
		const { pastime } = person;
		person.stopsAt = os.clock() + pastime.stays;
		if (pastime.line !== undefined) this.speak(person, pastime.line);
		const victim = pastime.startles !== undefined ? home.people.get(pastime.startles) : undefined;
		if (victim === undefined || victim.stopsAt === undefined) return;
		task.delay(0.35, () => {
			if (this.homes.get(family) === home) this.startle(victim, FRIGHTS);
		});
	}

	private speak({ resident, fighterId }: Person, line: string): void {
		resident?.say(line);
		if (fighterId !== undefined) this.crew.speak(fighterId, line);
	}

	private startle({ resident, fighterId }: Person, lines: ReadonlyArray<string>): void {
		const line = lines[this.rng.nextInteger(0, lines.size() - 1)];
		resident?.jump(line);
		if (fighterId !== undefined) this.crew.speak(fighterId, line, "startled");
	}

	private lookAt(family: Family, { resident, fighterId }: Person, at: Point): void {
		const there = toWorld(SITES[homeSite(family.home)], at);
		resident?.turnTo(there);
		if (fighterId !== undefined) this.crew.turnTo(fighterId, there);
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
			this.remotes.get(RemoteName.Talk)!.FireClient(family.player, talk);
		});
	}

	/** Everybody back to work, or out of sight. */
	public close(family: Family): void {
		const home = this.homes.get(family);
		if (home === undefined) return;
		this.homes.delete(family);
		for (const [, { resident, fighterId }] of home.people) {
			resident?.leave();
			if (fighterId !== undefined) this.crew.wake(fighterId);
		}
		home.folder.Destroy();
	}

	// ── Talking ────────────────────────────────────────────────────────────

	private choreFor(body: Body): Chore | undefined {
		const family = this.families.get(body.setup.owner);
		if (family === undefined || family.activity !== undefined || family.where !== "home") return undefined;
		if (body.setup.id !== bossId(family.id)) return undefined;
		const near = this.nearest(family, body);
		if (near === undefined) return undefined;
		return {
			key: `talk ${near.id}`,
			label: `Talk to ${near.name.split(" ")[0]}`,
			seconds: 0,
			done: () => this.talk(family, near.id),
		};
	}

	private nearest(family: Family, body: Body): Recruit | undefined {
		const here = this.fighters.pointOf(body);
		let best: Recruit | undefined;
		let gap = REACH;
		const look = (id: number, at: Spot) => {
			const far = distance(here, at);
			if (far >= gap) return;
			best = findRecruit(family.state, id);
			gap = far;
		};
		const people = this.homes.get(family)?.people ?? new Map<number, Person>();
		for (const [id, { resident }] of people) if (resident !== undefined) look(id, resident.where());
		for (const [slot, id] of family.seats) {
			const other = this.fighters.get(crewId(family.id, slot));
			if (other !== undefined && other.site === body.site) look(id, this.fighters.pointOf(other));
		}
		return best;
	}

	public talk(family: Family, id: number): void {
		const recruit = findRecruit(family.state, id);
		if (recruit === undefined || family.gone) return;
		const said = talkTo(family.state, recruit, this.rng);
		if (said === undefined) return;
		// They stop for it, and look the Boss in the face.
		const person = this.homes.get(family)?.people.get(id);
		const at = this.bossSpot(family);
		if (person?.stopsAt !== undefined) {
			person.stopsAt = math.max(person.stopsAt, os.clock() + TALKS_FOR);
			if (at !== undefined) this.lookAt(family, person, at);
		}
		if (said.answers.size() > 0) this.remotes.get(RemoteName.Talk)!.FireClient(family.player, said);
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
