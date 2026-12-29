/**
 * Every contract in Ironvale: who calls, what they want, what it pays and what
 * has to happen first. A version only counts as released once it is playable,
 * and a job nobody can play yet never shows on the board.
 */

import { Area, Specialty } from "shared/family/familyTypes";
import { Goods } from "shared/raid/raidRules";

export type JobId =
	| "payroll"
	| "tow yard"
	| "double cross"
	| "tuesday"
	| "last fare"
	| "house cut"
	| "seat for sal"
	| "short weight"
	| "night whistle"
	| "familiar voice"
	| "empty chair"
	| "paid in full"
	| "pickup"
	| "two cars";

export interface JobVersion {
	readonly id: string;
	readonly title: string;
	/** What the caller says before the Boss accepts. */
	readonly pitch: string;
	readonly released: boolean;
}

export interface JobInfo {
	readonly title: string;
	readonly caller: string;
	/** Listed minutes set the pay. Nobody is ever timed by them. */
	readonly minutes: number;
	readonly pay: Goods;
	/** Where it ends. */
	readonly exit: string;
	readonly helps: Specialty;
	/** The first run, then its return calls. */
	readonly versions: ReadonlyArray<JobVersion>;
	/** Jobs that have to be cleared first. */
	readonly after?: ReadonlyArray<JobId>;
	readonly area?: Area;
	/** Both free founders have to be hired. */
	readonly founders?: boolean;
	/** Someone can be lost for good, and it pays for each case. */
	readonly highRisk?: boolean;
	/** Two Bosses, with one recruit each. */
	readonly coop?: boolean;
	/** What it adds to the receipt book. */
	readonly clue?: string;
}

function version(id: string, title: string, pitch = "", released = false): JobVersion {
	return { id, title, pitch, released };
}

