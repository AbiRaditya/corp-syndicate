/**
 * Moments for two to four people in the hall. A scene is a cast, each with a
 * place, and a list of cues. How it goes depends on who they are and what they
 * are to each other. It can stop at any cue, and nobody is worse off for it.
 */

import { distance, Point } from "shared/carry/carryRules";
import { TraitId } from "shared/family/familyTypes";
import { Guest, Room } from "shared/family/home/freeTime";
import { ahead, BESIDE, beside, facingTo, hasRoom, isClear, isInHall, spotOf, whereTo } from "shared/family/home/hall";
import { Occasion, pick, REACTIONS } from "shared/family/home/reactions";
import { Act, habitOf } from "shared/family/home/solo";
import { Prop } from "shared/family/home/spots";
import { Rng } from "shared/rng";

export type SceneId =
	| "pool"
	| "dominoes"
	| "darts"
	| "story"
	| "dance"
	| "coffee"
	| "lesson"
	| "argument"
	| "truce"
	| "payback"
	| "wake up"
	| "company";

/** Games with the Boss, a tune from the Boss and a picture with everybody in it. Only the Boss starts these. */
export type WithBoss = "hand" | "match" | "recital" | "photograph";

export interface Part {
	readonly id: number;
	readonly at: Point;
	readonly facing: number;
	readonly prop: Prop;
	readonly spot?: string;
	readonly sneaks?: boolean;
	/** Is there already, and is not to be moved. */
	readonly stays?: boolean;
}

export interface Cue {
	/** Seconds after everybody is in place. */
	readonly at: number;
	readonly who: number;
	readonly act?: Act;
	/** Goes somewhere else while the scene goes on. */
	readonly goes?: Part;
	/** Has had enough, and is free to do something else. */
	readonly leaves?: boolean;
}

export interface Scene {
	readonly id: SceneId | WithBoss;
	readonly cast: ReadonlyArray<Part>;
	readonly cues: ReadonlyArray<Cue>;
	readonly length: number;
	/** Two names and what became of it, for the chalkboard. */
	readonly result?: { readonly winner: number; readonly loser: number };
	/** A real game, which takes as long as it takes. The first one begins. */
	readonly plays?: readonly [number, number];
}

/** Writes a scene down in the order it happens. */
class Script {
	public now = 0.4;
	public readonly cues = new Array<Cue>();
	private readonly said = new Set<string>();

	constructor(private readonly rng: Rng) {}

	/** One of these, but nothing that has been said already. */
	public says(lines: ReadonlyArray<string>): string | undefined {
		const fresh = lines.filter((each) => !this.said.has(each));
		if (fresh.size() === 0) return undefined;
		const line = pick(fresh, this.rng);
		this.said.add(line);
		return line;
	}

	/** They do this, and the next one waits until they are done, or for as long as `then` says. */
	public does(who: Guest, act: Act, thenAfter = act.seconds): this {
		this.cues.push({ at: this.now, who: who.id, act });
		this.now += thenAfter;
		return this;
	}

	public wait(seconds: number): this {
		this.now += seconds;
		return this;
	}

	/** In their own way. */
	public reacts(who: Guest, occasion: Occasion, eyes?: number, thenAfter = 0.9): this {
		const { gesture, hops } = REACTIONS[who.trait][occasion];
		return this.does(
			who,
			{ seconds: 2.4, gesture, hops, line: this.says(REACTIONS[who.trait][occasion].lines), eyes },
			thenAfter,
		);
	}

	public leaves(who: Guest): this {
		this.cues.push({ at: this.now, who: who.id, leaves: true });
		return this;
	}

	public goes(who: Guest, goes: Part, seconds: number): this {
		this.cues.push({ at: this.now, who: who.id, goes });
		this.now += seconds;
		return this;
	}

	public done(id: SceneId, cast: ReadonlyArray<Part>, result?: Scene["result"]): Scene {
		return { id, cast, cues: this.cues, length: this.now + 1.6, result };
	}
}

