/**
 * How each kind of person plays pool. Not only how well: what they go for, how
 * long they take, how hard they hit, and what the other one's luck does to
 * them. It is the same in a game with the Boss and in one among themselves.
 */

import { TraitId } from "shared/family/familyTypes";
import { Act } from "shared/family/home/solo";
import { Line, linesFor } from "shared/family/pool/aim";
import { along, Ball, dot, FASTEST, Flat, long, minus, sightAlong, unit, WHITE } from "shared/family/pool/physics";
import { Frame, ownBalls, targetsOf, Turn } from "shared/family/pool/rules";
import { Rng } from "shared/rng";

/** What they go for when there is more than one way. */
type Taste = "easy" | "bank" | "quickest" | "any";

export interface Mind {
	/** How far off they are, in degrees. */
	readonly slip: number;
	/** How hard they hit, against what is needed. */
	readonly force: number;
	/** Seconds between getting there and playing. */
	readonly thinks: readonly [number, number];
	readonly taste: Taste;
	/** In one line, for whoever wants to know what they are up against. */
	readonly plays: string;
	/** What they do before every shot. */
	readonly ritual: Act;
	readonly says: Readonly<Record<Moment, ReadonlyArray<string>>>;
}
/** About their own shot, about the other one's, and when they have to wait. */
export type Moment = "before" | "pot" | "miss" | "foul" | "theirPot" | "theirMiss" | "wait";

const act = (seconds: number, gesture: Act["gesture"]): Act => ({ seconds, gesture });

