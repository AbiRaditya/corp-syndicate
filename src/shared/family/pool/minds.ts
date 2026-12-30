/**
 * How each kind of person plays pool. Not only how well: what they go for, how
 * long they take, how hard they hit, and what the other one's luck does to
 * them. It is the same in a game with the Boss and in one among themselves.
 */

import { TraitId } from "shared/family/familyTypes";
import { Act } from "shared/family/home/solo";
import { anyPlace, Line, linesFor, placeFor, trueBank } from "shared/family/pool/aim";
import {
	along,
	Ball,
	dot,
	END,
	FASTEST,
	Flat,
	long,
	minus,
	OUTER,
	Roll,
	SIDE,
	sightAlong,
	Stroke,
	unit,
	WHITE,
} from "shared/family/pool/physics";
import { Frame, HEAD_LINE, judge, ownBalls, targetsOf, Turn } from "shared/family/pool/rules";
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
	/** How many shots they picture to the end before they choose one. Most people picture none. */
	readonly pictures: number;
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
		...{ pictures: 4, slip: 0.34, force: 0.95, thinks: [2.6, 3.6], taste: "easy" },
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
		...{ pictures: 0, slip: 0.62, force: 1.12, thinks: [0.1, 0.3], taste: "quickest" },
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
		...{ pictures: 3, slip: 0.36, force: 1, thinks: [1.4, 1.5], taste: "easy" },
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
		...{ pictures: 0, slip: 0.62, force: 1.6, thinks: [0.5, 0.9], taste: "easy" },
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
		...{ pictures: 1, slip: 0.46, force: 1, thinks: [1, 1.6], taste: "easy" },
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
		...{ pictures: 0, slip: 0.55, force: 1, thinks: [1, 1.6], taste: "easy" },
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
		...{ pictures: 6, slip: 0.2, force: 0.97, thinks: [1, 1.8], taste: "easy" },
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
		...{ pictures: 2, slip: 0.72, force: 1.04, thinks: [1.2, 2], taste: "easy" },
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
		...{ pictures: 0, slip: 0.5, force: 1.06, thinks: [1, 1.6], taste: "quickest" },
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
		...{ pictures: 0, slip: 0.36, force: 1.05, thinks: [1.2, 1.8], taste: "bank" },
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
		...{ pictures: 1, slip: 0.52, force: 0.97, thinks: [1.2, 2], taste: "easy" },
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
		...{ pictures: 0, slip: 0.58, force: 1, thinks: [0.9, 1.5], taste: "any" },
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
		...{ pictures: 0, slip: 0.55, force: 1, thinks: [1.4, 2.2], taste: "any" },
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
		...{ pictures: 0, slip: 0.8, force: 0.95, thinks: [0.8, 1.2], taste: "any" },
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
	readonly stroke: Stroke;
	/** Where they put the white ball first, when it is in hand. */
	readonly from?: Flat;
	readonly banks: boolean;
	/** Only meant to leave the other one nothing. */
	readonly safe: boolean;
	/** The pocket they mean, by its number. */
	readonly pocket?: number;
	/** Hit so hard that it leaves the table. */
	readonly flies: boolean;
}

/** Loyal ones never quite manage to stay ahead. */
function isAhead(frame: Frame, me: Turn): boolean {
	const other: Turn = me === 0 ? 1 : 0;
	return frame.groups !== undefined && ownBalls(frame, me).size() < ownBalls(frame, other).size();
}

/** Nobody misses for ever. Everybody but a Hothead gets their eye in after a while. */
const EYE_IN = 0.09;

/** In degrees, with everything that has happened so far. */
export function errorOf(trait: TraitId, temper: Temper, ahead: boolean): number {
	const slip = MINDS[trait].slip * (trait === "hothead" ? 1 : math.max(0.4, 1 - temper.misses * EYE_IN));
	if (trait === "hothead") return slip * (1 + math.min(temper.misses, 4) * 0.6);
	if (trait === "grudge") return math.max(0.22, slip - temper.suffered * 0.1);
	if (trait === "scaredy" && temper.startled) return slip * 3;
	if (trait === "loyal" && ahead) return slip * 4;
	if (trait === "copycat" && temper.seen > 0) return 0.3 + (1 - temper.seenIn / temper.seen) * 0.6;
	return slip;
}

