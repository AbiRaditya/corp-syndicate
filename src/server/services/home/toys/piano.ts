/** The upright in the corner: eight keys for whoever sits down at it, and an audience whether they want one or not. */

import { Ground, Play } from "server/services/home/ToyBox";
import { Sitting } from "server/services/home/toys/sitting";
import { Workbench } from "server/world/Workbench";
import { FALLS_SILENT, LESSON_TUNE, PIANO, REPERTOIRE, STOOL, WORTH_HEARING, written } from "shared/family/home/piano";
import { pick } from "shared/family/home/reactions";
import { SITS_OVER } from "shared/family/home/seats";
import { KEYS } from "shared/family/home/toyNews";
import { UNTIL_THEY_LEAVE } from "shared/family/home/toys";

const ID = "piano";
const STOOL_TOP = 1.55;
/** Faster than this nobody plays, not even with ten fingers. */
const BETWEEN_KEYS = 0.045;
const HANDS_REST = 1.3;
const CLAPS_FOR = 2.2;
const { Metal, SmoothPlastic, Wood } = Enum.Material;
const rgb = Color3.fromRGB;
const CASE = rgb(72, 40, 28);
const DARK = rgb(50, 28, 20);
/** Dimmer than it looks: the lamps in the hall are strong. */
const IVORY = rgb(166, 158, 138);
const EBONY = rgb(26, 24, 26);
const BRASS = rgb(168, 130, 66);
const CLOTH = rgb(96, 36, 34);
/** How wide one white key is. */
const KEY = 0.27;
export const KEYBED = 2.75;

function build({ make }: Ground): void {
	const { x, z } = PIANO;
	make.solid([5, 4.3, 2], [x, 2.15, z]);
	make.finished("hall/piano", [5, 4.4, 2.5], [x, 2.2, z], 0, () => {
		make.block([5, 4.2, 1.4], [x, 2.1, z + 0.5], CASE, Wood);
		make.block([5.2, 0.16, 1.66], [x, 4.28, z + 0.42], DARK, Wood);
		make.block([4.5, 1, 0.08], [x, 3.6, z - 0.22], DARK, Wood);
		make.block([4.5, 1.9, 0.08], [x, 1.2, z - 0.22], DARK, Wood);
		// The shelf the keys lie on, its two cheeks and the legs under them.
		make.block([5, 0.3, 1.1], [x, 2.5, z - 0.7], CASE, Wood);
		for (const side of [-1, 1]) {
			make.block([0.3, 0.55, 1.1], [x + side * 2.35, 2.85, z - 0.7], CASE, Wood);
			make.block([0.3, 2.35, 0.3], [x + side * 2.3, 1.18, z - 1.05], DARK, Wood);
			make.tube(0.3, 0.16, [x + side * 1.6, 3.72, z - 0.42], BRASS, Metal, [0, 90, 0]);
			make.tube(0.5, 0.14, [x + side * 1.6, 3.95, z - 0.54], IVORY, SmoothPlastic, [0, 0, 90]);
		}
		for (const dx of [-0.34, 0, 0.34]) make.block([0.16, 0.08, 0.5], [x + dx, 0.24, z - 0.5], BRASS, Metal);
		// Sheet music on its ledge.
		make.block([2.2, 0.1, 0.2], [x, 3.14, z - 0.36], DARK, Wood);
		for (const dx of [-0.46, 0.46])
			make.block([0.86, 1.1, 0.04], [x + dx, 3.72, z - 0.34], rgb(142, 134, 112), SmoothPlastic, [-12, 0, 0]);
	});
	// The keys are always drawn here, because they go down. Seen from the stool, the lowest is on the left.
	const row = make.group("PianoKeys");
	const keys = 16;
	for (let i = 0; i < keys; i++) {
		const at = x + ((keys - 1) / 2 - i) * KEY;
		const key = make.block([KEY - 0.02, 0.1, 0.8], [at, KEYBED, z - 0.76], IVORY, SmoothPlastic, undefined, row);
		// The eight in the middle are the ones that play.
		const plays = i - (keys - KEYS) / 2;
		key.Name = plays >= 0 && plays < KEYS ? `Key${plays}` : "Silent";
		const step = ((plays % 7) + 7) % 7;
		if (step !== 2 && step !== 6 && i < keys - 1)
			make.block([0.14, 0.12, 0.5], [at - KEY / 2, KEYBED + 0.08, z - 0.6], EBONY, SmoothPlastic, undefined, row);
	}
	make.finished("hall/piano bench", [2.2, STOOL_TOP, 1.2], [STOOL.x, STOOL_TOP / 2, STOOL.z], 0, () => bench(make));
}

