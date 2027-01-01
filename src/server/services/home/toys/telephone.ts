/** The telephone on the wall. It rings now and then, and it is never anything. */

import { Ground, Play } from "server/services/home/ToyBox";
import {
	BETWEEN_LINES,
	Call,
	Callers,
	FAMILY_GOES_AFTER,
	OPERATOR,
	PICKS_UP,
	RINGS_EVERY,
	RINGS_FOR,
} from "shared/family/home/calls";
import { Point, distance } from "shared/carry/carryRules";
import { pick } from "shared/family/home/reactions";

const WALL = { x: 56, y: 5.7, z: -134.75 };
const STANDS: Point = { x: 56, z: -132.4 };
const { Metal, SmoothPlastic, Wood } = Enum.Material;
const rgb = Color3.fromRGB;
const OAK = rgb(104, 66, 40);
const BLACK = rgb(28, 26, 28);
const BRASS = rgb(178, 140, 72);
const PAPER = rgb(150, 142, 118);
const RING_APART = 2.9;
const WANDERS_OFF = 5;

/** Oak, two bells on top, a dial, and the receiver on its hook at the side. */
function build({ make }: Ground): Model {
	const { x, y, z } = WALL;
	const receiver = make.group("Receiver");
	make.finished("hall/telephone", [1.7, 2.7, 1], [x, y, z + 0.4], 180, () => {
		make.block([1.3, 2.3, 0.5], [x, y, z + 0.1], OAK, Wood);
		make.block([1.44, 0.12, 0.64], [x, y + 1.18, z + 0.14], OAK, Wood);
		make.block([1.34, 0.16, 0.8], [x, y - 0.9, z + 0.3], OAK, Wood, [14, 0, 0]);
		for (const side of [-0.3, 0.3]) make.ball(0.44, [x + side, y + 0.78, z + 0.38], BRASS, Metal);
		make.tube(0.1, 0.86, [x, y + 0.06, z + 0.38], BLACK, SmoothPlastic, [0, 90, 0]);
		make.tube(0.12, 0.34, [x, y + 0.06, z + 0.4], PAPER, SmoothPlastic, [0, 90, 0]);
		for (let i = 0; i < 8; i++) {
			const angle = math.rad(40 + i * 36);
			const [dx, dy] = [math.cos(angle) * 0.3, math.sin(angle) * 0.3];
			make.tube(0.12, 0.11, [x + dx, y + 0.06 + dy, z + 0.4], PAPER, SmoothPlastic, [0, 90, 0]);
		}
		make.tube(0.44, 0.3, [x, y - 0.56, z + 0.5], BLACK, SmoothPlastic, [0, 90, 0]);
		make.block([0.34, 0.1, 0.1], [x - 0.8, y + 0.42, z + 0.16], BRASS, Metal);
	});
	make.tube(0.9, 0.2, [x - 0.9, y + 0.1, z + 0.2], BLACK, SmoothPlastic, [0, 0, 90], receiver);
	make.tube(0.24, 0.38, [x - 0.9, y - 0.3, z + 0.2], BLACK, SmoothPlastic, [0, 0, 90], receiver);
	// The book with everybody in it, on a shelf below.
	make.block([1.7, 0.14, 0.9], [x, 3.9, z + 0.25], OAK, Wood);
	make.block([0.9, 0.26, 0.7], [x + 0.1, 4.1, z + 0.28], rgb(118, 104, 66));
	return receiver;
}

export function telephone(ground: Ground): ReadonlyArray<Play> {
	const { hall, hands, hold, make, noise, rng, say } = ground;
	const receiver = build(ground);
	const at = make.at([WALL.x, WALL.y, WALL.z]);
	const callers = new Callers((most) => rng.nextInteger(0, most - 1));
	const pause = () => RINGS_EVERY[0] + (RINGS_EVERY[1] - RINGS_EVERY[0]) * rng.nextNumber();
	let ringsAt = os.clock() + pause() * 0.5;
	let ringing: { readonly since: number; next: number; sound?: Sound } | undefined;
	/** Goes up whenever a conversation begins or ends, so that nobody goes on talking to nobody. */
	let line = 0;

	const quiet = () => {
		ringing?.sound?.Destroy();
		ringing = undefined;
		ringsAt = os.clock() + pause();
	};
	const show = (on: boolean) => {
		for (const part of receiver.GetChildren()) if (part.IsA("BasePart")) part.Transparency = on ? 0 : 1;
	};
	const talks = ({ lines, who }: Call): number => {
		line += 1;
		const mine = line;
		lines.forEach((text, index) => task.delay(0.8 + index * BETWEEN_LINES, () => line === mine && say(who, text)));
		return 0.8 + lines.size() * BETWEEN_LINES;
	};
	let hangsUpAt = 0;
	return [
		{
			toy: {
				id: "telephone",
				at: STANDS,
				label: "Pick up the telephone",
				reach: 3,
				rests: 1.5,
				lasts: math.huge,
			},
			label: () => (ringing !== undefined ? "Answer the telephone" : "Pick up the telephone"),
			begin: (by) => {
				const call = ringing !== undefined ? callers.next() : pick(OPERATOR, rng);
				quiet();
				noise("hang up", at);
				show(false);
				hold(by, "handset");
				hands(by, "phone");
				hangsUpAt = os.clock() + talks(call) + 0.4;
			},
			end: (by) => {
				line += 1;
				show(true);
				noise("hang up", at);
				hold(by, "none");
				hands(by, undefined);
			},
			step: (now) => {
				const [holder] = ground.holdersOf("telephone");
				if (holder !== undefined) {
					if (now > hangsUpAt || distance(ground.spotOf(holder), STANDS) > WANDERS_OFF)
						ground.letGo(holder, "telephone");
					return;
				}
				if (ringing === undefined) {
					if (now >= ringsAt) ringing = { since: now, next: now };
					return;
				}
				if (now >= ringing.next) {
					ringing.next = now + RING_APART;
					ringing.sound = noise("ring", at);
				}
				const rung = now - ringing.since;
				if (rung > FAMILY_GOES_AFTER && hall.errand("phone", phoneActs(pick(PICKS_UP, rng)))) quiet();
				else if (rung > RINGS_FOR) quiet();
			},
			close: quiet,
		},
	];
}

function phoneActs(line: string) {
	return [
		{ seconds: 3.4, gesture: "phone", prop: "handset", line },
		{ seconds: 1, gesture: "shrug", prop: "none" },
	] as const;
}