export const MINDS: Record<TraitId, Mind> = {
	cautious: {
		...{ slip: 0.6, force: 0.9, thinks: [2.6, 3.6], taste: "easy" },
		plays: "Looks at it from every side. Would rather leave you nothing.",
		ritual: act(1.6, "inspect"),
		says: {
			before: ["One look from this side.", "And one from that side."],
			pot: ["As calculated.", "No surprises. Good."],
			miss: ["The floor slopes. I checked.", "I planned for that. Almost."],
			foul: ["That was not in the plan."],
			theirPot: ["Risky. It went in. Still risky."],
			theirMiss: ["I wouldn't have tried that."],
			wait: ["Take your time. I do."],
		},
	},
	quick: {
		...{ slip: 1.3, force: 1.15, thinks: [0.1, 0.3], taste: "quickest" },
		plays: "Shoots before you have sat down. Good, until they're too fast.",
		ritual: act(0.3, "nod"),
		says: {
			before: ["Seen it.", "That one."],
			pot: ["Next.", "And again."],
			miss: ["Already forgotten.", "My hands were ahead of me."],
			foul: ["Too fast. Even for me."],
			theirPot: ["Nice. Go. Go!"],
			theirMiss: ["My turn, my turn."],
			wait: ["Any time today, Boss.", "I could've cleared it twice by now."],
		},
	},
	steady: {
		...{ slip: 0.75, force: 1, thinks: [1.4, 1.5], taste: "easy" },
		plays: "The same shot, every time. Nothing you do changes that.",
		ritual: act(1, "nod"),
		says: {
			before: [],
			pot: ["Mm-hm."],
			miss: ["Happens."],
			foul: ["Your table."],
			theirPot: ["Good shot."],
			theirMiss: ["Unlucky."],
			wait: ["No rush."],
		},
	},
	hothead: {
		...{ slip: 1, force: 1.35, thinks: [0.5, 0.9], taste: "easy" },
		plays: "Hits harder after every miss. And misses more.",
		ritual: act(0.8, "fume"),
		says: {
			before: ["GET in there.", "This one's going THROUGH the wall."],
			pot: ["YES! THAT'S how!", "Did you SEE that?!"],
			miss: ["That pocket MOVED.", "Who BUILT this table?!"],
			foul: ["I MEANT to do that!", "NOBODY say a WORD."],
			theirPot: ["LUCKY."],
			theirMiss: ["HA!"],
			wait: ["SHOOT ALREADY!"],
		},
	},
	loyal: {
		...{ slip: 0.9, force: 1, thinks: [1, 1.6], taste: "easy" },
		plays: "Plays well, until they're ahead of you.",
		ritual: act(0.9, "salute"),
		says: {
			before: ["May I, Boss?", "With your permission."],
			pot: ["Sorry, Boss.", "I'll slow down, Boss."],
			miss: ["Oh no. What a shame. Your turn.", "Look at that. I missed."],
			foul: ["All yours, Boss."],
			theirPot: ["THAT'S our Boss!", "Never in doubt."],
			theirMiss: ["The table's wrong, Boss. Not you.", "Wind. In here. Terrible."],
			wait: ["Take all the time you want, Boss."],
		},
	},
	copycat: {
		...{ slip: 1.2, force: 1, thinks: [1, 1.6], taste: "easy" },
		plays: "Plays exactly as well, and as hard, as you just did.",
		ritual: act(1.2, "mimic"),
		says: {
			before: ["You held it like this, right?", "Your shot. My turn."],
			pot: ["I did what you did!", "We're so good at this."],
			miss: ["That's how YOU did it!", "I copied the wrong bit."],
			foul: ["You never showed me that part."],
			theirPot: ["Wait. Do that again. Slower."],
			theirMiss: ["Note to self: not like that."],
			wait: ["I'm watching. I'm learning."],
		},
	},
	loner: {
		...{ slip: 0.45, force: 0.95, thinks: [1, 1.8], taste: "easy" },
		plays: "The best in the house. Hasn't told anybody.",
		ritual: act(1, "collar up"),
		says: {
			before: [],
			pot: ["Mm."],
			miss: ["Too many people."],
			foul: ["Hm."],
			theirPot: ["Not bad."],
			theirMiss: ["..."],
			wait: ["It's quieter without the talking."],
		},
	},
	grudge: {
		...{ slip: 1.5, force: 1.05, thinks: [1.2, 2], taste: "easy" },
		plays: "Gets better with every ball you pot. They're counting.",
		ritual: act(1.4, "watching you"),
		says: {
			before: ["This one's for March.", "I have a list. You're on it."],
			pot: ["That's one back.", "Crossed off."],
			miss: ["I'll remember this pocket."],
			foul: ["Somebody will pay for that."],
			theirPot: ["Noted.", "Oh, that's going on the board."],
			theirMiss: ["I'll allow it."],
			wait: ["I've waited since March. I can wait."],
		},
	},
	greedy: {
		...{ slip: 1.05, force: 1.1, thinks: [1, 1.6], taste: "quickest" },
		plays: "Always takes the nearest pocket. Counts out loud.",
		ritual: act(1.1, "flip coin"),
		says: {
			before: ["That one's mine. So is that one.", "Come to me..."],
			pot: ["Mine.", "One more for the collection."],
			miss: ["I want it back. The turn, not the ball."],
			foul: ["Does that cost me anything?"],
			theirPot: ["Are you going to KEEP that?"],
			theirMiss: ["Your loss. My gain."],
			wait: ["Time is money, Boss."],
		},
	},
	showoff: {
		...{ slip: 1, force: 1.1, thinks: [1.2, 1.8], taste: "bank" },
		plays: "Never takes the easy one. When it works, you'll hear about it.",
		ritual: act(1.5, "fix hair"),
		says: {
			before: ["Off the cushion. Watch.", "Ladies, gentlemen, Boss..."],
			pot: ["Hold your applause. Or don't.", "Somebody should paint that."],
			miss: ["The IDEA was beautiful.", "It's called style."],
			foul: ["A bold choice. By me."],
			theirPot: ["Straight in? How... sensible."],
			theirMiss: ["May I show you how it LOOKS?"],
			wait: ["I look good waiting, too."],
		},
	},
	scaredy: {
		...{ slip: 1.15, force: 0.95, thinks: [1.2, 2], taste: "easy" },
		plays: "Not bad at all. Unless you shoot hard and make them jump.",
		ritual: act(1.2, "tremble"),
		says: {
			before: ["Is this one all right? Can I?", "Nobody breathe."],
			pot: ["Was that me?!", "Please don't be angry."],
			miss: ["It looked at me!", "I heard something."],
			foul: ["I'm sorry I'm sorry I'm sorry."],
			theirPot: ["That was LOUD."],
			theirMiss: ["Oh good. I mean, oh no."],
			wait: ["I'll just be over here."],
		},
	},
	prankster: {
		...{ slip: 1.2, force: 1, thinks: [0.9, 1.5], taste: "any" },
		plays: "Watch the balls. Especially when they tell you to look away.",
		ritual: act(0.9, "snicker"),
		says: {
			before: ["Bet you can't look at the ceiling.", "Wait for it..."],
			pot: ["How did THAT get in there?", "Magic."],
			miss: ["I was aiming for you."],
			foul: ["Oops. Was that the white one?"],
			theirPot: ["That one had glue on it. How?"],
			theirMiss: ["I waxed your cue."],
			wait: ["Your shoelace. Made you look."],
		},
	},
	chatterbox: {
		...{ slip: 1.15, force: 1, thinks: [1.4, 2.2], taste: "any" },
		plays: "Talks through your shot, and through their own.",
		ritual: act(1.6, "chatting"),
		says: {
			before: ["This is just like the time with the goose.", "So I said to them, I said..."],
			pot: ["Anyway! Where was I?", "That reminds me!"],
			miss: ["I was telling a STORY.", "Never talk and shoot. I say it all the time."],
			foul: ["Funny thing about that..."],
			theirPot: ["Wait till I tell EVERYBODY."],
			theirMiss: ["My cousin does that. The other cousin."],
			wait: ["Don't mind me. So, my neighbor...", "Did I tell you about the mop?"],
		},
	},
	sleepyhead: {
		...{ slip: 1.7, force: 0.9, thinks: [0.8, 1.2], taste: "any" },
		plays: "Has to be woken up first. Plays better than they should.",
		ritual: act(1.4, "yawn"),
		says: {
			before: ["Which ones are mine?", "Mm. That one looks soft."],
			pot: ["Did it go in? Good. Night.", "I dreamed that."],
			miss: ["Five more minutes."],
			foul: ["I thought that was the pillow."],
			theirPot: ["Zzz... nice one."],
			theirMiss: ["Zzz."],
			wait: ["Zzz..."],
		},
	},
};