function forceOf(trait: TraitId, temper: Temper): number {
	const { force } = MINDS[trait];
	if (trait === "hothead") return force + math.min(temper.misses, 4) * 0.25;
	if (trait === "copycat") return 0.7 + temper.lastForce * 0.8;
	return force;
}

function worth(line: Line, taste: Taste, rng: Rng): number {
	const { banks, far, full, toPocket } = line;
	const easy = full * 1.6 - toPocket * 0.34 - far * 0.08 - (banks ? 2.5 : 0);
	if (taste === "bank") return (banks ? 3 : 0) + easy * 0.5;
	if (taste === "quickest") return -toPocket + full * 0.8 - (banks ? 6 : 0);
	if (taste === "any") return easy + rng.nextNumber();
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
/** Hard enough to send something to a cushion, which it has to. */
const SAFE_SPEED = 6.5;
const BREAK_SPEED = 0.86;
/** On the middle, over it, and under it. */
const TIPS = [0, 0.6, -0.75] as const;
/** Backspin rubs off on the way there, so it takes more to bring the white ball back. */
const DRAW_FORCE = 1.3;

function broken(trait: TraitId, frame: Frame, temper: Temper, rng: Rng): Plan {
	const from = { x: (rng.nextNumber() - 0.5) * 1.6, z: HEAD_LINE + 0.15 + rng.nextNumber() * 0.4 };
	const front = frame.balls.reduce((near, each) => (each.id !== WHITE && each.z > near.z ? each : near), {
		...{ id: -1, x: 0, z: -END },
	});
	const way = turned(unit(minus(front, from)), wobble(rng) * MINDS[trait].slip);
	const speed = math.clamp(FASTEST * BREAK_SPEED * math.sqrt(forceOf(trait, temper)), 16, FASTEST);
	return {
		stroke: { x: way.x * speed, z: way.z * speed, side: 0, top: 0.1 },
		from,
		banks: false,
		safe: false,
		flies: false,
	};
}

/** How good the table looks for whoever is on after a shot, seen from who played it. */
function outlook(before: Frame, stroke: Stroke): number {
	const { again, foul, frame, own } = judge(before, new Roll(before.balls, stroke).finish());
	if (frame.winner !== undefined) return frame.winner === before.turn ? 20 : -20;
	if (foul !== undefined) return -6;
	if (!again) return -2;
	let best = -3;
	for (const line of linesFor(frame.balls, targetsOf(frame))) best = math.max(best, worth(line, "easy", NO_LUCK));
	return own + best;
}
const NO_LUCK = new Rng(1);
const SHOWS_MERCY = 0.4;

/**
 * The shot they are going to play. Some of them picture a few to the end first;
 * `rest` is called in between, so nobody else has to wait for them to think.
 */
export function planOf(trait: TraitId, start: Frame, temper: Temper, rng: Rng, rest: () => void = () => {}): Plan {
	if (start.breaks) return broken(trait, start, temper, rng);
	const { pictures, taste } = MINDS[trait];
	const targets = targetsOf(start);
	const from = start.inHand !== "no" ? (placeFor(start, targets) ?? anyPlace(start)) : undefined;
	const balls =
		from !== undefined
			? start.balls.map((each) => (each.id === WHITE ? { id: WHITE, ...from } : each))
			: start.balls;
	const frame: Frame = { ...start, balls, inHand: "no" };
	const off = errorOf(trait, temper, isAhead(frame, frame.turn)) * wobble(rng);
	const force = forceOf(trait, temper);

	const wish = new Map<Line, number>();
	const lines = linesFor(balls, targets, taste === "bank");
	for (const line of lines) wish.set(line, worth(line, taste, rng));
	lines.sort((a, b) => wish.get(a)! > wish.get(b)!);
	let best = lines[0] as Line | undefined;
	let top = trait === "showoff" ? -0.6 : 0;
	if (best?.banks === true) {
		const plain = lines.find(({ banks }) => !banks);
		// Now and then even a Showoff takes what is lying there.
		if (plain !== undefined && rng.nextNumber() < SHOWS_MERCY) best = plain;
		else best = trueBank(best, balls) ?? plain;
	} else if (pictures > 0 && best !== undefined) {
		// The easiest few, with the white ball going on, stopping or coming back.
		let most = -math.huge;
		let left = pictures;
		for (const line of lines) {
			for (const tip of TIPS) {
				if (left <= 0) break;
				left -= 1;
				rest();
				const { way } = line;
				const speed = tip < 0 ? line.speed * DRAW_FORCE : line.speed;
				const value =
					outlook(frame, { x: way.x * speed, z: way.z * speed, side: 0, top: tip }) + wish.get(line)! * 1.4;
				if (value > most) [best, top, most] = [line, tip, value];
			}
		}
	}

	// A Cautious one leaves a hard shot alone and rolls up behind something instead.
	const hard = best !== undefined && (best.full < 0.45 || best.banks || best.toPocket > 5);
	const safe = best === undefined || (trait === "cautious" && hard && temper.misses < MOST_SAFE);
	if (best === undefined || safe) {
		const way = turned(touch(balls, targets), off);
		const speed = best === undefined ? SAFE_SPEED * math.max(1, force) : SAFE_SPEED;
		return {
			stroke: { x: way.x * speed, z: way.z * speed, side: 0, top: 0 },
			from,
			banks: false,
			safe: true,
			flies: false,
		};
	}
	const flies = trait === "hothead" && temper.misses >= 2 && rng.nextNumber() < 0.2;
	const speed = math.clamp(best.speed * force * (top < 0 ? DRAW_FORCE : 1), 2.5, FASTEST * 0.75);
	const way = turned(best.way, off);
	const { banks, pocket } = best;
	return { stroke: { x: way.x * speed, z: way.z * speed, side: 0, top }, from, banks, pocket, safe: false, flies };
}

/** Where a Prankster would rather have one of their own balls: a little closer to the pocket. */
export function cheatOf(frame: Frame): { readonly from: Ball; readonly to: Ball } | undefined {
	const { balls, groups, turn } = frame;
	if (groups === undefined) return undefined;
	for (const from of ownBalls(frame, turn)) {
		const to = { id: from.id, x: (from.x > 0 ? 1 : -1) * (SIDE - 0.42), z: (from.z > 0 ? 1 : -1) * (END - 0.46) };
		const free = balls.every((each) => each.id === from.id || long(minus(each, to)) > 0.5);
		if (free && long(minus(from, to)) > 0.9) return { from, to };
	}
	return undefined;
}

/** As far from the table as somebody leaning over it stands. */
const STANDS_OFF = 1.6;

/** Where to stand for a shot: right behind the white ball, or as near to that as there is room. */
export function standFor(white: Flat, way: Flat, isFree: (at: Flat) => boolean = () => true): Flat {
	const wide = OUTER.x + STANDS_OFF;
	const deep = OUTER.z + STANDS_OFF;
	const back = { x: -way.x, z: -way.z };
	const toSide = math.abs(back.x) > 0.001 ? (wide * math.sign(back.x) - white.x) / back.x : math.huge;
	const toEnd = math.abs(back.z) > 0.001 ? (deep * math.sign(back.z) - white.z) / back.z : math.huge;
	const wanted = along(white, back, math.min(toSide, toEnd));
	if (isFree(wanted)) return wanted;
	let best = wanted;
	let least = math.huge;
	for (const x of [-wide, 0, wide])
		for (const z of [-deep, -3, 0, 3, deep]) {
			const at = { x, z };
			// On the outside, and not on the table.
			if (math.abs(x) < wide && math.abs(z) < deep) continue;
			const gap =
				long(minus(at, wanted)) + (isFree(at) ? 0 : 20) + (dot(unit(minus(at, white)), way) > 0.5 ? 6 : 0);
			if (gap < least) [best, least] = [at, gap];
		}
	return best;
}