function bench(make: Workbench): void {
	make.block([2.2, 0.26, 1.2], [STOOL.x, STOOL_TOP - 0.13, STOOL.z], CLOTH, Enum.Material.Fabric);
	make.block([2.1, 0.2, 1.1], [STOOL.x, STOOL_TOP - 0.34, STOOL.z], DARK, Wood);
	for (const dx of [-0.85, 0.85])
		for (const dz of [-0.4, 0.4])
			make.block([0.18, STOOL_TOP - 0.4, 0.18], [STOOL.x + dx, (STOOL_TOP - 0.4) / 2, STOOL.z + dz], DARK, Wood);
}

export function piano(ground: Ground): ReadonlyArray<Play> {
	const { hall, make, rng, tell, tellOne } = ground;
	build(ground);
	const sitting = new Sitting(ground);
	const sounds = make.at([PIANO.x, KEYBED, PIANO.z - 0.7]);
	let pressed = 0;
	let lastKey = 0;
	let plays = false;
	/** What one of the family is playing. Somebody who sits down puts an end to it. */
	let recital = 0;

	const fallSilent = () => {
		const mine = recital;
		const heard = pressed >= WORTH_HEARING;
		pressed = 0;
		plays = false;
		// Long enough for the applause.
		if (heard) task.delay(CLAPS_FOR, () => recital === mine && hall.dismiss("recital"));
	};
	return [
		{
			toy: { id: ID, at: STOOL, label: "Play the piano", lasts: UNTIL_THEY_LEAVE, reach: 3.6, noise: "sit" },
			label: () => (hall.isTaken(STOOL, 1.8) ? undefined : "Play the piano"),
			begin: (by) => {
				recital += 1;
				pressed = 0;
				hall.hush();
				sitting.down(by, STOOL, 180, STOOL_TOP + SITS_OVER);
				ground.hands(by, "at the keys");
				tellOne(by, { kind: "piano", open: true });
			},
			asked: (by, ask) => {
				const now = os.clock();
				if (ask.kind === "up") ground.letGo(by, ID);
				else if (ask.kind === "bravo") {
					// The applause is for a whole tune, not for asking.
					if (pressed >= LESSON_TUNE.notes.size()) hall.applaud();
					pressed = WORTH_HEARING;
				} else if (ask.kind === "key" && now - lastKey >= BETWEEN_KEYS) {
					lastKey = now;
					pressed += 1;
					tell({ kind: "key", key: ask.key, by: by.setup.id, at: sounds });
					if (!plays) ground.hands(by, "play keys");
					plays = true;
					if (pressed === WORTH_HEARING) hall.recital(rng);
				}
			},
			step: (now) => {
				for (const by of ground.holdersOf(ID)) {
					if (plays && now - lastKey > HANDS_REST) {
						plays = false;
						ground.hands(by, "at the keys");
					}
					if (pressed > 0 && now - lastKey > FALLS_SILENT) fallSilent();
					if (sitting.wantsUp(by)) ground.letGo(by, ID);
				}
			},
			end: (by) => {
				tellOne(by, { kind: "piano", open: false });
				ground.hands(by, undefined);
				sitting.up(by, { x: STOOL.x + 2.6, z: STOOL.z - 1.4 }, -100);
				if (pressed >= WORTH_HEARING) hall.applaud();
				fallSilent();
			},
			used: (by, effect) => {
				if (effect !== "tune" && effect !== "bad tune") return;
				recital += 1;
				const mine = recital;
				const slips = effect === "bad tune" ? () => rng.nextNumber() < 0.3 : () => false;
				for (const [at, key] of written(pick(REPERTOIRE, rng), slips))
					task.delay(at + 0.4, () => {
						if (recital === mine && make.folder.Parent !== undefined)
							tell({ kind: "key", key, by: `recruit:${by.id}`, at: sounds });
					});
			},
			close: () => {
				recital += 1;
			},
		},
	];
}