export const JOBS: Record<JobId, JobInfo> = {
	payroll: {
		title: "Payroll Run",
		caller: "Dee, night foreman",
		minutes: 2,
		pay: { cash: 300, crates: 1 },
		exit: "Your car outside the works",
		helps: "driver",
		versions: [
			version(
				"line",
				"Ride the line",
				"The pay case rides the overhead belt tonight. Throw the switch: send it to the dock by your car, or bring it down early in the yard.",
				true,
			),
			version(
				"shift",
				"Shift change",
				"They hide the case in a lunch cart now. A checker looks into one lane at a time. Steer ours past him.",
				true,
			),
			version(
				"truck",
				"Wrong truck",
				"Somebody loaded the case on a truck. The board by the gate says which color goes to which dock. Be there first.",
				true,
			),
		],
	},
	"tow yard": {
		title: "Tow Yard Trouble",
		caller: "Rosa, night mechanic",
		minutes: 3,
		pay: { cash: 450, crates: 2 },
		exit: "Out of the yard, at the wheel",
		helps: "fixer",
		after: ["payroll"],
		versions: [
			version(
				"side",
				"Out through the side",
				"They towed my sedan with the parking ticket still wet. Get in, start her up, and don't wait for the gate.",
				true,
			),
			version(
				"hook",
				"Tow hook",
				"Her engine is on my bench and the rest of her is in the yard. Borrow their wrecker.",
				true,
			),
			version(
				"decoy",
				"The decoy",
				"The night watchman parks across the gate and chases every noise. So let's make some.",
				true,
			),
		],
	},
	"double cross": {
		title: "The Double Cross",
		caller: "A broker with two phones",
		minutes: 4,
		pay: { cash: 650, crates: 2 },
		exit: "Your car on the parking deck",
		helps: "lookout",
		after: ["tow yard"],
		versions: [
			version(
				"places",
				"Trade places",
				"One case for you, one for Nico on the deck across. Get yours to safety, take the lift over the wall and be at the toll counter before he has counted his coins.",
				true,
			),
			version(
				"down",
				"Going down",
				"Both cases are upstairs tonight. Put each on its own car lift, ride one down and turn the other round so they land together. Otherwise it comes out on Nico's side of the wall.",
				true,
			),
			version(
				"counter",
				"Counteroffer",
				"You have Nico's case and he has yours. Swap them at the ramp, grab both while he counts, or lose his down the return chute and let him go looking.",
				true,
			),
		],
	},
	tuesday: {
		title: "Twice on Tuesday",
		caller: "Sal, at the diner",
		minutes: 2,
		pay: { cash: 300, crates: 1 },
		exit: "The diner counter",
		helps: "lookout",
		founders: true,
		clue: "Two men collected from Sal in one week. One carries a second receipt book, and it isn't ours.",
		versions: [
			version(
				"sting",
				"The diner sting",
				"Two men at my booths say they collect for you. One has the other half of this receipt. Make them nervous and watch who checks his pocket.",
				true,
			),
			version(
				"counter",
				"Behind the counter",
				"Two men stamp receipts at my counter, and one of them stamps a second copy. Take an apron. Slide him my marked bill, turn it at the corner and catch his stamp on it.",
				true,
			),
			version(
				"regulars",
				"The regulars",
				"Two of my regulars saw an envelope change hands, half of it each. Put what they remember on my map. There's one seat in here that sees it all.",
				true,
			),
		],
	},
	"last fare": {
		title: "Last Fare",
		caller: "Mrs. Vega, cab driver",
		minutes: 3,
		pay: { cash: 450, crates: 2 },
		exit: "The curb where the cab stops",
		helps: "driver",
		after: ["tuesday"],
		area: "garage row",
		clue: "The collectors took Mrs. Vega's cab. Somebody booked it by phone and paid cash in an envelope.",
		versions: [
			version(
				"meter",
				"Beat the meter",
				"I drove those two on Tuesday. I'll take the road, you cut across the block. Listen for where I'm going, get there first, and watch which door they use.",
				true,
			),
			version(
				"backseat",
				"Backseat Boss",
				"Get in the back, I'll drive. I only remember that ride in pieces, so you call the turns. And if somebody follows us, we lose him behind the bus.",
				true,
			),
			version(
				"radio",
				"Radio dispatch",
				"Come up to the depot and take my microphone. Bell Street wants to pick up my fare first. Block them with the nearer cab, and tell us which door he uses.",
				true,
			),
		],
	},
	"house cut": {
		title: "The House Cut",
		caller: "The cashier at the boxing benefit",
		minutes: 3,
		pay: { cash: 475, crates: 1 },
		exit: "The cashier's hatch",
		helps: "enforcer",
		after: ["last fare"],
		area: "market square",
		versions: [
			version(
				"ring",
				"Ringside scramble",
				"Bell Street wants the benefit's cashbox, and it's sitting in the middle of the ring. Slide under the ropes, beat their runners to it, and get it to my hatch or down the corner chute.",
				true,
			),
			version(
				"purse",
				"The fake purse",
				"I had a second box made, full of old handbills. Let the runners see money in one of them. When the bell goes, swap them or hide ours. They run to the place, not to the box.",
				true,
			),
			version(
				"corner",
				"Corner team",
				"They have the box already. The crowd is on our side and will fill one aisle for you. Send the runner the long way round, or wait and drop the crowd right on him.",
				true,
			),
		],
	},
	"seat for sal": {
		title: "A Seat for Sal",
		caller: "Sal, at the diner",
		minutes: 4,
		pay: { cash: 600, crates: 2 },
		exit: "The dining room door",
		helps: "lookout",
		after: ["house cut"],
		versions: [
			version(
				"table",
				"A seat at the table",
				"I'm having dinner with three people, and one of them is the voice on my phone. Take a chair where you can see or hear something, put a paper on the table, and catch who gets it wrong.",
				true,
			),
			version(
				"toast",
				"The toast",
				"You give the toast tonight. Pass the word round until two guests tell the same hour differently, tap the glass, and stop the one who never heard what he says he heard.",
				true,
			),
			version(
				"two",
				"Table for two",
				"The collector eats out tonight with whoever sends him. Move the place cards before they sit down: me next to him, him away from the door. Then we listen.",
				true,
			),
		],
	},
	"short weight": {
		title: "Short Weight",
		caller: "Rosa, night mechanic",
		minutes: 3,
		pay: { cash: 450, crates: 2 },
		exit: "The inspection pad",
		helps: "fixer",
		after: ["last fare"],
		area: "freight yard",
		versions: [
			version(
				"crane",
				"The crane test",
				"I paid for three engines a crate, and one crate is short. Take the big magnet, lift one, and watch the needle. Then swing the short one onto the pad.",
				true,
			),
			version(
				"balance",
				"Balance the books",
				"Three pallets, and one has a false bottom. Roll them onto the old beam scale and push the counterweight. Whatever hangs lighter than its tag, tip it out.",
				true,
			),
			version(
				"stock",
				"Rolling stock",
				"The short load is riding round the yard on a dolly. The bridge weighs them as they pass. Take the forklift, block the light one, and get it across the lanes.",
				true,
			),
		],
	},
	"night whistle": {
		title: "The Night Whistle",
		caller: "The freight clerk",
		minutes: 4,
		pay: { cash: 625, crates: 2 },
		exit: "The lit platform",
		helps: "fixer",
		after: ["short weight"],
		versions: [
			version(
				"line",
				"Change the line",
				"I have the freight book, but I only open it under a lamp. Ride on my running board and throw the switches. There's a patrol on the fast line, so mind their light.",
				true,
			),
			version(
				"caboose",
				"Loose caboose",
				"Somebody cut a caboose loose at the top of the grade, and you're the one on it. There's one brake. Stop at my platform and the book is yours.",
				true,
			),
			version(
				"signal",
				"Signal box",
				"Two trains are standing in my way. Go up to the signal box. Only one of us moves at a time, so clear the crossings and bring me in under the lamp.",
				true,
			),
		],
	},
	"familiar voice": {
		title: "A Familiar Voice",
		caller: "Mrs. Vega, cab driver",
		minutes: 3,
		pay: { cash: 450, crates: 2 },
		exit: "The depot console",
		helps: "lookout",
		after: ["seat for sal", "night whistle"],
		clue: "The man who sent the collectors books cabs for the Bell Street Company. Mrs. Vega circled his number: 417.",
		versions: [
			version(
				"tape",
				"Cut the tape",
				"Three calls on cassette, and Sal is on one of them. Line up the bells behind him and we'll see who answered.",
				true,
			),
			version(
				"air",
				"On the air",
				"One dispatcher sends my drivers to empty streets. Call him, name the wrong address, and let him correct you.",
				true,
			),
			version(
				"dead",
				"Dead channel",
				"Somebody whispers on my dead channel. I'll drive through town and listen. You find the corner that hears it all.",
				true,
			),
		],
	},
	"empty chair": {
		title: "The Empty Chair",
		caller: "The bookkeeper",
		minutes: 4,
		pay: { cash: 650, crates: 2 },
		exit: "Out of the garage, with a passenger",
		helps: "driver",
		after: ["familiar voice"],
		area: "viaduct crossing",
		versions: [
			version(
				"rolling",
				"Rolling pickup",
				"I'll be on one of the decks. The pager says which. Flash your lights and don't stop on my account.",
				true,
			),
			version(
				"double",
				"Body double",
				"They're looking for a blue sedan. So we'll give them one, with nobody in it.",
				true,
			),
			version(
				"wheels",
				"No wheels",
				"They've boxed your car in and I'm in the lift. Bring me down to the taxi, floor by floor.",
				true,
			),
		],
	},
	"paid in full": {
		title: "Paid in Full",
		caller: "The bookkeeper",
		minutes: 5,
		pay: { cash: 800, crates: 3 },
		exit: "Sal's hatch",
		helps: "fixer",
		after: ["empty chair"],
		versions: [
			version(
				"press",
				"Stop the presses",
				"I have the real ledger. Print it on the big press and race it over the street, or do it quietly and carry it.",
				true,
			),
			version(
				"extra",
				"Extra edition",
				"The paper's out, and Bell Street is closing the shops. Two windows are still open. Fill them, and keep one for me.",
				true,
			),
			version(
				"live",
				"Live correction",
				"Two call boxes, one market, one yard. Read the proof out on both. They'll make noise, so pick your moment.",
				true,
			),
		],
	},
	pickup: {
		title: "Last Pickup",
		caller: "Dee, night foreman",
		minutes: 4,
		pay: { cash: 450, crates: 1 },
		exit: "Your car, with room for two",
		helps: "driver",
		highRisk: true,
		versions: [
			version(
				"case",
				"One more case",
				"Two cases in the vault, and a car with two spaces. The first is easy. The second has a guard. Anyone who gets hurt needs a space too.",
				true,
			),
			version(
				"floor",
				"Split floor",
				"A cold store with one case up and one down, and a single lift between them. Bring one floor level with your car. The other one's stairs.",
				true,
			),
			version(
				"way",
				"The long way home",
				"You're in the vault already, and your car isn't. Open the near bay and they'll hear it. The far one's quiet, but it's a long way to carry anyone.",
				true,
			),
		],
	},
	"two cars": {
		title: "Two Cars, One Score",
		caller: "Another Boss",
		minutes: 4,
		pay: { cash: 500, crates: 2 },
		exit: "The shared exit",
		helps: "driver",
		coop: true,
		versions: [
			version(
				"gap",
				"Across the gap",
				"Your case has to get to their side, and theirs to yours. There's one bridge, and it only leans one way at a time.",
				true,
			),
			version("convoy", "Convoy", "One flatbed, one tug and a yard full of junk. Decide who drives what.", true),
			version(
				"relay",
				"The relay",
				"One of you will be locked in. Their case fits through the hatch. They don't.",
				true,
			),
		],
	},
};

