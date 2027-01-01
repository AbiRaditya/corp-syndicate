/** What is wrong with a cinematic, in words for whoever writes it. The tests ask this about every one in the library. */

import { Cinematic, Cue, Framing, Offset, Shot } from "shared/cinematic/cinematic";
import { lengthOf, secondsOfLine, secondsToRead } from "shared/cinematic/timeline";
import { isExpression } from "shared/face/expressions";
import { isGesture } from "shared/family/home/gestures";

/** Nobody came here to watch a film. */
export const MOST_SECONDS = 90;
const MOST_STUDS = 500;
const [LEAST_VIEW, MOST_VIEW] = [15, 100];
/** Two lines on a small phone. */
const MOST_LETTERS = 110;
const MOST_TITLE_LETTERS = 28;
/** Adding up tenths of a second is never exact. */
const ROUNDING = 1e-3;

/** NaN is the one number that is not itself. */
function isBetween(value: number, least: number, most: number): boolean {
	return value === value && value >= least && value <= most;
}

function isNear(offset: Offset): boolean {
	return offset.every((each) => isBetween(each, -MOST_STUDS, MOST_STUDS));
}

export function problemsIn(plot: Cinematic): ReadonlyArray<string> {
	const { roles, places, words, shots, cues } = plot;
	const out = new Array<string>();
	const total = lengthOf(plot);

	const names = [...roles, ...places];
	if (new Set(names).size() < names.size()) out.push("A role or a place is in the lists twice");
	for (const word of words) {
		if (word.match("^%a+$")[0] === undefined) out.push(`The word "${word}" may only have letters in it`);
	}
	if (shots.size() === 0) out.push("There are no shots");
	if (!isBetween(total, 0, MOST_SECONDS)) out.push(`It takes longer than ${MOST_SECONDS} seconds`);

	const checkFraming = (where: string, { on, eye, look = on, aim, view }: Framing) => {
		for (const subject of [on, look]) {
			if (!names.includes(subject)) out.push(`${where}: nobody and nowhere is called "${subject}"`);
		}
		if (!isNear(eye) || (aim !== undefined && !isNear(aim))) out.push(`${where}: the camera is too far away`);
		if (look === on && aim !== undefined && eye.every((each, index) => each === aim[index]))
			out.push(`${where}: the camera looks at itself`);
		if (view !== undefined && !isBetween(view, LEAST_VIEW, MOST_VIEW))
			out.push(`${where}: the view has to be from ${LEAST_VIEW} to ${MOST_VIEW} degrees`);
	};
	shots.forEach((shot: Shot, index) => {
		const where = `Shot ${index + 1}`;
		const { seconds, to, glide } = shot;
		if (!(seconds > 0)) out.push(`${where}: it takes no time`);
		checkFraming(where, shot);
		if (to !== undefined) checkFraming(`${where}, where it ends`, { ...shot, ...to });
		if (glide === undefined) return;
		if (index === 0) out.push(`${where}: there is nothing before it to glide from`);
		if (!isBetween(glide, 0, seconds)) out.push(`${where}: the glide takes longer than the shot`);
	});

	const checkText = (where: string, text: string, most: number) => {
		if (text === "") out.push(`${where}: there is nothing to read`);
		if (text.size() > most) out.push(`${where}: that is more than ${most} letters`);
		for (const [word] of text.gmatch("{(.-)}")) {
			if (!words.includes(word as string)) out.push(`${where}: "${word}" is not one of the words`);
		}
	};
	const endsAt: Partial<Record<Cue["kind"], number>> = {};
	let latest = -math.huge;
	cues.forEach((cue: Cue, index) => {
		const where = `Cue ${index + 1}, ${cue.kind}`;
		if (!(cue.at >= 0)) out.push(`${where}: it starts before the beginning`);
		if (cue.at < latest) out.push(`${where}: it starts before the cue above it`);
		latest = math.max(latest, cue.at);

		let seconds = 0;
		if (cue.kind === "line") {
			seconds = secondsOfLine(cue);
			checkText(where, cue.text, MOST_LETTERS);
			if (seconds < secondsToRead(cue.text) - ROUNDING) out.push(`${where}: that is too short to read it`);
			if (cue.who !== undefined) checkText(where, cue.who, MOST_TITLE_LETTERS);
			if (cue.by !== undefined && !roles.includes(cue.by)) out.push(`${where}: nobody is called "${cue.by}"`);
		} else if (cue.kind === "title") {
			seconds = cue.seconds;
			checkText(where, cue.text, MOST_TITLE_LETTERS);
			if (cue.under !== undefined) checkText(where, cue.under, MOST_LETTERS);
		} else if (cue.kind === "fade") seconds = cue.seconds;
		else if (cue.kind === "gesture") {
			seconds = cue.seconds ?? 0;
			if (!roles.includes(cue.who)) out.push(`${where}: nobody is called "${cue.who}"`);
			if (!isGesture(cue.gesture)) out.push(`${where}: nobody knows how to "${cue.gesture}"`);
		} else if (cue.kind === "face") {
			seconds = cue.seconds ?? 0;
			if (!roles.includes(cue.who)) out.push(`${where}: nobody is called "${cue.who}"`);
			if (cue.feels === undefined && cue.looks === undefined) out.push(`${where}: it changes nothing`);
			if (cue.feels !== undefined && !isExpression(cue.feels)) out.push(`${where}: nobody looks "${cue.feels}"`);
			if (cue.looks !== undefined && !names.includes(cue.looks))
				out.push(`${where}: nobody and nowhere is called "${cue.looks}"`);
			if (cue.looks === cue.who) out.push(`${where}: nobody can look at themselves`);
		} else if (cue.kind === "sound") {
			if (cue.id !== "" && cue.id.match("^rbxassetid://%d+$")[0] === undefined)
				out.push(`${where}: "${cue.id}" is not a sound`);
		} else if (cue.name === "") out.push(`${where}: it has no name`);

		if (!(seconds >= 0)) out.push(`${where}: it takes less than no time`);
		if (cue.at + seconds > total + ROUNDING) out.push(`${where}: it goes on after the end`);
		// Only one of these fits on the screen.
		if (cue.kind !== "line" && cue.kind !== "title" && cue.kind !== "fade") return;
		if (cue.at < (endsAt[cue.kind] ?? 0) - ROUNDING) out.push(`${where}: the one before it is still going on`);
		endsAt[cue.kind] = cue.at + seconds;
	});
	return out;
}