const act = (seconds: number, gesture?: Act["gesture"], line?: string, more: Partial<Act> = {}): Act => ({
	seconds,
	gesture,
	line,
	...more,
});

function partAt(id: number, spotId: string, prop?: Prop): Part {
	const { x, z, facing, prop: usual } = spotOf(spotId)!;
	return { id, at: { x, z }, facing, prop: prop ?? usual, spot: spotId };
}

const isFree = (room: Room, spotId: string, cast: ReadonlyArray<Guest>): boolean => {
	const spot = spotOf(spotId)!;
	const ids = cast.map((each) => each.id);
	return room.guests.every(
		(each) => ids.includes(each.id) || (each.spot !== spotId && distance(whereTo(each), spot) >= 2.3),
	);
};

/** Open floor, for whatever needs no furniture. The first with room for everybody is where it happens. */
const FLOORS: ReadonlyArray<Point> = [
	{ x: 57, z: -104 },
	{ x: 52, z: -118 },
	{ x: 71, z: -98 },
	{ x: 66, z: -121 },
	{ x: 47, z: -102 },
];

/** Where each of them stands, seen from the middle of a free piece of floor. */
function onTheFloor(room: Room, people: ReadonlyArray<readonly [Guest, Point]>): Array<Point> | undefined {
	const ids = people.map(([{ id }]) => id);
	const crowd = { guests: room.guests.filter(({ id }) => !ids.includes(id)), boss: room.boss };
	for (const { x, z } of FLOORS) {
		const places = people.map(([, off]) => ({ x: x + off.x, z: z + off.z }));
		if (places.every((at, index) => isClear(at) && hasRoom(at, ids[index], crowd))) return places;
	}
	return undefined;
}

/** Around the jukebox, the best places first. */
const DANCE_FLOOR = ["jukebox", "dance left", "dance right"];
const MORE_FLOOR: ReadonlyArray<Point> = [
	{ x: 44.6, z: -101.4 },
	{ x: 40.6, z: -102.2 },
	{ x: 46, z: -97.4 },
	{ x: 48.4, z: -103 },
];

interface Place extends Point {
	readonly facing: number;
	readonly spot?: string;
}

/** Room to dance for everybody, and for the Boss too when they are standing right there. */
function onTheDanceFloor(room: Room, people: ReadonlyArray<Guest>): Array<Place> | undefined {
	const music = spotOf("jukebox")!;
	const ids = people.map(({ id }) => id);
	const crowd = { guests: room.guests.filter(({ id }) => !ids.includes(id)), boss: room.boss };
	const all: Array<Place> = [
		...DANCE_FLOOR.map((id): Place => ({ ...spotOf(id)!, spot: id })),
		...MORE_FLOOR.map((at): Place => ({ ...at, facing: facingTo(at, room.boss?.at ?? music) })),
	];
	const out = new Array<Place>();
	for (const at of all) {
		if (out.size() === people.size()) break;
		if (isClear(at) && hasRoom(at, 0, crowd) && out.every((each) => distance(each, at) >= BESIDE)) out.push(at);
	}
	return out.size() === people.size() ? out : undefined;
}

const argue = (a: Guest, b: Guest) => a.quarrels.includes(b.id) || b.quarrels.includes(a.id);
const close = (a: Guest, b: Guest) => a.friends.includes(b.id) || b.friends.includes(a.id);

/** Who somebody would spend an hour with. Friends first, and never whoever they argue with. */
function companions(me: Guest, all: ReadonlyArray<Guest>, most: number, rng: Rng): Array<Guest> {
	const list = all.filter(
		(each) => each.id !== me.id && !argue(me, each) && (each.trait !== "loner" || close(me, each)),
	);
	const wish = new Map<number, number>();
	for (const each of list) wish.set(each.id, rng.nextNumber() + (close(me, each) ? 1.5 : 0));
	list.sort((a, b) => wish.get(a.id)! > wish.get(b.id)!);
	return list.filter((_, index) => index < most);
}

