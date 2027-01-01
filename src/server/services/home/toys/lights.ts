/** Two switches: one for the lamps in the hall, and one for the sign over the door. */

import { Ground, Play } from "server/services/home/ToyBox";
import { Point } from "shared/carry/carryRules";
import { HALL } from "shared/family/home/spots";

const { Metal, Neon, SmoothPlastic } = Enum.Material;
const rgb = Color3.fromRGB;
const BAKELITE = rgb(46, 34, 30);
const BRASS = rgb(168, 130, 66);
/** On the boards, which stand out a little from the wall. */
const INSIDE: Point = { x: 32.5, z: -115.6 };
const OUTSIDE: Point = { x: 29.5, z: -115.3 };
/** What a lamp looks like without its light. */
const DARK = 0.28;
const CEILING = 18.5;
/** Neon takes a moment to make up its mind. */
const FLICKERS: ReadonlyArray<readonly [number, boolean]> = [
	[0, true],
	[0.09, false],
	[0.3, true],
	[0.36, false],
	[0.7, true],
];

/** Something that shines, and how it looks when it does. */
interface Shining {
	readonly lights: Array<Light>;
	readonly glass: Map<BasePart, Color3>;
}

function gather(things: ReadonlyArray<Instance>): Shining {
	const lights = new Array<Light>();
	const glass = new Map<BasePart, Color3>();
	for (const thing of things) {
		if (thing.IsA("Light") && thing.Enabled) lights.push(thing);
		else if (thing.IsA("BasePart") && thing.Material === Neon) glass.set(thing, thing.Color);
	}
	return { lights, glass };
}

function shine({ glass, lights }: Shining, on: boolean): void {
	for (const light of lights) light.Enabled = on;
	for (const [part, color] of glass) {
		part.Material = on ? Neon : SmoothPlastic;
		part.Color = on ? color : color.Lerp(new Color3(0.1, 0.09, 0.08), 1 - DARK);
	}
}

/** Over the tables the lamps stay on. Somebody is always in the middle of a game. */
function isRoomLight(thing: Instance, from: Vector3, to: Vector3): boolean {
	const part = thing.IsA("Light") ? thing.Parent : thing;
	if (part === undefined || !part.IsA("BasePart") || part.FindFirstAncestor("lamp") !== undefined) return false;
	const { X, Y, Z } = part.Position;
	return X > from.X && X < to.X && Z > from.Z && Z < to.Z && Y < CEILING;
}

function plateAt({ make }: Ground, { x, z }: Point, out: number): (on: boolean) => void {
	const turn = out > 0 ? 0 : 180;
	if (make.model("hall/switch", [0.2, 0.8, 0.5], [x + out * 0.05, 4.7, z], [0, turn, 0]) === undefined)
		make.block([0.1, 0.8, 0.5], [x, 4.7, z], BRASS, Metal);
	const lever = make.block([0.3, 0.14, 0.12], [x + out * 0.14, 4.7, z], BAKELITE, SmoothPlastic);
	const middle = lever.Position;
	return (on) => (lever.CFrame = new CFrame(middle).mul(CFrame.Angles(0, 0, math.rad(on ? 30 : -30) * out)));
}

export function lights(ground: Ground): ReadonlyArray<Play> {
	const { block, make, noise } = ground;
	const all = block?.GetDescendants() ?? [];
	const [from, to] = [make.at([HALL.x0 - 2.4, 0, HALL.z0]), make.at([HALL.x1 + 0.6, 0, HALL.z1 + 0.5])];
	const sign = block?.FindFirstChild("hall sign", true);
	const room = gather(all.filter((each) => isRoomLight(each, from, to)));
	const near = make.at([27.6, 17.5, -104]);
	const neon = gather([
		...(sign?.GetDescendants() ?? []),
		// The light it throws has a lamp of its own.
		...all.filter((each) => each.IsA("Light") && (each.Parent as BasePart).Position.sub(near).Magnitude < 1.5),
	]);
	const flip = plateAt(ground, INSIDE, 1);
	const pull = plateAt(ground, OUTSIDE, -1);
	let lit = true;
	let signLit = true;
	let turn = 0;
	flip(true);
	pull(true);
	return [
		{
			toy: {
				...{ id: "lights", at: { x: INSIDE.x + 1.8, z: INSIDE.z }, label: "Turn the lights out", reach: 2.6 },
				...{ rests: 0.5, hands: { gesture: "throw a switch", seconds: 0.6 }, noise: "switch" },
				audience: {
					within: 60,
					most: 4,
					says: {
						scaredy: { gesture: "startled", line: "WHO TURNED OFF THE WORLD?", hops: true },
						sleepyhead: { gesture: "yawn", line: "Finally." },
						prankster: { gesture: "snicker", line: "For once, it wasn't me." },
						hothead: { gesture: "stamp", line: "I was LOOKING at something!" },
						cautious: { gesture: "look round", line: "Everybody stay where you are. Count off." },
						greedy: { gesture: "look round", line: "Good. That costs four cents an hour." },
						showoff: { gesture: "open arms", line: "How is anybody supposed to see me?" },
					},
				},
			},
			label: () => (lit ? "Turn the lights out" : "Turn the lights on"),
			begin: () => {
				lit = !lit;
				shine(room, lit);
				flip(lit);
			},
			close: () => shine(room, true),
		},
		{
			toy: {
				...{ id: "neon", at: { x: OUTSIDE.x - 1.6, z: OUTSIDE.z }, label: "Switch the sign off", reach: 2.6 },
				...{ rests: 1.2, hands: { gesture: "throw a switch", seconds: 0.6 }, noise: "switch" },
			},
			label: () => (signLit ? "Switch the sign off" : "Switch the sign on"),
			begin: () => {
				signLit = !signLit;
				turn += 1;
				const mine = turn;
				pull(signLit);
				if (!signLit) {
					shine(neon, false);
					return;
				}
				noise("neon on", near);
				for (const [after, on] of FLICKERS)
					task.delay(after, () => {
						if (turn === mine && make.folder.Parent !== undefined) shine(neon, on);
					});
			},
			close: () => {
				turn += 1;
				shine(neon, true);
			},
		},
	];
}
