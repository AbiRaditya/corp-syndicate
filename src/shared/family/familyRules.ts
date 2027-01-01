/**
 * Everything a Boss can do with their family, with no engine calls. Functions
 * that can refuse return the reason in words, or undefined when it worked.
 */

import { BOSS_SUIT } from "shared/family/wardrobe/outfit";
import { OwnMeleeId } from "shared/combat/weapons";
import { STARTING_CASH, STARTING_CRATES } from "shared/config/balance";
import { ORIGINAL_PLAN } from "shared/defense/plan";
import { Gear, perkChoice } from "shared/family/crewTraits";
import {
	Area,
	Assignment,
	Building,
	Candidate,
	FamilyState,
	Memorial,
	Recruit,
	Specialty,
} from "shared/family/familyTypes";
import {
	ATTRIBUTE_INFO,
	AttributeId,
	DISCOVERY_LEVELS,
	MOST,
	POINT,
	POINTS_PER_LEVEL,
	stepsOf,
	TALENT,
} from "shared/family/people/attributes";
import { firstPair } from "shared/family/people/generate";
import { newPurse } from "shared/shop/offers";
import { newSocial } from "shared/family/community/ties";
import { bestStory, remember } from "shared/family/home/memories";
import { newRecord } from "shared/raid/raidRules";
import { Rng } from "shared/rng";
import { Business } from "shared/world/districtLayout";

export const SAVE_VERSION = 5;
export const MAX_LEVEL = 7;
export const VETERAN_LEVEL = 4;
export const HIRE_COST = 300;
export const REVIVE_COST = 600;
export const REVIVE_SECONDS = 21_600;
/** Two to start with, and two more after the first job. */
export const FOUNDERS = 4;
const JOBS_PER_MANAGER_MARK = 3;

export interface Cost {
	readonly cash: number;
	readonly crates: number;
}

export const INVESTMENTS: ReadonlyArray<{ readonly title: string; readonly cost: number; readonly adds: number }> = [
	{ title: "Equipment and training", cost: 100, adds: 10 },
	{ title: "Regular clients", cost: 180, adds: 15 },
	{ title: "Exclusive contracts", cost: 300, adds: 20 },
];

export const SEATS: ReadonlyArray<{ readonly title: string; readonly slots: number; readonly cost: Cost }> = [
	{ title: "Back room", slots: 6, cost: { cash: 0, crates: 0 } },
	{ title: "Second floor", slots: 8, cost: { cash: 1500, crates: 5 } },
	{ title: "Adjoining apartment", slots: 10, cost: { cash: 3000, crates: 8 } },
	{ title: "Private clubhouse", slots: 12, cost: { cash: 5000, crates: 12 } },
];

export const LAST_SEATS = SEATS.size() - 1;

export const BUILDINGS: Record<
	Exclude<Building, "pool hall">,
	{ title: string; short: string; text: string; cost: Cost }
> = {
	garage: {
		title: "Garage: roll-up door",
		short: "garage door",
		text: "A second manager, and a shortcut either side can use",
		cost: { cash: 200, crates: 1 },
	},
	lookout: {
		title: "Observation post: rooftop perch",
		short: "rooftop perch",
		text: "A guard watches the main road from above",
		cost: { cash: 200, crates: 1 },
	},
	clinic: {
		title: "Clinic: treatment room",
		short: "clinic",
		text: "Halves one serious injury now, and one after every operation",
		cost: { cash: 450, crates: 2 },
	},
	warehouse: {
		title: "Warehouse: second bay",
		short: "second bay",
		text: "Choose where your crates are before a raid",
		cost: { cash: 600, crates: 2 },
	},
	gym: {
		title: "Boxing gym: training ring",
		short: "training ring",
		text: "A Veteran can train an Associate",
		cost: { cash: 900, crates: 3 },
	},
};

export const LIMITS: Record<Exclude<Assignment, "reserve">, number> = {
	field: 2,
	guard: 2,
	"pool hall": 1,
	garage: 1,
	training: 2,
	lead: 1,
};

// ── New faces ──────────────────────────────────────────────────────────────

/** Everyone can change it for free. */
const FIRST_WEAPON: Record<Specialty, OwnMeleeId> = {
	driver: "crowbar",
	enforcer: "bat",
	lookout: "fists",
	fixer: "crowbar",
};

