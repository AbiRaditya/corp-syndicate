/**
 * What is left of somebody's past, for everyone to see: the one thing they
 * always have on them, and what they can be caught doing in the hall. The words
 * in their file are in stories.ts, and both speak of the same person.
 */

import { GestureId } from "shared/family/home/gestures";
import { SpotKind } from "shared/family/home/spots";

/** Where on the body it hangs, and what shape it has. Drawn in wardrobe/keepsakes.ts. */
export type KeepsakeId =
	| "fare slip"
	| "scorecards"
	| "pencil"
	| "screwdriver"
	| "cassette"
	| "film strip"
	| "loupe"
	| "stopwatch"
	| "brush"
	| "thimble"
	| "radio"
	| "bottle cap"
	| "whistle"
	| "order book"
	| "strap"
	| "keys"
	| "two pencils"
	| "rope"
	| "hammer"
	| "song sheet"
	| "seed packet"
	| "headset"
	| "bell"
	| "tiny hat"
	| "winding key"
	| "laundry tag"
	| "black knight"
	| "white gloves"
	| "matches"
	| "ticket";

export interface Past {
	readonly keepsake: KeepsakeId;
	/** A kind of place in the hall, or somebody to do it to. */
	readonly where: SpotKind | "somebody";
	readonly gesture: GestureId;
	readonly seconds: number;
	readonly lines: readonly [string, string];
}

