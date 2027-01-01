/** Cuts what somebody says into pieces that can be read at a glance, where a speaker would breathe. */

/** Better to stop here than in the middle of a sentence, if at least this much of the room is used. */
const WORTH_STOPPING = 0.45;

/** Pieces of at most `most` letters each. A single word is never cut, however long it is. */
export function piecesOf(line: string, most: number): ReadonlyArray<string> {
	const out = new Array<string>();
	let rest = line;
	while (rest.size() > most) {
		let sentence = 0;
		let word = 0;
		for (let at = 1; at <= most + 1; at++) {
			if (rest.sub(at, at) !== " ") continue;
			word = at;
			if (rest.sub(at - 1, at - 1).match("[%.!%?]")[0] !== undefined) sentence = at;
		}
		if (word === 0) word = rest.find(" ", 1, true)[0] ?? 0;
		const cut = sentence >= most * WORTH_STOPPING ? sentence : word;
		if (cut === 0) break;
		out.push(rest.sub(1, cut - 1));
		rest = rest.sub(cut + 1);
	}
	out.push(rest);
	return out;
}