/** What everybody starts with on the day they join. */
export function freshStart() {
	return {
		points: 0,
		discovered: 0,
		melee: 0,
		firearms: 0,
		assignment: "reserve" as Assignment,
		level: 1,
		managed: 0,
		perks: new Array<string>(),
		invested: 0,
		kit: { owned: [] } as Recruit["kit"],
		injury: 0,
		jobs: 0,
		raids: 0,
		rescues: 0,
		earned: 0,
		memories: [] as Recruit["memories"],
		trust: {} as Recruit["trust"],
		deeds: { contracts: [], shifts: 0, garageShifts: 0, won: 0 } as Recruit["deeds"],
	};
}

function enlist(state: FamilyState, face: Candidate, now: number): Recruit {
	const recruit: Recruit = {
		...face,
		...freshStart(),
		id: state.nextId,
		hiredAt: now,
		weapon: FIRST_WEAPON[face.specialty],
	};
	remember(recruit, { kind: "hired", text: "Joined the family", at: now });
	state.nextId += 1;
	state.recruits.push(recruit);
	if (state.founders.size() < FOUNDERS) {
		const { id, name, specialty, look, complexion, face, wardrobe } = recruit;
		state.founders.push({ id, name, specialty, look, complexion, face, outfit: wardrobe.strip });
		// The picture is only taken once everyone is there, so they all wear what they have on that day.
		if (state.founders.size() === FOUNDERS) {
			state.founders = state.founders.map((each) => {
				const now = findRecruit(state, each.id);
				return now !== undefined ? { ...each, outfit: now.wardrobe.strip } : each;
			});
		}
	}
	return recruit;
}

/** A family with nobody in it yet, and every field a save has to have. */
export function blankFamily(name: string): FamilyState {
	return {
		version: SAVE_VERSION,
		name,
		cash: STARTING_CASH,
		crates: STARTING_CRATES,
		wallet: 0,
		style: { owned: {}, chosen: false },
		founders: [],
		stopped: [],
		nextId: 1,
		sharedMemory: "",
		bossLook: BOSS_SUIT,
		bossWeapon: "bat",
		bossKit: { owned: [] },
		ammo: { pistol: 0, shotgun: 0 },
		recruits: [],
		candidates: [],
		freeHires: 0,
		sinceCandidates: 0,
		hiredFromGroup: false,
		opened: false,
		cleared: {},
		calls: {},
		deeds: {},
		cuttings: [],
		areas: { "pool hall": true },
		chapters: {},
		reputation: 0,
		treatment: false,
		jewelry: [],
		album: [],
		defense: ORIGINAL_PLAN,
		plansPublished: 0,
		rebuilt: false,
		milestones: {},
		seatsBought: 0,
		built: {},
		works: { pins: {}, agreements: {} },
		bonds: {},
		marks: [],
		heard: [],
		social: newSocial(),
		purse: newPurse(),
		graves: [],
		rivals: {},
		alumni: [],
		raid: newRecord(),
		reports: [],
		unread: 0,
		paid: [],
		rescueLesson: false,
	};
}

/** A new family: two people who already know each other, and a pool hall. Two more join after the first job. */
export function newFamily(name: string, now: number, rng: Rng): FamilyState {
	const state = blankFamily(name);
	const { pair, memory } = firstPair(state, rng);
	for (const face of pair) enlist(state, face, now).assignment = "field";
	state.sharedMemory = memory;
	const [a, b] = state.recruits;
	state.bonds[`${a.id}:${b.id}`] = { old: true, contracts: [], together: 0, saves: {} };
	return state;
}

// ── Reading the family ─────────────────────────────────────────────────────

export function findRecruit(state: FamilyState, id: number): Recruit | undefined {
	return state.recruits.find((each) => each.id === id);
}

export function isHealthy(recruit: Recruit): boolean {
	return recruit.fellAt === undefined && recruit.injury === 0;
}

export function assignedTo(state: FamilyState, assignment: Assignment): Array<Recruit> {
	return state.recruits.filter((each) => each.assignment === assignment && isHealthy(each));
}

export function capacity(state: FamilyState): number {
	return SEATS[state.seatsBought].slots;
}