/** What a game does to somebody. */
export interface Temper {
	/** Misses in a row, for whoever takes that badly. */
	misses: number;
	/** Balls the other one has potted. */
	suffered: number;
	/** How hard the other one last hit, from 0 to 1, and how it went. */
	lastForce: number;
	seen: number;
	seenIn: number;
	/** Something made them jump. */
	startled: boolean;
	cheated: boolean;
}

export function calm(): Temper {
	return { misses: 0, suffered: 0, lastForce: 0.5, seen: 0, seenIn: 0, startled: false, cheated: false };
}

export interface Plan {
	/** Which way the white ball goes, and how fast. */
	readonly way: Flat;
	readonly speed: number;
	readonly banks: boolean;
	/** Hit so hard that it leaves the table. */
	readonly flies: boolean;
}

/** Loyal ones never quite manage to stay ahead. */
function isAhead(frame: Frame, me: Turn): boolean {
	const other: Turn = me === 0 ? 1 : 0;
	return ownBalls(me, frame.balls).size() < ownBalls(other, frame.balls).size();
}

/** Nobody misses for ever. Everybody but a Hothead gets their eye in after a while. */
const EYE_IN = 0.09;

/** In degrees, with everything that has happened so far. */
export function errorOf(trait: TraitId, temper: Temper, ahead: boolean): number {
	const slip = MINDS[trait].slip * (trait === "hothead" ? 1 : math.max(0.4, 1 - temper.misses * EYE_IN));
	if (trait === "hothead") return slip * (1 + math.min(temper.misses, 4) * 0.6);
	if (trait === "grudge") return math.max(0.5, slip - temper.suffered * 0.35);
	if (trait === "scaredy" && temper.startled) return slip * 3;
	if (trait === "loyal" && ahead) return slip * 4;
	if (trait === "copycat" && temper.seen > 0) return 0.6 + (1 - temper.seenIn / temper.seen) * 1.4;
	return slip;
}

function forceOf(trait: TraitId, temper: Temper): number {
	const { force } = MINDS[trait];
	if (trait === "hothead") return force + math.min(temper.misses, 4) * 0.25;
	if (trait === "copycat") return 0.7 + temper.lastForce * 0.8;
	return force;
}

function worth(line: Line, taste: Taste, rng: Rng): number {
	const { banks, far, full } = line;
	const easy = full * 2 - far * 0.14 - (banks ? 2.5 : 0);
	if (taste === "bank") return (banks ? 3 : 0) + full - far * 0.05;
	if (taste === "quickest") return -far - (banks ? 6 : 0) + full;
	if (taste === "any") return easy + rng.nextNumber() * 1.6;
	return easy;
}

