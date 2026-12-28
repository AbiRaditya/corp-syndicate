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
		versions: [version("side", "Out through the side"), version("hook", "Tow hook"), version("decoy", "The decoy")],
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
			version("places", "Trade places"),
			version("down", "Going down"),
			version("counter", "Counteroffer"),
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
			version("counter", "Behind the counter"),
			version("regulars", "The regulars"),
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
			version("backseat", "Backseat Boss"),
			version("radio", "Radio dispatch"),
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
			version("ring", "Ringside scramble"),
			version("purse", "The fake purse"),
			version("corner", "Corner team"),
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
			version("table", "A seat at the table"),
			version("toast", "The toast"),
			version("two", "Table for two"),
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
			version("crane", "The crane test"),
			version("balance", "Balance the books"),
			version("stock", "Rolling stock"),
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
			version("line", "Change the line"),
			version("caboose", "Loose caboose"),
			version("signal", "Signal box"),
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
		versions: [version("tape", "Cut the tape"), version("air", "On the air"), version("dead", "Dead channel")],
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
			version("rolling", "Rolling pickup"),
			version("double", "Body double"),
			version("wheels", "No wheels"),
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
			version("press", "Stop the presses"),
			version("extra", "Extra edition"),
			version("live", "Live correction"),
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
			version("case", "One more case"),
			version("floor", "Split floor"),
			version("way", "The long way home"),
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
		versions: [version("gap", "Across the gap"), version("convoy", "Convoy"), version("relay", "The relay")],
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

export function releasedVersions(job: JobId): ReadonlyArray<JobVersion> {
	return JOBS[job].versions.filter((each) => each.released);
}

/** Return calls can come later, but nothing opens without its first run. */
export function isReleased(job: JobId): boolean {
	return JOBS[job].versions[0].released;
}