export function rankOf(level: number): string {
	if (level >= MAX_LEVEL) return "Capo";
	if (level >= VETERAN_LEVEL) return "Veteran";
	return level >= 2 ? "Soldier" : "Associate";
}

/** Cash per two minutes of contract work. */
export function rateOf(recruit: Recruit): number {
	let rate = 20 + 5 * (recruit.level - 1);
	for (let i = 0; i < recruit.invested; i++) rate += INVESTMENTS[i].adds;
	return rate + stepsOf(recruit.scores.charisma);
}

/** What a manager brings in during one contract. */
export function incomeFor(rate: number, minutes: number): number {
	return math.floor((rate * minutes) / 2);
}

/** Businesses with a healthy manager in charge. */
export function staffedBusinesses(state: FamilyState): Array<Business> {
	const out = new Array<Business>();
	if (assignedTo(state, "garage").size() > 0) out.push("garage");
	if (assignedTo(state, "pool hall").size() > 0) out.push("pool hall");
	return out;
}

// ── The district ───────────────────────────────────────────────────────────

export const AREAS: ReadonlyArray<Area> = [
	"pool hall",
	"garage row",
	"market square",
	"freight yard",
	"viaduct crossing",
];

/** Which area has to be won before each building can go up. */
export const AREA_OF: Record<Exclude<Building, "pool hall">, Area> = {
	garage: "garage row",
	clinic: "market square",
	gym: "market square",
	warehouse: "freight yard",
	lookout: "viaduct crossing",
};

export function titleCase(area: Area): string {
	return area
		.split(" ")
		.map((word) => `${word.sub(1, 1).upper()}${word.sub(2)}`)
		.join(" ");
}

export function areasHeld(state: FamilyState): number {
	return AREAS.filter((area) => state.areas[area] === true).size();
}

/** Raids, both ways, wait until the whole district is theirs. */
export function holdsDistrict(state: FamilyState): boolean {
	return areasHeld(state) === AREAS.size();
}

/** Areas that can be fought for now. */
export function openAreas(state: FamilyState): Array<Area> {
	const { areas } = state;
	if (!state.opened || state.freeHires > 0) return [];
	if (areas["garage row"] !== true) return ["garage row"];
	const middle: ReadonlyArray<Area> = ["market square", "freight yard"];
	const left = middle.filter((area) => areas[area] !== true);
	if (left.size() > 0) return left;
	return areas["viaduct crossing"] === true ? [] : ["viaduct crossing"];
}

/** What someone carries besides a weapon, in the field or at home. */
export function gearOf(state: FamilyState, recruit: Recruit): Gear {
	const holder = recruit.assignment === "guard" ? state.radioHome : state.radioField;
	return holder === recruit.id ? "radio" : "gloves";
}

// ── Decisions ──────────────────────────────────────────────────────────────

/** Pay for something out of what can be spent right now. */
export type Pay = (cost: Cost) => boolean;

/** "$1,500" */
export function dollars(amount: number): string {
	const digits = tostring(math.floor(amount));
	let out = "";
	for (let i = 0; i < digits.size(); i++) {
		if (i > 0 && (digits.size() - i) % 3 === 0) out += ",";
		out += digits.sub(i + 1, i + 1);
	}
	return `$${out}`;
}

export function priceTag(cost: Cost): string {
	const crates = cost.crates === 0 ? "" : cost.crates === 1 ? " and 1 crate" : ` and ${cost.crates} crates`;
	return `${dollars(cost.cash)}${crates}`;
}

function charge(pay: Pay, cost: Cost): string | undefined {
	return pay(cost) ? undefined : `You need ${priceTag(cost)}`;
}

export function hire(state: FamilyState, index: number, pay: Pay, now: number): string | undefined {
	const face = state.candidates[index];
	if (face === undefined) return "They've already left";
	if (state.recruits.size() >= capacity(state)) return "Every seat is taken";
	const founder = state.freeHires > 0;
	if (!founder) {
		if (state.hiredFromGroup) return "One hire from each group. New faces come by soon";
		const short = charge(pay, { cash: HIRE_COST, crates: 0 });
		if (short !== undefined) return short;
	}
	state.candidates.remove(index);
	if (founder) {
		state.freeHires -= 1;
		// The third founder's dossier goes back in the drawer.
		if (state.freeHires === 0) state.candidates = [];
	} else state.hiredFromGroup = true;
	enlist(state, face, now);
	return undefined;
}

