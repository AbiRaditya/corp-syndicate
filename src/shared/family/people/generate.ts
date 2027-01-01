/** Drawing new people. Each is drawn once and saved, so nobody ever changes into somebody else. */

import { dealScores, drawTalents, handOf } from "shared/family/people/attributes";
import { SHARED_MEMORIES, STORIES, Story } from "shared/family/people/stories";
import { Candidate, FamilyState, Specialty, TraitId } from "shared/family/familyTypes";
import { faceFor } from "shared/family/people/looks";
import { drawOutfit, newWardrobe } from "shared/family/wardrobe/outfit";
import { Rng } from "shared/rng";

/** Nobody shares a name with Sal, Rosa, Nell or anyone else who comes back in the story. */
const FIRST_NAMES: ReadonlyArray<string> = [
	"Frankie",
	"Lou",
	"Dom",
	"Rita",
	"Connie",
	"Gina",
	"Tony",
	"Vera",
	"Artie",
	"Eddie",
	"Carla",
	"Dina",
	"Marge",
	"Nico",
	"Stella",
	"Bea",
	"Inez",
	"June",
	"Nadia",
	"Sam",
	"Dani",
	"Noel",
	"Tariq",
	"Mei",
	"Kofi",
	"Priya",
	"Ivo",
	"Lena",
	"Marcus",
	"Yara",
	"Oskar",
	"Celeste",
	"Remy",
	"Thea",
	"Hugo",
	"Amara",
	"Pilar",
	"Jonah",
	"Suki",
	"Desmond",
	"Greta",
	"Rafi",
	"Olive",
	"Casper",
];
const LAST_NAMES: ReadonlyArray<string> = [
	"Marino",
	"Kowal",
	"Doyle",
	"Rossi",
	"Petrov",
	"Lund",
	"Greco",
	"Hale",
	"Moreau",
	"Vance",
	"Bruno",
	"Kane",
	"Duarte",
	"Ferraro",
	"Park",
	"Bellini",
	"Costa",
	"Reed",
	"Lane",
	"Mori",
	"Cole",
	"Malik",
	"Osei",
	"Tan",
	"Novak",
	"Haddad",
	"Quinn",
	"Baptiste",
	"Sorensen",
	"Mehta",
	"Achebe",
	"Lindqvist",
];
export const SPECIALTY_LIST: ReadonlyArray<Specialty> = ["driver", "enforcer", "lookout", "fixer"];
/** All of them are equally likely. */
export const TRAIT_LIST: ReadonlyArray<TraitId> = [
	"cautious",
	"quick",
	"steady",
	"hothead",
	"loyal",
	"copycat",
	"loner",
	"grudge",
	"greedy",
	"showoff",
	"scaredy",
	"prankster",
	"chatterbox",
	"sleepyhead",
];
export const LOOKS = 8;
export const COMPLEXIONS = 8;
const YOUNGEST = 21;
const OLDEST = 66;

export function pick<T extends defined>(list: ReadonlyArray<T>, rng: Rng): T {
	return list[math.min(list.size() - 1, math.floor(rng.nextNumber() * list.size()))];
}

/** Anyone whose name, story or scores a newcomer must not repeat. */
interface Known {
	readonly name: string;
	readonly story?: string;
	readonly scores?: Candidate["scores"];
	readonly face?: string;
}

function everyone(state: FamilyState, alsoHere: ReadonlyArray<Known>): Array<Known> {
	return [...state.recruits, ...state.candidates, ...state.graves, ...state.alumni, ...alsoHere];
}

function freshStory(known: ReadonlyArray<Known>, rng: Rng): Story {
	const told = new Set<string>();
	for (const { story } of known) if (story !== undefined) told.add(story);
	const untold = STORIES.filter((each) => !told.has(each.id));
	return pick(untold.size() > 0 ? untold : STORIES, rng);
}

export function newPerson(known: ReadonlyArray<Known>, specialty: Specialty, rng: Rng): Candidate {
	const names = new Set<string>();
	const families = new Set<string>();
	const hands = new Set<string>();
	for (const { name, scores } of known) {
		const [first, last] = name.split(" ");
		names.add(first);
		families.add(last ?? "");
		if (scores !== undefined) hands.add(handOf(scores));
	}
	const free = FIRST_NAMES.filter((name) => !names.has(name));
	const unrelated = LAST_NAMES.filter((name) => !families.has(name));
	const scores = dealScores(rng, hands);
	const age = rng.nextInteger(YOUNGEST, OLDEST);
	const name = `${pick(free.size() > 0 ? free : FIRST_NAMES, rng)} ${pick(unrelated.size() > 0 ? unrelated : LAST_NAMES, rng)}`;
	const taken = known.mapFiltered((each) => each.face);
	const face = faceFor(name, age, taken, rng);
	return {
		name,
		face,
		age,
		complexion: rng.nextInteger(0, COMPLEXIONS - 1),
		look: rng.nextInteger(0, LOOKS - 1),
		specialty,
		trait: pick(TRAIT_LIST, rng),
		story: freshStory(known, rng).id,
		scores,
		talents: drawTalents(scores, rng),
		wardrobe: newWardrobe(drawOutfit(age, rng, { specialty, face })),
	};
}

function shuffle<T extends defined>(list: Array<T>, rng: Rng): Array<T> {
	for (let i = list.size() - 1; i > 0; i--) {
		const j = rng.nextInteger(0, i);
		[list[i], list[j]] = [list[j], list[i]];
	}
	return list;
}

/** Two people with different specialties, and something they share. */
export function firstPair(state: FamilyState, rng: Rng): { pair: [Candidate, Candidate]; memory: string } {
	const [one, two] = shuffle([...SPECIALTY_LIST], rng);
	const a = newPerson(everyone(state, []), one, rng);
	const b = newPerson(everyone(state, [a]), two, rng);
	const [first] = a.name.split(" ");
	const [second] = b.name.split(" ");
	const memory = pick(SHARED_MEMORIES, rng).gsub("{a}", first)[0].gsub("{b}", second)[0];
	return { pair: [a, b], memory };
}

/** Three people who are looking for work, in no particular order. */
export function applicants(state: FamilyState, wanted: ReadonlyArray<Specialty>, rng: Rng): Array<Candidate> {
	const out = new Array<Candidate>();
	for (const specialty of shuffle([...wanted], rng)) out.push(newPerson(everyone(state, out), specialty, rng));
	return out;
}

/** After the first job: both specialties the family lacks, and one more of what it has. */
export function firstWanted(state: FamilyState, rng: Rng): Array<Specialty> {
	const have = SPECIALTY_LIST.filter((each) => state.recruits.some((recruit) => recruit.specialty === each));
	const missing = SPECIALTY_LIST.filter((each) => !have.includes(each));
	return [...missing, pick(have.size() > 0 ? have : SPECIALTY_LIST, rng)].filter((_, index) => index < 3);
}

/** Any three different specialties. */
export function laterWanted(rng: Rng): Array<Specialty> {
	return shuffle([...SPECIALTY_LIST], rng).filter((_, index) => index < 3);
}