/** How somebody takes their turn. This is where people who play the same game differ the most. */
function turn(tale: Script, who: Guest, other: Guest, kind: "dominoes" | "darts", good: boolean, rng: Rng): void {
	const { trait } = who;
	const before: Partial<Record<TraitId, () => void>> = {
		cautious: () =>
			tale.does(who, act(1, "look round", tale.says(["Don't look at my side.", "Eyes on your own."]))),
		showoff: () =>
			tale.does(who, act(0.9, "bow", tale.says(["Trick shot. Watch.", "With my eyes closed.", "And now..."]))),
		sleepyhead: () => {
			tale.does(who, act(2.4, "dozing", tale.says(["Zzz..."])));
			const line = tale.says(["Your turn. Hey. HEY.", "You're up. Wake up."]);
			tale.does(other, act(1, "nudge", line, { eyes: who.id }));
			tale.reacts(who, "woken", other.id);
			// The next piece, right under their nose. As a hint.
			if (kind === "dominoes") tale.does(other, act(0.9, "place", undefined, { effect: "push", eyes: who.id }));
		},
		greedy: () =>
			tale.does(who, act(1.4, "count", tale.says(["That's eleven for me. Twelve.", "Let me check that score."]))),
		scaredy: () => tale.does(who, act(1, "tremble", tale.says(["Everybody's looking!", "What if I miss?"]))),
		chatterbox: () => {
			const line = tale.says(["This reminds me of my uncle.", "So, funny thing about this one."]);
			tale.does(who, act(1.8, "chatting", line));
		},
		prankster: () => {
			tale.does(who, act(0.8, "point", tale.says(["What's that behind you?"]), { eyes: other.id }), 0.5);
			tale.does(other, act(1, "look round"), 0.8);
		},
		quick: () => tale.does(who, act(0.4, "tap foot")),
		copycat: () => tale.does(who, act(0.9, "mimic", undefined, { eyes: other.id })),
		grudge: () => tale.does(who, act(1.4, "watching you", undefined, { eyes: other.id })),
	};
	before[trait]?.();
	const aims = trait === "quick" ? 0.3 : trait === "steady" || trait === "cautious" ? 1.8 : 1.1;
	tale.does(who, act(aims, kind === "darts" ? "aim dart" : "think"));
	if (kind === "darts") tale.does(who, act(0.9, "throw", undefined, { effect: good ? "dart good" : "dart bad" }));
	else if (trait === "hothead") tale.does(who, act(1, "thump", tale.says(["HA!", "TAKE that."]), { effect: "slam" }));
	else tale.does(who, act(0.9, "place", undefined, { effect: "tile" }));
	// Half a second later the other one has seen it, too.
	tale.wait(0.45);
	if (kind === "dominoes") tale.does(other, act(1, trait === "hothead" ? "startled" : "look down"), 0.6);
	else
		tale.does(
			other,
			act(1.4, good ? "slow clap" : pick(["shrug", "laugh"] as const, rng), undefined, { eyes: who.id }),
			1,
		);
}

function play(tale: Script, a: Guest, b: Guest, kind: "dominoes" | "darts", rng: Rng): Scene["result"] {
	const first = rng.nextNumber() < 0.5;
	tale.does(b, act(1.4, "nod", undefined, { eyes: a.id }), 0.5);
	// Whoever wins has just done something to deserve it.
	turn(tale, a, b, kind, rng.nextNumber() < 0.5, rng);
	turn(tale, b, a, kind, !first, rng);
	turn(tale, a, b, kind, first, rng);
	const [winner, loser] = first ? [a, b] : [b, a];
	tale.reacts(winner, "win", loser.id);
	tale.reacts(loser, "lose", winner.id, 1.8);
	return { winner: winner.id, loser: loser.id };
}