export function assign(state: FamilyState, id: number, to: Assignment): string | undefined {
	const recruit = findRecruit(state, id);
	if (recruit === undefined) return "They're not in the family";
	if (recruit.assignment === to) return undefined;
	if (to === "reserve") {
		recruit.assignment = to;
		return undefined;
	}
	if (recruit.fellAt !== undefined) return `${recruit.name} has fallen`;
	if (recruit.injury > 0) return `${recruit.name} is still recovering`;
	if (to === "garage" && !state.built.garage) return "Finish the garage door first";
	if (to === "lead") {
		const { works } = state;
		if (works.construction === undefined && works.contacts === undefined) return "Start a project first";
		if (works.lead === undefined || works[works.lead] === undefined) {
			works.lead = works.construction !== undefined ? "construction" : "contacts";
		}
	}
	const there = assignedTo(state, to);
	if (to === "training") {
		if (!state.built.gym) return "Finish the training ring first";
		const veteran = recruit.level >= VETERAN_LEVEL;
		if (!veteran && (recruit.level > 1 || recruit.mentorName !== undefined)) {
			return "Only an untrained Associate can learn";
		}
		const same = there.find((each) => each.level >= VETERAN_LEVEL === veteran);
		if (same !== undefined) same.assignment = "reserve";
	} else if (there.size() >= LIMITS[to]) {
		// The person who has been there longest makes room.
		there[0].assignment = "reserve";
	}
	recruit.assignment = to;
	return undefined;
}

/** Put these two in the field and nobody else. Whoever was there goes to reserve. */
export function bringPair(state: FamilyState, first: number, second: number): string | undefined {
	for (const each of assignedTo(state, "field")) {
		if (each.id !== first && each.id !== second) each.assignment = "reserve";
	}
	return assign(state, first, "field") ?? assign(state, second, "field");
}

export function setWeapon(state: FamilyState, id: number, weapon: OwnMeleeId): void {
	const recruit = findRecruit(state, id);
	if (recruit !== undefined) recruit.weapon = weapon;
}

export function invest(state: FamilyState, id: number, pay: Pay): string | undefined {
	const recruit = findRecruit(state, id);
	if (recruit === undefined || recruit.fellAt !== undefined) return "They can't use it now";
	const tier = INVESTMENTS[recruit.invested];
	if (tier === undefined) return "Nothing left to improve";
	const short = charge(pay, { cash: tier.cost, crates: 0 });
	if (short !== undefined) return short;
	recruit.invested += 1;
	return undefined;
}

export function choosePerk(state: FamilyState, id: number, perkId: string): string | undefined {
	const recruit = findRecruit(state, id);
	const choice = recruit !== undefined ? perkChoice(recruit) : undefined;
	if (recruit === undefined || choice === undefined) return "No promotion is waiting";
	if (choice.every((perk) => perk.id !== perkId)) return "That isn't one of the choices";
	recruit.perks.push(perkId);
	return undefined;
}

/** Use the clinic's one treatment on a two-operation injury. It never clears the last operation. */
export function treat(state: FamilyState, id: number): string | undefined {
	const patient = findRecruit(state, id);
	if (!state.built.clinic) return "Finish the treatment room first";
	const extra = !state.treatment && state.works.extra === true;
	if (!state.treatment && !extra) return "The clinic is ready again after your next operation";
	if (patient === undefined || patient.fellAt !== undefined || patient.injury < 2)
		return "That isn't a serious injury";
	if (patient.revived) return "Coming back takes as long as it takes";
	patient.injury -= 1;
	if (extra) state.works.extra = undefined;
	else state.treatment = false;
	return undefined;
}

function memorial(recruit: Recruit, now: number): Memorial {
	return {
		id: recruit.id,
		name: recruit.name,
		specialty: recruit.specialty,
		level: recruit.level,
		look: recruit.look,
		complexion: recruit.complexion,
		face: recruit.face,
		outfit: recruit.wardrobe.strip,
		story: recruit.story,
		hiredAt: recruit.hiredAt,
		leftAt: now,
		jobs: recruit.jobs,
		rescues: recruit.rescues,
		earned: recruit.earned,
		lastAssignment: recruit.assignment,
		memory: bestStory(recruit) ?? "Always on time",
	};
}

