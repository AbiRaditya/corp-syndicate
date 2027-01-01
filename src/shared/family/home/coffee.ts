/** A pot of coffee, and what everybody says when the Boss brings them a cup of it. */

import { TraitId } from "shared/family/familyTypes";
import { GestureId } from "shared/family/home/gestures";
import { pick } from "shared/family/home/reactions";
import { Act } from "shared/family/home/solo";
import { Rng } from "shared/rng";

export const BREWS_FOR = 7;
export const CUPS = 5;
/** Then somebody pours the rest away. */
export const STAYS_HOT = 240;

interface Thanks {
	readonly gesture: GestureId;
	readonly lines: readonly [string, string, string];
}

const THANKS: Record<TraitId, Thanks> = {
	cautious: {
		gesture: "inspect",
		lines: [
			"You drink first. ...Fine. Thank you.",
			"Who else touched this cup?",
			"I watched you pour it. So, thanks.",
		],
	},
	quick: {
		gesture: "chin up",
		lines: ["Thanks! Done! Is there more?", "Already drunk it. Keep up, Boss.", "Hot! Hot. Great. Hot."],
	},
	steady: {
		gesture: "nod",
		lines: [
			"Three o'clock on the dot. Thank you, Boss.",
			"Black. You remembered.",
			"Good cup. Same as yesterday. Good.",
		],
	},
	hothead: {
		gesture: "open arms",
		lines: [
			"You made this? For ME? ...Nobody tell anybody I said aww.",
			"WHO'S got something in their eye? Nobody!",
			"Too hot! ...Perfect. It's perfect. Thanks.",
		],
	},
	loyal: {
		gesture: "salute",
		lines: [
			"I should be bringing YOU one, Boss.",
			"I'm keeping the cup. Forever.",
			"For this I'd walk into the harbor.",
		],
	},
	copycat: {
		gesture: "mimic",
		lines: [
			"I'll hold it just like you do.",
			"You take yours black? So do I. Since now.",
			"I was about to bring YOU one!",
		],
	},
	loner: {
		gesture: "chin up",
		lines: [
			"...Thanks. You can stay. A minute.",
			"Good. Quiet and hot.",
			"You didn't even say anything. Best part.",
		],
	},
	grudge: {
		gesture: "nod",
		lines: [
			"I'm crossing one thing off the list.",
			"That's the nicest thing since March. We don't talk about March.",
			"I'll remember this as well. I remember everything.",
		],
	},
	greedy: {
		gesture: "count",
		lines: ["Free? FREE free?", "And the saucer? Is the saucer mine?", "What's this cup worth, would you say?"],
	},
	showoff: {
		gesture: "posing",
		lines: [
			"Served by the Boss. Did everybody see?",
			"How do I look with it? Be honest. Don't.",
			"A star needs a coffee. Thank you.",
		],
	},
	scaredy: {
		gesture: "startled",
		lines: [
			"Aah! Oh. Coffee. Oh, thank you!",
			"Is it... hot? How hot?",
			"You're not letting me go, are you? No? Thank you!",
		],
	},
	prankster: {
		gesture: "snicker",
		lines: [
			"You didn't look in the sugar jar, did you? No reason.",
			"What did you put in it? What did YOU put in it?",
			"Thanks, Boss! Don't sit on that chair.",
		],
	},
	chatterbox: {
		gesture: "chatting",
		lines: [
			"Coffee! Did I ever tell you about the time with the coffee?",
			"Sit down! No? I'll talk while you walk.",
			"Oh, bless you. So. Anyway. Listen.",
		],
	},
	sleepyhead: {
		gesture: "yawn",
		lines: [
			"Mmf. Is it morning? Which one?",
			"You're an angel. A loud one.",
			"I'll drink it... in my... zzz. Thanks.",
		],
	},
};
/** One more for somebody who has had plenty. */
const TOO_MANY: ReadonlyArray<string> = [
	"Boss. That's my third. I can hear colors.",
	"I can't feel my hands. They're very fast.",
	"One more and I'll paint the whole warehouse. Tonight.",
];
const PLENTY = 2;

/** What they do with it, one thing after the other: look up, say it, and drink. `had` is how many they have had already. */
export function thanksFor(trait: TraitId, had: number, rng: Rng): ReadonlyArray<Act> {
	if (had >= PLENTY)
		return [
			{
				seconds: 2.6,
				gesture: "tremble",
				line: TOO_MANY[math.min(had - PLENTY, TOO_MANY.size() - 1)],
				eyes: "boss",
			},
			{ seconds: 5, gesture: "sip" },
			{ seconds: 3, gesture: "tap foot" },
		];
	const { gesture, lines } = THANKS[trait];
	return [
		{ seconds: 2.6, gesture, line: pick(lines, rng), eyes: "boss" },
		{ seconds: 8, gesture: "sip" },
	];
}
