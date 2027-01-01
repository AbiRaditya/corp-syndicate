/** Who calls a pool hall at night. Never anybody with work, and never anybody who can be helped. */

export interface Call {
	readonly who: string;
	/** One after the other, with a moment in between. */
	readonly lines: ReadonlyArray<string>;
}

/** Somebody else's mistake, or nobody's. */
export const CALLERS: ReadonlyArray<Call> = [
	{
		who: "A woman with flour on her hands",
		lines: ["Is this the bakery?", "...Well, could you BECOME the bakery? By six?"],
	},
	{
		who: "Somebody very quiet",
		lines: ["...", "Sorry. I dialed you by accident, and then you sounded nice."],
	},
	{
		who: "A man who counts",
		lines: ["Four hundred and eleven.", "Four hundred and twelve. Please don't pick up again, I lose my place."],
	},
	{
		who: "The public library",
		lines: [
			"We have you down for “Manners for the Modern Gentleman”.",
			"It's been nineteen years. We're not angry.",
		],
	},
	{
		who: "A boy, about nine",
		lines: ["Is your refrigerator running?", "...Oh. You don't have one? Oh. I'm sorry. Is everything all right?"],
	},
	{
		who: "Somebody's mother",
		lines: ["Tell him to wear the scarf.", "He knows who he is."],
	},
	{
		who: "The weather",
		lines: ["Tonight: dark.", "Tomorrow: lighter, for the most part. Thank you for picking up."],
	},
	{
		who: "A man in a phone booth",
		lines: [
			"I can see a pool hall from here!",
			"...The fellow inside just picked up the phone. What a coincidence.",
		],
	},
	{
		who: "A very old voice",
		lines: ["Have we won the war?", "No, no. Don't tell me. I've got it written down somewhere."],
	},
	{
		who: "The operator",
		lines: ["I have a call for you from yourself.", "Will you accept the charges? ...He's hung up. Typical."],
	},
	{
		who: "Somebody selling encyclopedias",
		lines: ["Sir, what do you know about the letter M?", "NOTHING? Sir, I have wonderful news."],
	},
	{
		who: "A parrot",
		lines: ["WHO'S THERE? WHO'S THERE?", "Pretty bird. Put the landlord on."],
	},
];

/** When nobody called, and somebody picks up all the same. */
export const OPERATOR: ReadonlyArray<Call> = [
	{ who: "The operator", lines: ["Number, please.", "...You're breathing, dear. That isn't a number."] },
	{ who: "The operator", lines: ["Oh, it's you again. Is it the quiet? It's the quiet, isn't it."] },
	{
		who: "Two people on the line",
		lines: ["...and THAT'S when I saw the hat.", "Shh. Somebody's listening. Hello, dear."],
	},
];

/** What the family says when nobody else gets up. */
export const PICKS_UP: ReadonlyArray<string> = [
	"Corner Pocket. ...No. No! Goodbye.",
	"We don't sell cake. We've NEVER sold cake.",
	"He's not in. He's standing right here, but he's not in.",
	"Wrong number. Lovely talking to you, though.",
];

export const RINGS_EVERY = [110, 240] as const;
export const RINGS_FOR = 16;
/** Somebody of the family goes, if the Boss has not by now. */
export const FAMILY_GOES_AFTER = 9;
export const BETWEEN_LINES = 3.4;

/** Everybody has their turn before anybody calls twice. */
export class Callers {
	private waiting = new Array<number>();

	constructor(private readonly draw: (most: number) => number) {}

	public next(): Call {
		if (this.waiting.size() === 0) this.waiting = CALLERS.map((_, index) => index);
		const which = this.waiting.remove(this.draw(this.waiting.size()))!;
		return CALLERS[which];
	}
}
