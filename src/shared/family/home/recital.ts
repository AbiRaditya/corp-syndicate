/** Everybody around the piano: who comes, where they stand, what they do with their feet, and who has heard enough. */

import { distance } from "shared/carry/carryRules";
import { Guest, Room } from "shared/family/home/freeTime";
import { facingTo, hasRoom, isClear, isInHall, whereTo } from "shared/family/home/hall";
import { AROUND_PIANO, LEAVES_SAYING, LISTENS, MOST_LISTENERS, noEarIn, PIANO } from "shared/family/home/piano";
import { pick } from "shared/family/home/reactions";
import { Cue, Part, Scene } from "shared/family/home/scenes";
import { Rng } from "shared/rng";

/** From farther away nobody gets up for it. */
const HEARS = 60;
const ONE_AFTER_ANOTHER = 0.5;
const HAS_HEARD_ENOUGH = 8;
const LIKES_IT: ReadonlyArray<string> = [
	"Play the other one!",
	"Who knew? Who KNEW?",
	"My uncle played. Worse.",
	"Louder! They can't hear it at the docks!",
];

export function recitalFor(room: Room, rng: Rng): Scene | undefined {
	const near = (each: Guest) => distance(whereTo(each), PIANO);
	const comes = room.guests.filter(
		(each) => each.busy !== true && each.engaged !== true && isInHall(each.at) && near(each) < HEARS,
	);
	comes.sort((a, b) => near(a) < near(b));
	const cast = new Array<Part>();
	const listeners = new Array<Guest>();
	const coming = comes.filter((_, index) => index < MOST_LISTENERS);
	const ids = coming.map(({ id }) => id);
	const others = { guests: room.guests.filter(({ id }) => !ids.includes(id)) };
	for (const at of AROUND_PIANO) {
		const guest = coming[cast.size()];
		if (guest === undefined) break;
		if (!isClear(at) || !hasRoom(at, guest.id, others)) continue;
		cast.push({ id: guest.id, at, facing: facingTo(at, PIANO), prop: "none" });
		listeners.push(guest);
	}
	if (cast.size() === 0) return undefined;
	const cues = new Array<Cue>();
	const leaver = noEarIn(listeners);
	listeners.forEach(({ id, trait }, index) => {
		const line = index === 0 && id !== leaver ? pick(LIKES_IT, rng) : undefined;
		const at = 0.3 + index * ONE_AFTER_ANOTHER;
		cues.push({ at, who: id, act: { seconds: 60, gesture: LISTENS[trait], line } });
	});
	if (leaver !== undefined) {
		const line = pick(LEAVES_SAYING, rng);
		cues.push({ at: HAS_HEARD_ENOUGH, who: leaver, act: { seconds: 2.4, gesture: "shrug", line } });
		cues.push({ at: HAS_HEARD_ENOUGH + 2.4, who: leaver, leaves: true });
	}
	return { id: "recital", cast, cues, length: math.huge };
}