export function retire(state: FamilyState, id: number, now: number): string | undefined {
	const recruit = findRecruit(state, id);
	if (recruit === undefined) return "They're not in the family";
	if (!isHealthy(recruit)) return "They have to be healthy";
	if (recruit.assignment !== "reserve") return "Move them to reserve first";
	state.alumni.push(memorial(recruit, now));
	state.recruits = state.recruits.filter((each) => each !== recruit);
	if (state.style.friend === id) state.style.friend = undefined;
	return undefined;
}

/** One service mark is one level, with points to spend and sometimes a surprise. Returns whether they were promoted. */
export function giveMark(recruit: Recruit): boolean {
	if (recruit.level >= MAX_LEVEL) return false;
	recruit.level += 1;
	recruit.points += POINTS_PER_LEVEL;
	const talent = recruit.talents[recruit.discovered];
	if (DISCOVERY_LEVELS.includes(recruit.level as 3) && talent !== undefined) {
		recruit.discovered += 1;
		recruit.scores[talent] = math.min(MOST, recruit.scores[talent] + TALENT);
	}
	return true;
}

/** What has come out about them so far, oldest first. */
export function talentsOf(recruit: Recruit): Array<AttributeId> {
	return recruit.talents.filter((_, index) => index < recruit.discovered);
}

/** Spend promotion points for good: how many on which attribute. */
export function train(state: FamilyState, id: number, spend: Partial<Record<AttributeId, number>>): string | undefined {
	const recruit = findRecruit(state, id);
	if (recruit === undefined || recruit.fellAt !== undefined) return "They can't train now";
	let total = 0;
	for (const [attribute, points] of pairs(spend)) {
		if (points < 0 || points !== math.floor(points)) return "That isn't a whole point";
		if (recruit.scores[attribute] + points * POINT > MOST)
			return `${ATTRIBUTE_INFO[attribute].title} can't go higher`;
		total += points;
	}
	if (total === 0) return "Choose what to train first";
	if (total > recruit.points) return "Not enough points";
	recruit.points -= total;
	for (const [attribute, points] of pairs(spend)) recruit.scores[attribute] += points * POINT;
	return undefined;
}

export function managerWorked(recruit: Recruit): boolean {
	recruit.managed += 1;
	if (recruit.managed < JOBS_PER_MANAGER_MARK) return false;
	recruit.managed = 0;
	return giveMark(recruit);
}

// ── Six hours ──────────────────────────────────────────────────────────────

export function fall(state: FamilyState, id: number, now: number): void {
	const recruit = findRecruit(state, id);
	if (recruit === undefined || recruit.fellAt !== undefined) return;
	recruit.fellAt = now;
	if (state.style.friend === id) state.style.friend = undefined;
}

export function deadlineOf(recruit: Recruit): number | undefined {
	return recruit.fellAt !== undefined ? recruit.fellAt + REVIVE_SECONDS : undefined;
}

/** Lay to rest everyone whose time has run out. Always call this before using the roster. */
export function expire(state: FamilyState, now: number): Array<Memorial> {
	const lost = state.recruits.filter((each) => each.fellAt !== undefined && now >= each.fellAt + REVIVE_SECONDS);
	if (lost.size() === 0) return [];
	const graves = lost.map((each) => ({ ...memorial(each, each.fellAt! + REVIVE_SECONDS), farewell: true }));
	for (const grave of graves) state.graves.push(grave);
	state.recruits = state.recruits.filter((each) => !lost.includes(each));
	return graves;
}

export function revive(state: FamilyState, id: number, pay: Pay, now: number): string | undefined {
	expire(state, now);
	const recruit = findRecruit(state, id);
	if (recruit === undefined) return "It's too late";
	if (recruit.fellAt === undefined) return "They're already back";
	const short = charge(pay, { cash: REVIVE_COST, crates: 0 });
	if (short !== undefined) return short;
	recruit.fellAt = undefined;
	recruit.injury = 2;
	recruit.revived = true;
	recruit.assignment = "reserve";
	recruit.trust.broughtBack = true;
	remember(recruit, { kind: "back", text: "Came back when everyone had given up", at: now });
	return undefined;
}