/** What it was about, always. */
const QUARRELS: ReadonlyArray<readonly [string, string, string, string]> = [
	["YOU said Tuesday.", "I said THURSDAY.", "You wrote Tuesday. On my HAND.", "That was a phone number!"],
	["Who ate my sandwich?", "Which sandwich?", "The one with my NAME on it.", "It said 'Do not eat'. Not a name."],
	[
		"You had the key last.",
		"I GAVE you the key.",
		"You gave me a bottle opener.",
		"...it opened the door, didn't it?",
	],
	["You parked on my foot.", "Your foot was in my SPOT.", "Feet don't have spots!", "Mine do. Ask anybody."],
];

type Maker = (lead: Guest, others: ReadonlyArray<Guest>, room: Room, rng: Rng) => Scene | undefined;

const MAKERS: Record<SceneId, Maker> = {
	pool: (lead, others, room, rng) => {
		const [other] = companions(lead, others, 1, rng);
		if (other === undefined) return undefined;
		const cast = [lead, other];
		if (!isFree(room, "table near", cast) || !isFree(room, "table far", cast)) return undefined;
		// Nobody knows how this ends. The balls really roll.
		return {
			id: "pool",
			cast: [partAt(lead.id, "table near"), partAt(other.id, "table far")],
			cues: [],
			length: math.huge,
			plays: [lead.id, other.id],
		};
	},
	dominoes: (lead, others, room, rng) => {
		const seats = ["game west", "game east", "game south"];
		const people = [lead, ...companions(lead, others, 2, rng)];
		if (people.size() < 2 || !seats.every((seat) => isFree(room, seat, people))) return undefined;
		const [a, b, third] = people;
		const tale = new Script(rng);
		if (third !== undefined) tale.does(third, act(20, "think", undefined, { eyes: a.id }), 0);
		const result = play(tale, a, b, "dominoes", rng);
		if (third !== undefined) tale.reacts(third, "applause", result!.winner, 1.4);
		return tale.done(
			"dominoes",
			people.map(({ id }, index) => partAt(id, seats[index])),
			result,
		);
	},
	darts: (lead, others, room, rng) => {
		const [other] = companions(lead, others, 1, rng);
		if (other === undefined) return undefined;
		const board = spotOf("darts")!;
		const waits = { x: board.x - 1.4, z: board.z - 3.4 };
		const cast = [lead, other];
		if (!isFree(room, "darts", cast) || !isClear(waits)) return undefined;
		if (!hasRoom(waits, other.id, { guests: room.guests.filter(({ id }) => id !== lead.id), boss: room.boss }))
			return undefined;
		const tale = new Script(rng);
		const result = play(tale, lead, other, "darts", rng);
		return tale.done(
			"darts",
			[partAt(lead.id, "darts"), { id: other.id, at: waits, facing: 72, prop: "dart" }],
			result,
		);
	},
	story: (lead, others, room, rng) => {
		const talks = lead.trait === "chatterbox" || lead.trait === "showoff" || rng.nextNumber() < 0.25;
		const people = companions(lead, others, 3, rng);
		if (!talks || people.size() < 2) return undefined;
		const angles = [-35, 0, 35];
		const spots: Array<readonly [Guest, Point]> = [[lead, { x: 0, z: 2.4 }]];
		people.forEach((each, index) => {
			spots.push([each, ahead({ at: { x: 0, z: 2.4 }, facing: angles[index] }, 4.6)]);
		});
		const places = onTheFloor(room, spots);
		if (places === undefined) return undefined;
		const cast = spots.map(([{ id }], index): Part => {
			const at = places[index];
			return { id, at, facing: index === 0 ? 0 : facingTo(at, places[0]), prop: "none" };
		});
		const [opening, middlePart, ending] = pick(
			[
				["So I open the door, right...", "...and there's a GOOSE.", "...and THAT'S why I don't own a boat."],
				[
					"It was raining. Sideways.",
					"So I'm holding the ladder, and...",
					"...and that's why the ladder has a name.",
				],
				["Nobody believes this one.", "...forty sandwiches. FORTY.", "...and we never found the hat."],
			] as const,
			rng,
		);
		const tale = new Script(rng);
		for (const each of people) tale.does(each, act(2, undefined, undefined, { eyes: lead.id }), 0);
		tale.does(lead, act(4, "chatting", opening, { eyes: people[0].id }), 3.4);
		tale.does(people[0], act(1.4, "nod"), 0.6);
		tale.does(lead, act(4, "chatting", middlePart, { eyes: people[1].id }), 3);
		// One after the other they remember something they had to do.
		people.forEach((each, index) => {
			if (index === 0) return;
			const excuse = pick(
				["I think I hear the phone.", "I left something on. Somewhere.", "Hold that thought."],
				rng,
			);
			tale.does(each, act(1.2, "look round", index === 1 ? excuse : undefined), 1.1).leaves(each);
			tale.wait(0.8);
		});
		tale.does(lead, act(3, "open arms", ending, { eyes: people[0].id }), 2.4);
		tale.reacts(people[0], "applause", lead.id);
		tale.does(lead, act(2, "bow"));
		return tale.done("story", cast);
	},
	dance: (lead, others, room, rng) => {
		const likes = (each: Guest) => each.trait !== "loner" && each.trait !== "grudge" && each.trait !== "cautious";
		if (!likes(lead)) return undefined;
		const people = [lead, ...companions(lead, others.filter(likes), 2, rng)];
		const places = onTheDanceFloor(room, people);
		if (people.size() < 2 || places === undefined) return undefined;
		const steps: Partial<Record<TraitId, Act["gesture"]>> = {
			...{ showoff: "shimmy", hothead: "pump", quick: "twist", sleepyhead: "sway", steady: "nod" },
			...{ scaredy: "two left feet", loyal: "side step", chatterbox: "side step", greedy: "sway" },
		};
		const lit = steps[lead.trait] ?? "twist";
		const tale = new Script(rng);
		const byIt = distance(places[0], spotOf("jukebox")!) < 1;
		const cry = tale.says(["This one. THIS one.", "Turn it up."]);
		tale.does(lead, act(1, byIt ? "reach" : "cheering", cry, { effect: byIt ? "next song" : undefined }), 1);
		tale.does(lead, act(9, lit), 0.9);
		const [, second, third] = people;
		// The second one joins in with steps of their own, or with somebody else's.
		const copies = second.trait === "copycat" || rng.nextNumber() < 0.3;
		tale.does(
			second,
			act(9, copies ? "two left feet" : (steps[second.trait] ?? "side step"), undefined, { eyes: lead.id }),
			0.8,
		);
		// The third one watches for a while before they dare.
		if (third !== undefined) {
			tale.does(third, act(2.6, "slow clap", undefined, { eyes: lead.id }), 2.6);
			tale.does(third, act(5, steps[third.trait] ?? "side step"), 0.6);
		}
		if (copies)
			tale.does(lead, act(1.6, "laugh", tale.says(["Other left! OTHER left!"]), { eyes: second.id }), 1.4);
		tale.does(lead, act(4, lit), 1.2);
		const joker = people.find((each) => each.trait === "prankster");
		const sleeper = people.find((each) => each.trait === "sleepyhead");
		if (joker !== undefined) {
			tale.does(joker, act(1.2, "reach", "Oops.", { effect: "stop song" }), 0.7);
			for (const each of people) if (each !== joker) tale.reacts(each, "fright", joker.id, 0.6);
			tale.wait(0.8).does(joker, act(1.4, "laugh"));
		} else if (sleeper !== undefined) {
			tale.does(sleeper, act(4, "dozing", "Zzz..."), 2.4);
			const awake = people.find((each) => each !== sleeper)!;
			tale.does(awake, act(1, "nudge", "Asleep. On the BEAT.", { eyes: sleeper.id })).reacts(sleeper, "woken");
		} else {
			tale.wait(1);
			tale.does(lead, act(1, "bow"), 0.6);
			for (const each of people) if (each !== lead) tale.reacts(each, "applause", lead.id, 0.7);
		}
		return tale.done(
			"dance",
			people.map(({ id }, index): Part => {
				const { x, z, facing, spot } = places[index];
				return { id, at: { x, z }, facing, prop: "none", spot };
			}),
		);
	},
	coffee: (lead, others, room, rng) => {
		// Whoever was carried out once, and Loyal ones for no reason at all.
		const owes = others.find((each) => lead.savedBy?.includes(each.id));
		const friend = owes ?? (lead.trait === "loyal" ? companions(lead, others, 1, rng)[0] : undefined);
		if (friend === undefined || !isFree(room, "counter right", [lead])) return undefined;
		const to = whereTo(friend);
		const at = beside({ id: lead.id, at: spotOf("counter right")! }, to, room, BESIDE);
		if (at === undefined) return undefined;
		const tale = new Script(rng);
		tale.does(lead, act(2, "place", undefined, { prop: "cup" }));
		tale.goes(lead, { id: lead.id, at, facing: facingTo(at, to), prop: "cup" }, 1);
		const words =
			owes !== undefined
				? ["You carried me. I carry coffee.", "Two sugars. I remember."]
				: ["You looked thirsty.", "On the house. It's our house."];
		tale.does(lead, act(1.6, "offer", pick(words, rng), { eyes: friend.id }), 1);
		tale.does(lead, act(1, undefined, undefined, { prop: "none" }), 0);
		tale.does(
			friend,
			act(6, "sip", pick(["That's... coffee. Technically.", "You're the best. It's terrible."], rng), {
				prop: "cup",
				eyes: lead.id,
			}),
			2.6,
		);
		tale.does(lead, act(1.4, "nod"));
		const { x, z } = to;
		return tale.done("coffee", [
			partAt(lead.id, "counter right"),
			{
				id: friend.id,
				at: { x, z },
				facing: spotOf(friend.spot)?.facing ?? friend.facing,
				prop: "none",
				spot: friend.spot,
				stays: true,
			},
		]);
	},
	lesson: (lead, others, room, rng) => {
		const teacher = others.find((each) => each.id === lead.mentor);
		if (teacher === undefined) return undefined;
		const places = onTheFloor(room, [
			[teacher, { x: -1.7, z: 0 }],
			[lead, { x: 1.7, z: 0 }],
		]);
		if (places === undefined) return undefined;
		const [west, east] = places;
		const tale = new Script(rng);
		const shown = habitOf(teacher.story, "steady", rng)[0] ?? act(3, "nod");
		tale.does(teacher, act(1.4, "point", pick(["Watch. Once.", "This is how it's done."], rng), { eyes: lead.id }));
		tale.does(teacher, { ...shown, seconds: 3, prop: undefined });
		tale.does(lead, { seconds: 3, gesture: shown.gesture, line: "Like this?" });
		tale.reacts(lead, lead.trait === "copycat" ? "win" : "applause", teacher.id);
		tale.does(teacher, act(1.6, "nod", pick(["Close enough.", "Better than I was."], rng), { eyes: lead.id }));
		return tale.done("lesson", [
			{ id: teacher.id, at: west, facing: 60, prop: "none" },
			{ id: lead.id, at: east, facing: -60, prop: "none" },
		]);
	},
	argument: (lead, others, room, rng) => {
		const other = others.find((each) => argue(lead, each));
		if (other === undefined) return undefined;
		const places = onTheFloor(room, [
			[lead, { x: -2.7, z: 0 }],
			[other, { x: 2.7, z: 0 }],
		]);
		if (places === undefined) return undefined;
		const [west, east] = places;
		const tale = new Script(rng);
		// One thing, from beginning to end. Neither of them hears the other.
		const [says, denies, insists, ends] = pick(QUARRELS, rng);
		const at = (each: Guest): Partial<Act> => ({ eyes: each.id });
		tale.does(lead, act(1.5, "point", says, at(other)), 1.9);
		tale.does(other, act(1.5, "open arms", denies, at(lead)), 1.9);
		tale.does(lead, act(1.4, lead.trait === "hothead" ? "stamp" : "count", insists, at(other)), 1.9);
		const judge = room.guests.find(
			(each) => each.story === "boxing door" && each !== lead && each !== other && isInHall(each.at),
		);
		const scores = judge !== undefined && judge.engaged !== true ? judge : undefined;
		if (scores !== undefined)
			tale.does(scores, act(2.2, "score card", "Seven. Both of you.", { prop: "card", eyes: lead.id }), 1.6);
		tale.does(other, act(1.4, other.trait === "hothead" ? "stamp" : "brush off", ends, at(lead)), 1.7);
		if (scores !== undefined) tale.does(scores, act(0.2, undefined, undefined, { prop: "none" }), 0);
		// Backs turned, and nobody says another word. But one of them does look round.
		tale.does(lead, act(4, "sulk"), 0.5).does(other, act(4, "sulk"), 1.6);
		tale.does(lead, act(1.2, "collar up", undefined, at(other)), 1.6);
		return tale.done("argument", [
			{ id: lead.id, at: west, facing: 90, prop: "none" },
			{ id: other.id, at: east, facing: -90, prop: "none" },
		]);
	},
	truce: (lead, others, room, rng) => {
		const other = others.find((each) => lead.madeUp?.includes(each.id));
		if (other === undefined || argue(lead, other)) return undefined;
		const places = onTheFloor(room, [
			[lead, { x: -1.5, z: 0 }],
			[other, { x: 1.5, z: 0 }],
		]);
		if (places === undefined) return undefined;
		const [west, east] = places;
		const tale = new Script(rng);
		const words = pick(
			[
				["Half my sandwich?", "...the big half?"],
				["You were right. A little.", "Say that again. Louder."],
				["So. Tuesday.", "Tuesday. We never speak of it."],
			] as const,
			rng,
		);
		tale.does(lead, act(1.6, "offer", words[0], { eyes: other.id }));
		tale.does(other, act(1.4, "think", undefined, { eyes: lead.id }));
		tale.does(other, act(1.6, "offer", words[1], { eyes: lead.id }));
		tale.does(lead, act(1.4, "laugh"), 0.3).does(other, act(1.4, "laugh"));
		return tale.done("truce", [
			{ id: lead.id, at: west, facing: 90, prop: "none" },
			{ id: other.id, at: east, facing: -90, prop: "none" },
		]);
	},
	payback: (lead, others, room, rng) => {
		const joker = others.find((each) => each.trait === "prankster");
		if (joker === undefined || lead.trait === "prankster" || argue(lead, joker)) return undefined;
		const to = whereTo(joker);
		const { facing } = spotOf(joker.spot) ?? joker;
		const at = ahead({ at: to, facing }, -BESIDE + 0.6);
		if (!isClear(at) || !hasRoom(at, lead.id, room)) return undefined;
		const tale = new Script(rng);
		tale.does(lead, act(0.7, "sneaking", pick(["BOO yourself!", "How does it feel?!"], rng)), 0.35);
		tale.reacts(joker, "fright", lead.id, 1.4);
		tale.does(lead, act(1.6, "laugh", undefined, { eyes: joker.id }), 1);
		tale.does(joker, act(1.4, "clap", "Respect.", { eyes: lead.id }));
		return tale.done("payback", [
			{ id: lead.id, at, facing, prop: "none", sneaks: true },
			{ id: joker.id, at: to, facing, prop: "none", spot: joker.spot, stays: true },
		]);
	},
	"wake up": (lead, others, room, rng) => {
		const sleeper = others.find((each) => each.asleep === true);
		if (sleeper === undefined || lead.asleep === true) return undefined;
		const to = whereTo(sleeper);
		const at = beside(lead, to, room, BESIDE - 0.8);
		if (at === undefined) return undefined;
		const tale = new Script(rng);
		tale.does(
			lead,
			act(1, "nudge", pick(["Hey. You're drooling.", "Fire! ...Just checking.", "Lunch!"], rng), {
				eyes: sleeper.id,
			}),
		);
		tale.wait(0.8).does(lead, act(1, "nudge", undefined, { eyes: sleeper.id }));
		tale.reacts(sleeper, "woken", lead.id, 1.6);
		tale.does(lead, act(1.2, "shrug")).does(sleeper, act(4, "dozing"), 1);
		return tale.done("wake up", [
			{ id: lead.id, at, facing: facingTo(at, to), prop: "none" },
			{
				id: sleeper.id,
				at: to,
				facing: spotOf(sleeper.spot)?.facing ?? sleeper.facing,
				prop: "none",
				spot: sleeper.spot,
				stays: true,
			},
		]);
	},
	company: (lead, others, room, rng) => {
		if (lead.trait !== "scaredy") return undefined;
		const [friend] = companions(lead, others, 1, rng);
		if (friend === undefined) return undefined;
		const cast = [lead, friend];
		if (!isFree(room, "counter", cast) || !isFree(room, "counter right", cast)) return undefined;
		const tale = new Script(rng);
		tale.does(
			lead,
			act(1.4, "look round", pick(["It's dark behind the counter.", "Is it safe? Is it?"], rng), {
				eyes: friend.id,
			}),
		);
		tale.does(
			friend,
			act(1.4, "nod", pick(["It's a coffee machine.", "I'm right here. Drink."], rng), { eyes: lead.id }),
		);
		tale.does(lead, act(3, "sip", undefined, { prop: "cup" }), 2);
		tale.does(lead, act(1.2, "startled", "It GURGLED!", { hops: true }), 1);
		tale.does(friend, act(1.6, "laugh", undefined, { eyes: lead.id }));
		return tale.done("company", [partAt(lead.id, "counter right"), partAt(friend.id, "counter")]);
	},
};

