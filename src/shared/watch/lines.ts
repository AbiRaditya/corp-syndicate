/**
 * What people on watch say. Every line also tells the player what gave them
 * away, so nobody ever wonders why somebody turned round.
 */

import { Cause } from "shared/watch/attention";

type Lines = ReadonlyArray<string>;

/** Curious: they turn round, and say what they noticed. */
export const TURNS: Record<Cause, Lines> = {
	seen: ["Is somebody there?", "Huh? Who's that over there?", "That coat rack just moved."],
	dark: ["Something moved in that corner.", "Dark over there. Too dark.", "That shadow has a hat on."],
	running: ["Who's running?", "Nobody runs here. Nobody's paid to.", "Those are fast shoes."],
	steps: ["Is somebody behind me?", "I can hear you breathing. Ma?", "Those aren't my feet."],
	toss: ["What was that?", "Did I drop something?", "That came from over there."],
	noise: ["Now what?", "What's that racket?", "That's not supposed to make a noise."],
	fight: ["Is that a fight?", "What's going on over there?", "That sounded expensive."],
	shot: ["That was a gun!"],
	poke: ["Hey! Hands off!"],
	sleeper: ["Is he... asleep?", "Get up. The foreman's coming."],
	fallen: ["Man down!"],
	clothes: ["Do I know you?", "You're new. Are you new?", "Since when do we run here?"],
};

/** Searching: now they mean it. */
export const SEARCHES: Partial<Record<Cause, Lines>> = {
	seen: ["I saw a hat. I know a hat when I see one.", "All right, out of there.", "I saw you. I think."],
	dark: ["Come out of that corner.", "I'm coming in there. I don't want to."],
	running: ["Somebody's running around in here.", "Stop running and I'll stop looking."],
	toss: ["That's two. Bolts don't fall twice.", "Somebody's throwing things."],
	fight: ["Somebody's fighting back there.", "I heard that. I felt that."],
	sleeper: ["Who tucks a man in like that?", "He's been put to sleep. By whom?"],
	clothes: ["Hold on. Let me see that badge.", "You don't work here."],
};
export const SEARCHES_ANYWAY: Lines = ["Somebody's in here.", "I'm going to find you, you know."];

/** And nothing was there. */
export const SHRUGS: Lines = ["Nothing. Rats.", "Just the wind. Indoors.", "I need more sleep.", "My mistake. Again."];
export const GIVES_UP: Lines = [
	"Nobody. I'm not writing this down.",
	"Fine. Stay there, then.",
	"Gone. Or very good at this.",
];

/** Sure now. A breath, and then everybody knows. */
export const GASPS: Lines = ["Wha... you!", "Oh no. Oh no no no.", "You're not supposed to be here!"];
export const SHOUTS: Lines = ["HEY! EVERYBODY! OVER HERE!", "INTRUDERS! AND I SAW THEM FIRST!", "HELP! THE BIG KIND!"];
export const RUNS: Lines = ["The bell! Where's the bell?", "I'm telling! I'm telling everybody!"];
export const INTERRUPTED: Lines = ["Hey, ev... ow!", "HE... ouch!"];

export const WOKEN: Lines = ["I was resting my eyes!", "Five more minutes, Ma.", "Who... who sang to me?"];
export const WAKES: Lines = ["Wake up, sleeping beauty.", "Up! They pay you for standing."];

/** To somebody in the right coat. */
export const GREETS: Lines = ["Evening.", "Nice coat.", "Long shift, huh?", "Coffee's cold again."];

export const NODS_OFF: Lines = ["Mmh? Ma...?", "Oh... that's nice...", "Just... for a second..."];

/** When two of them meet. They take turns. */
export const SMALL_TALK: ReadonlyArray<Lines> = [
	["Quiet tonight.", "Don't say that.", "What?", "That. Now it won't be."],
	["Is that a new hat?", "It's the old hat. I washed it.", "You can wash a hat?"],
	["How's your mother?", "Loud.", "Give her my best."],
	["Did you hear something?", "Just you.", "Good. Me too."],
	["What do we guard here, anyway?", "I never asked.", "Smart."],
];

/** On the phone, to nobody. */
export const ON_THE_PHONE: Lines = [
	"Hello? ...Hello? ...Ma, I'm at work.",
	"Night desk. ...Nobody there. Story of my life.",
];

/** For the one small line under "Loud", when somebody has been caught. Follows a name. */
export const WHY: Record<Cause, string> = {
	seen: "saw you in the light",
	dark: "saw you in the dark",
	running: "heard you running",
	steps: "heard you right behind him",
	toss: "saw who throws things",
	noise: "came to look, and there you were",
	fight: "heard the fight",
	shot: "heard the shot",
	poke: "felt that one",
	sleeper: "found a man asleep",
	fallen: "found a man on the floor",
	clothes: "saw through the coat",
};

/** One of them, and not the one from last time. `roll` is from 0 up to 1. */
export function pick(lines: Lines, roll: number, last?: string): string {
	const fresh = lines.size() > 1 ? lines.filter((line) => line !== last) : lines;
	return fresh[math.min(fresh.size() - 1, math.floor(roll * fresh.size()))];
}