/** In the order they are offered. */
export const JOB_ORDER: ReadonlyArray<JobId> = [
	"payroll",
	"tuesday",
	"last fare",
	"house cut",
	"seat for sal",
	"short weight",
	"night whistle",
	"familiar voice",
	"empty chair",
	"paid in full",
	"tow yard",
	"double cross",
	"pickup",
	"two cars",
];

export function isJob(id: unknown): id is JobId {
	return typeIs(id, "string") && JOBS[id as JobId] !== undefined;
}

/** What new players get in the first public test. Everything else waits, although it is built. */
export const FIRST_TEST: Partial<Record<JobId, ReadonlyArray<string>>> = {
	payroll: ["line", "shift", "truck"],
	"tow yard": ["side", "decoy"],
	"double cross": ["places", "down"],
};

/** `everything` is for testers who asked to see all of it. */
export function releasedVersions(job: JobId, everything = false): ReadonlyArray<JobVersion> {
	return JOBS[job].versions.filter(
		(each) => each.released && (everything || FIRST_TEST[job]?.includes(each.id) === true),
	);
}

/** Return calls can come later, but nothing opens without its first run. */
export function isReleased(job: JobId, everything = false): boolean {
	return JOBS[job].versions[0].released && releasedVersions(job, everything).size() > 0;
}