export const PASTS: Record<string, Past> = {
	"last cab": {
		keepsake: "fare slip",
		where: "window",
		gesture: "drum",
		seconds: 4,
		lines: ["Meter's running.", "Two taps. Then we go."],
	},
	"boxing door": {
		keepsake: "scorecards",
		where: "somebody",
		gesture: "point",
		seconds: 3,
		lines: ["Seven out of ten. Weak finish.", "Four. You dropped your guard."],
	},
	"bus routes": {
		keepsake: "pencil",
		where: "window",
		gesture: "write",
		seconds: 5,
		lines: ["That's the 14. She's late.", "New brakes on the 9. Fancy."],
	},
	"night repairs": {
		keepsake: "screwdriver",
		where: "arcade",
		gesture: "tinker",
		seconds: 6,
		lines: ["There. Signed it underneath.", "It just needed somebody to listen."],
	},
	"wedding piano": {
		keepsake: "cassette",
		where: "counter",
		gesture: "drum",
		seconds: 6,
		lines: ["And ONE, two, three...", "This counter's in B flat."],
	},
	"projection room": {
		keepsake: "film strip",
		where: "portraits",
		gesture: "measure",
		seconds: 5,
		lines: ["Good wall. Wasted on portraits.", "Lose the frame, and there's your screen."],
	},
	"photo lab": {
		keepsake: "loupe",
		where: "somebody",
		gesture: "peek",
		seconds: 4,
		lines: ["Hold still. Holding... no, you moved.", "Chin left. Your other left."],
	},
	"corner coach": {
		keepsake: "stopwatch",
		where: "coffee",
		gesture: "count",
		seconds: 6,
		lines: ["Four minutes eleven. Slow today.", "New record! For the coffee."],
	},
	"sign painter": {
		keepsake: "brush",
		where: "board",
		gesture: "write",
		seconds: 6,
		lines: ["One L in 'special'. ONE.", "Nobody saw me do that."],
	},
	"tailor's back room": {
		keepsake: "thimble",
		where: "somebody",
		gesture: "straighten",
		seconds: 3,
		lines: ["Hold on. There. Better.", "Who let you out like this?"],
	},
	"radio repair": {
		keepsake: "radio",
		where: "jukebox",
		gesture: "tinker",
		seconds: 6,
		lines: ["Two stations at once. Hear that?", "A little left... too far. Perfect."],
	},
	"milk round": {
		keepsake: "bottle cap",
		where: "coffee",
		gesture: "wipe",
		seconds: 5,
		lines: ["I just happened to be up.", "Been here since five. By accident."],
	},
	"swimming pool": {
		keepsake: "whistle",
		where: "front",
		gesture: "point",
		seconds: 4,
		lines: ["Four, five... who's missing?", "Everybody's here. Nobody run."],
	},
	"bakery nights": {
		keepsake: "order book",
		where: "somebody",
		gesture: "offer",
		seconds: 4,
		lines: ["Eat first. Then talk.", "You look like you skipped lunch."],
	},
	"piano mover": {
		keepsake: "strap",
		where: "back",
		gesture: "measure",
		seconds: 5,
		lines: ["Three hands. An upright fits.", "You'd have to take the door off."],
	},
	"school caretaker": {
		keepsake: "keys",
		where: "back",
		gesture: "reach",
		seconds: 6,
		lines: ["Locked. Locked. ...Locked.", "Twice is a habit. Three times is a job."],
	},
	newsstand: {
		keepsake: "two pencils",
		where: "counter",
		gesture: "read",
		seconds: 8,
		lines: ["'Mayor denies it.' He means yes.", "Page four's wrong. Again."],
	},
	"ferry deck": {
		keepsake: "rope",
		where: "phone",
		gesture: "tie",
		seconds: 6,
		lines: ["Nobody's stealing THIS phone.", "That's a bowline. You're welcome."],
	},
	"shoe repair": {
		keepsake: "hammer",
		where: "somebody",
		gesture: "slump",
		seconds: 3,
		lines: ["Left heel's going. Yours, not mine.", "Those laces have seen things."],
	},
	"choir bench": {
		keepsake: "song sheet",
		where: "corner",
		gesture: "hum",
		seconds: 8,
		lines: ["Hm hm hmm, hm hm—", "...no. Not the end. Not yet."],
	},
	allotments: {
		keepsake: "seed packet",
		where: "plant",
		gesture: "water",
		seconds: 5,
		lines: ["Growing nicely.", "Don't tell it that it's plastic."],
	},
	switchboard: {
		keepsake: "headset",
		where: "phone",
		gesture: "phone",
		seconds: 6,
		lines: ["Hello? ...It'll ring in a second.", "Putting you through to nobody."],
	},
	"bicycle courier": {
		keepsake: "bell",
		where: "front",
		gesture: "stamp",
		seconds: 4,
		lines: ["Across town in nine minutes. Watch.", "Ring ring. Coming through."],
	},
	"puppet stage": {
		keepsake: "tiny hat",
		where: "coffee",
		gesture: "chatting",
		seconds: 7,
		lines: ["'Good day, Mister Mug!' 'Good day!'", "This cup is the villain."],
	},
	"clock tower": {
		keepsake: "winding key",
		where: "somebody",
		gesture: "chin up",
		seconds: 3,
		lines: ["Ten past. Before you ask.", "You're early. Or it's Tuesday."],
	},
	"laundry steam": {
		keepsake: "laundry tag",
		where: "somebody",
		gesture: "straighten",
		seconds: 4,
		lines: ["Give me that coat. Keep talking.", "Folded. You can have it back."],
	},
	"chess tables": {
		keepsake: "black knight",
		where: "game",
		gesture: "place",
		seconds: 5,
		lines: ["Your move. Whoever you are.", "Mate in six. Take your time."],
	},
	"lift operator": {
		keepsake: "white gloves",
		where: "front",
		gesture: "bow",
		seconds: 4,
		lines: ["Ground floor. Mind the step.", "Going up? There is no up."],
	},
	"fireworks shed": {
		keepsake: "matches",
		where: "window",
		gesture: "chin up",
		seconds: 4,
		lines: ["Hear that? ...Just a door. Shame.", "Good sky for it tonight."],
	},
	"tram depot": {
		keepsake: "ticket",
		where: "coffee",
		gesture: "drum",
		seconds: 4,
		lines: ["Ding ding! Supper!", "All aboard for pie."],
	},
};