function turned({ x, z }: Flat, degrees: number): Flat {
	const [sin, cos] = [math.sin(math.rad(degrees)), math.cos(math.rad(degrees))];
	return { x: x * cos - z * sin, z: x * sin + z * cos };
}

/** More often a little off than a lot. */
const wobble = (rng: Rng) => (rng.nextNumber() + rng.nextNumber() + rng.nextNumber() - 1.5) * 1.4;

/** With no way into a pocket, at least they touch one of their own. */
function touch(balls: ReadonlyArray<Ball>, targets: ReadonlyArray<Ball>): Flat {
	const white = balls.find(({ id }) => id === WHITE)!;
	const near = [...targets];
	near.sort((a, b) => long(minus(a, white)) < long(minus(b, white)));
	for (const each of near) {
		const straight = unit(minus(each, white));
		for (const off of [0, 3, -3, 6, -6]) {
			const way = turned(straight, off);
			if (sightAlong(balls, way)?.ball?.id === each.id) return way;
		}
	}
	return near.size() > 0 ? unit(minus(near[0], white)) : { x: 0, z: -1 };
}

/** Even a Cautious one has to try something after this many safe shots. */
const MOST_SAFE = 2;

/** The shot they are going to play. */
export function planOf(trait: TraitId, frame: Frame, temper: Temper, rng: Rng): Plan {
	const { taste } = MINDS[trait];
	const { balls, turn } = frame;
	const targets = targetsOf(frame);
	const lines = linesFor(balls, targets);
	let best: Line | undefined;
	let most = -math.huge;
	for (const line of lines) {
		const value = worth(line, taste, rng);
		if (value > most) [best, most] = [line, value];
	}
	const slip = errorOf(trait, temper, isAhead(frame, turn)) * wobble(rng);
	const force = forceOf(trait, temper);
	// A Cautious one leaves a hard shot alone and rolls up behind something instead.
	const hard = best !== undefined && (best.full < 0.5 || best.banks);
	const safe = trait === "cautious" && hard && temper.misses < MOST_SAFE;
	if (best === undefined || safe) {
		const speed = safe ? 4.2 : 7 * force;
		return { way: turned(touch(balls, targets), slip), speed, banks: false, flies: false };
	}
	const flies = trait === "hothead" && temper.misses >= 2 && rng.nextNumber() < 0.3;
	const speed = math.clamp(best.speed * force, 3, FASTEST);
	return { way: turned(best.way, slip), speed, banks: best.banks, flies };
}

/** Where a Prankster would rather have one of their own balls: a little closer to the pocket. */
export function cheatOf({ balls, turn }: Frame): { readonly from: Ball; readonly to: Ball } | undefined {
	const white = balls.find(({ id }) => id === WHITE);
	for (const from of ownBalls(turn, balls)) {
		const [x, z] = [from.x > 0 ? 1.7 : -1.7, from.z > 0 ? 3.7 : -3.7];
		const to = { id: from.id, x, z };
		const free = balls.every((each) => each.id === from.id || long(minus(each, to)) > 0.6);
		if (free && long(minus(from, to)) > 1 && white !== undefined) return { from, to };
	}
	return undefined;
}

/** Where to stand for a shot: behind the white ball, on the outside of the table. */
export function standFor(white: Flat, way: Flat, isFree: (at: Flat) => boolean = () => true): Flat {
	const places: ReadonlyArray<Flat> = [
		{ x: -4.8, z: -3 },
		{ x: -4.8, z: 0 },
		{ x: -4.8, z: 3 },
		{ x: 4.8, z: -3 },
		{ x: 4.8, z: 0 },
		{ x: 4.8, z: 3 },
		{ x: 0, z: -6.9 },
		{ x: 0, z: 6.9 },
	];
	const wanted = along(white, way, -6);
	let best = places[0];
	for (const each of places) {
		const value = (at: Flat) =>
			dot(unit(minus(at, white)), way) * 3 + long(minus(at, wanted)) * 0.2 + (isFree(at) ? 0 : 20);
		if (value(each) < value(best)) best = each;
	}
	return best;
}
