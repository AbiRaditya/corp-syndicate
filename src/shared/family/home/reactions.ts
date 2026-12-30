/** How each kind of person takes it: winning, losing, a fright, being woken, and somebody else's fun. */

import { TraitId } from "shared/family/familyTypes";
import { GestureId } from "shared/family/home/gestures";
import { Rng } from "shared/rng";

export type Occasion = "win" | "lose" | "fright" | "woken" | "applause";

export interface Reaction {
	readonly gesture?: GestureId;
	readonly lines: ReadonlyArray<string>;
	readonly hops?: boolean;
}

/** Nobody has a line for everything. Where one is missing, a look says enough. */
export const REACTIONS: Record<TraitId, Record<Occasion, Reaction>> = {
	cautious: {
		win: { gesture: "nod", lines: ["I counted on that. Literally.", "Careful wins."] },
		lose: { gesture: "think", lines: ["I saw that coming. Four moves ago.", "Hm. The window was open."] },
		fright: { gesture: "look round", lines: ["Which door?!", "I KNEW it. I knew it."] },
		woken: { gesture: "look round", lines: ["I was watching. With my eyes shut."] },
		applause: { gesture: "nod", lines: [] },
	},
	quick: {
		win: { gesture: "chin up", lines: ["Next! Who's next?", "Done. What else is there?"] },
		lose: { gesture: "shrug", lines: ["Too slow a game. Again?", "I was done before you started."] },
		fright: { gesture: "fists", lines: ["Ha! Caught it. What was it?", "Missed me!"] },
		woken: { gesture: "stretch", lines: ["I'm up I'm up I'm up."] },
		applause: { gesture: "clap", lines: ["Faster!"] },
	},
	steady: {
		win: { gesture: "nod", lines: ["That's that.", "Good game."] },
		lose: { gesture: "nod", lines: ["Good game. Same time tomorrow.", "Well played."] },
		fright: { lines: ["Mm.", "Afternoon."] },
		woken: { gesture: "nod", lines: ["Is it three o'clock?"] },
		applause: { gesture: "nod", lines: [] },
	},
	hothead: {
		win: { gesture: "cheering", lines: ["YES! In your FACE! ...Good game.", "Who's the king? WHO?"] },
		lose: { gesture: "stamp", lines: ["AGAIN. Sit down. AGAIN.", "The table is crooked!"], hops: true },
		fright: { gesture: "fists", lines: ["You want to go?! Oh. It's you.", "WHO DID THAT?"], hops: true },
		woken: { gesture: "fists", lines: ["WHAT. What. ...What?"] },
		applause: { gesture: "clap", lines: ["I could do that!"] },
	},
	loyal: {
		win: { gesture: "bow", lines: ["That one's for the Boss.", "I'd have let you win. I didn't."] },
		lose: { gesture: "nod", lines: ["As long as we're on the same side.", "You earned it."] },
		fright: { gesture: "fists", lines: ["Behind me, Boss!", "Everybody all right?"] },
		woken: { gesture: "salute", lines: ["Here! Ready! Where?"] },
		applause: { gesture: "clap", lines: ["That's OUR crew."] },
	},
	copycat: {
		win: {
			gesture: "cheering",
			lines: ["Like you did last time! Only better.", "I learned from the best. Just now."],
		},
		lose: { gesture: "slump", lines: ["I did exactly what you did!", "It worked when YOU did it."] },
		fright: { gesture: "startled", lines: ["Aah! ...That's what you do, right?"], hops: true },
		woken: { gesture: "stretch", lines: ["Everyone else was doing it."] },
		applause: { gesture: "clap", lines: ["What they said!"] },
	},
	loner: {
		win: { gesture: "chin up", lines: ["Quiet game. Best kind.", "Fine. Alone again."] },
		lose: { gesture: "shrug", lines: ["I was better on my own.", "That's why I play darts."] },
		fright: { gesture: "sulk", lines: ["Really.", "This is why I stand over here."] },
		woken: { gesture: "sulk", lines: ["Go away. Kindly."] },
		applause: { lines: [] },
	},
	grudge: {
		win: { gesture: "point", lines: ["That's for March.", "One down. Eleven to go."] },
		lose: { gesture: "sulk", lines: ["I'm writing that down.", "I'll remember this. I remember all of them."] },
		fright: { gesture: "point", lines: ["You. I saw that. You.", "That's going on the board."] },
		woken: { gesture: "sulk", lines: ["Who. Was. That."] },
		applause: { gesture: "sulk", lines: ["I've seen better. In March."] },
	},
	greedy: {
		win: { gesture: "count", lines: ["What do I win? ...Nothing? At all?", "Let me count that again. Slowly."] },
		lose: { gesture: "slump", lines: ["I want a recount.", "That was MY domino. I found it."] },
		fright: { gesture: "look round", lines: ["The safe! Is the safe shut?", "My coins!"], hops: true },
		woken: { gesture: "count", lines: ["Ninety-eight... ninety-nine... where was I?"] },
		applause: { gesture: "count", lines: ["People would PAY for this."] },
	},
	showoff: {
		win: {
			gesture: "bow",
			lines: ["Thank you. Thank you. Flowers later.", "Did everybody see? I can do it again."],
		},
		lose: { gesture: "open arms", lines: ["And yet, who are you all looking at?", "I lost BEAUTIFULLY."] },
		fright: { gesture: "posing", lines: ["Not the hair!", "Again, but from my good side."], hops: true },
		woken: { gesture: "posing", lines: ["Even asleep, right?"] },
		applause: { gesture: "bow", lines: ["You're too kind. Go on, though."] },
	},
	scaredy: {
		win: { gesture: "startled", lines: ["I won? Is that allowed?", "Please don't be angry."] },
		lose: {
			gesture: "slump",
			lines: ["Good. No, good! Nobody shout.", "I'd like to lose sitting down next time."],
		},
		fright: { gesture: "hide", lines: ["AAAH!", "Not the face!"], hops: true },
		woken: { gesture: "startled", lines: ["I didn't do it!"], hops: true },
		applause: { gesture: "startled", lines: ["What's that noise?!"] },
	},
	prankster: {
		win: { gesture: "laugh", lines: ["Check your chair before you sit.", "Oh, was that YOUR cue ball?"] },
		lose: { gesture: "shrug", lines: ["You sure that was a real domino?", "I moved one. Guess which."] },
		fright: { gesture: "clap", lines: ["Oh, that was GOOD.", "All right. War, then."], hops: true },
		woken: { gesture: "laugh", lines: ["Who drew on my face? Nobody? Shame."] },
		applause: { gesture: "laugh", lines: ["Wait for it..."] },
	},
	chatterbox: {
		win: { gesture: "chatting", lines: ["So what happened was, I WON.", "Let me walk you through it."] },
		lose: { gesture: "chatting", lines: ["Funny story, how I lost that.", "What you need to understand is..."] },
		fright: { gesture: "startled", lines: ["Oh! OH! Wait till I tell people!"], hops: true },
		woken: { gesture: "chatting", lines: ["...and THAT'S what the dream was about."] },
		applause: { gesture: "clap", lines: ["I know them! I know them personally!"] },
	},
	sleepyhead: {
		win: { gesture: "stretch", lines: ["We were playing?", "Mm. Good. Night."] },
		lose: { gesture: "dozing", lines: ["Zzz... what? Fine. Zzz.", "Wake me when it's my turn."] },
		fright: { lines: ["...hm? Was that just now?"] },
		woken: { gesture: "stretch", lines: ["Five minutes. Six. Seven.", "Mmf. Is it Thursday?"] },
		applause: { gesture: "dozing", lines: [] },
	},
};

export function pick<T extends defined>(list: ReadonlyArray<T>, rng: Rng): T {
	return list[math.min(list.size() - 1, math.floor(rng.nextNumber() * list.size()))];
}

export function lineFor(trait: TraitId, occasion: Occasion, rng: Rng): string | undefined {
	const { lines } = REACTIONS[trait][occasion];
	return lines.size() > 0 ? pick(lines, rng) : undefined;
}