export const SCENE_IDS: ReadonlyArray<SceneId> = [
	"pool",
	"dominoes",
	"darts",
	"story",
	"dance",
	"coffee",
	"lesson",
	"argument",
	"truce",
	"payback",
	"wake up",
	"company",
];

/** Who can be part of something now. */
export function available({ guests }: Room): Array<Guest> {
	return guests.filter((each) => each.busy !== true && each.engaged !== true && isInHall(each.at));
}

/** One particular scene, started by one particular person. */
export function stage(id: SceneId, lead: Guest, room: Room, rng: Rng): Scene | undefined {
	return MAKERS[id](
		lead,
		available(room).filter((each) => each.id !== lead.id),
		room,
		rng,
	);
}

/** Something for a few people to do together, not the same as last time when there is a choice. */
export function nextScene(room: Room, rng: Rng, last: ReadonlyArray<SceneId>): Scene | undefined {
	const people = available(room);
	if (people.size() < 2) return undefined;
	const wish = new Map<SceneId, number>();
	for (const id of SCENE_IDS) wish.set(id, rng.nextNumber() + (last.includes(id) ? 1 : 0));
	const order = [...SCENE_IDS].sort((a, b) => wish.get(a)! < wish.get(b)!);
	const start = rng.nextInteger(0, people.size() - 1);
	for (const id of order) {
		for (let i = 0; i < people.size(); i++) {
			const scene = stage(id, people[(start + i) % people.size()], room, rng);
			if (scene !== undefined) return scene;
		}
	}
	return undefined;
}
