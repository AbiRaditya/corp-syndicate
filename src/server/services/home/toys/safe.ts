/** The big safe. Opening it is for looking: nothing goes in, and nothing comes out. */

import { Ground, Play } from "server/services/home/ToyBox";
import { Mover } from "server/world/HallGames";
import { V3, Workbench } from "server/world/Workbench";
import { Point } from "shared/carry/carryRules";
import { bundlesFor, inventory, MOST_BUNDLES } from "shared/family/home/safeBox";

const STANDS: Point = { x: 77.9, z: -107 };
/** The inside of it. The wall behind has a pier of bricks, so it is not as deep as it looks. */
const BOX = { x0: 80.9, x1: 83.1, y0: 0.1, y1: 7.05, z0: -110.9, z1: -103.1 };
const { Metal, SmoothPlastic } = Enum.Material;
const rgb = Color3.fromRGB;
const STEEL = rgb(66, 68, 70);
const INSIDE = rgb(38, 36, 36);
const DOOR = rgb(44, 44, 48);
const BRASS = rgb(190, 148, 74);
const GREEN = rgb(78, 98, 68);
const BAND = rgb(150, 142, 118);
const SWINGS = 1.1;
/** Towards the room. */
const OPEN = 112;
/** Somebody always shuts it in the end. */
const STANDS_OPEN = 16;

interface Inside {
	readonly door: Model;
	readonly shut: CFrame;
	readonly box: Model;
	readonly bundles: ReadonlyArray<ReadonlyArray<BasePart>>;
}

function build({ make }: Ground): Inside {
	const box = make.group("SafeInside");
	const { x0, x1, y0, y1, z0, z1 } = BOX;
	const [x, y, z] = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2];
	const [deep, high, wide] = [x1 - x0, y1 - y0, z1 - z0];
	if (make.model("hall/safe open", [deep, high, wide], [x, y, z], [0, 0, 0], box) === undefined) drawBox(make, box);
	const bundles = new Array<ReadonlyArray<BasePart>>();
	for (let i = 0; i < MOST_BUNDLES; i++) {
		const [shelf, column] = [math.floor(i / 5), i % 5];
		const at: V3 = [x + 0.1 - (i % 2) * 0.2, [4.97, 2.77, 0.85][shelf], z0 + 1.4 + column * 1.25];
		const turn: V3 = [0, (i * 37) % 13, 0];
		const pile = 0.34 + (i % 3) * 0.05;
		bundles.push(
			make.model("hall/cash bundle", [1.3, 0.4, 0.66], at, turn, box) ?? [
				make.block([1.3, pile, 0.66], at, GREEN, SmoothPlastic, turn, box),
				make.block([0.3, pile + 0.02, 0.68], at, BAND, SmoothPlastic, turn, box),
			],
		);
	}
	// The sandwich. It has been there for a while.
	const bread = rgb(150, 118, 74);
	make.block([0.7, 0.3, 0.7], [x - 0.5, 0.82, z1 - 1.3], bread, Enum.Material.Sandstone, [0, 24, 0], box);
	const door = make.group("SafeDoor");
	const hinge = make.block([0.1, high - 0.9, 0.1], [x0 - 0.1, y, z1 - 0.3], STEEL, Metal, undefined, door);
	const size: V3 = [0.7, high - 0.65, wide - 0.6];
	if (make.model("hall/safe door", size, [x0 - 0.3, y, z], [0, 0, 0], door) === undefined) drawDoor(make, door);
	door.PrimaryPart = hinge;
	const shut = hinge.CFrame;
	return { door, shut, box, bundles };
}

/** Five plates of steel and two shelves, until the finished one is there. */
function drawBox(make: Workbench, box: Model): void {
	const { x0, x1, y0, y1, z0, z1 } = BOX;
	const [x, y, z] = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2];
	const [deep, high, wide] = [x1 - x0, y1 - y0, z1 - z0];
	const T = 0.55;
	make.block([0.3, high, wide], [x1 - 0.15, y, z], INSIDE, Metal, undefined, box);
	for (const side of [z0 + T / 2, z1 - T / 2])
		make.block([deep, high, T], [x, y, side], STEEL, Metal, undefined, box);
	for (const level of [y0 + T / 2, y1 - T / 2])
		make.block([deep, T, wide - T * 2], [x, level, z], STEEL, Metal, undefined, box);
	for (const level of [2.5, 4.7])
		make.block([deep - 0.5, 0.14, wide - T * 2], [x + 0.2, level, z], STEEL, Metal, undefined, box);
}

function drawDoor(make: Workbench, door: Model): void {
	const { x0, y0, y1, z0, z1 } = BOX;
	const [y, z] = [(y0 + y1) / 2, (z0 + z1) / 2];
	const [high, wide] = [y1 - y0, z1 - z0];
	make.block([0.5, high - 0.7, wide - 0.7], [x0 - 0.1, y, z], DOOR, Metal, undefined, door);
	make.block([0.16, high - 1.9, wide - 1.9], [x0 + 0.22, y, z], INSIDE, Metal, undefined, door);
	// The bolts on its edge, and the bars that move them.
	for (const level of [-1.8, 0, 1.8]) {
		make.tube(0.9, 0.3, [x0 + 0.1, y + level, z0 + 0.6], BRASS, Metal, [0, 90, 0], door);
		make.block([0.12, 0.2, 3.6], [x0 + 0.34, y + level, z - 1.1], BRASS, Metal, undefined, door);
	}
	make.tube(0.3, 2, [x0 - 0.46, y, z], BRASS, Metal, undefined, door);
	for (const turn of [0, 60, 120]) make.block([0.16, 2.9, 0.2], [x0 - 0.6, y, z], BRASS, Metal, [turn, 0, 0], door);
	make.tube(0.2, 0.7, [x0 - 0.42, y + 1.9, z], BRASS, Metal, undefined, door);
}

export function safe(ground: Ground): ReadonlyArray<Play> {
	const { block, family, hall, make, noise, say } = ground;
	const { box, bundles, door, shut } = build(ground);
	const mover = new Mover(ground.glides);
	const wide = shut.mul(CFrame.Angles(0, math.rad(OPEN), 0));
	/** The one that always stands there. It makes way while its inside is to be seen. */
	const outside = new Array<BasePart>();
	for (const name of ["safe", "Safe", "SafeDoor", "SafeWheel"]) {
		const found = block?.FindFirstChild(name, true);
		if (found?.IsA("BasePart") === true) outside.push(found);
		for (const part of found?.GetDescendants() ?? []) if (part.IsA("BasePart")) outside.push(part);
	}
	let open = false;
	let shutsAt = math.huge;
	let visits = 0;
	let turn = 0;

	/** Always there and only out of sight, or the first look would come before the inside has been loaded. */
	const reveal = (on: boolean) => {
		for (const part of outside) part.Transparency = on ? 1 : 0;
		const hidden = new Set<Instance>();
		const many = bundlesFor(family.state.cash);
		bundles.forEach((pile, index) => {
			if (index >= many) for (const part of pile) hidden.add(part);
		});
		for (const model of [box, door])
			for (const part of model.GetDescendants())
				if (part.IsA("BasePart")) part.Transparency = on && !hidden.has(part) ? 0 : 1;
	};
	reveal(false);
	const close = () => {
		turn += 1;
		const mine = turn;
		open = false;
		shutsAt = math.huge;
		mover.send([{ thing: door, after: 0, seconds: SWINGS, way: [wide, shut], slows: true }]);
		task.delay(SWINGS + 0.1, () => {
			if (turn !== mine) return;
			noise("bolt", shut.Position);
			reveal(false);
		});
	};
	return [
		{
			toy: {
				...{ id: "safe", at: STANDS, label: "Open the safe", reach: 3.2, rests: SWINGS + 0.3 },
				hands: { gesture: "turn a wheel", seconds: 1 },
			},
			label: () => (open ? "Shut the safe" : "Open the safe"),
			begin: () => {
				if (open) {
					close();
					return;
				}
				open = true;
				turn += 1;
				visits += 1;
				const mine = turn;
				shutsAt = os.clock() + STANDS_OPEN;
				const { cash } = family.state;
				noise("dial", shut.Position);
				task.delay(0.8, () => {
					if (turn !== mine || make.folder.Parent === undefined) return;
					door.PivotTo(shut);
					reveal(true);
					noise("bolt", shut.Position);
					mover.send([{ thing: door, after: 0.05, seconds: SWINGS, way: [shut, wide], slows: true }]);
					task.delay(SWINGS, () => turn === mine && say("The safe", inventory(cash, visits)));
				});
				hall.notice(STANDS, {
					within: 30,
					most: 2,
					says: {
						greedy: { gesture: "count", line: "Hello, you. All of you." },
						cautious: { gesture: "look round", line: "Shut it. Shut it! Who's at the window?" },
						loyal: { gesture: "salute", line: "I'm not looking, Boss. I'm guarding." },
						showoff: { gesture: "fix hair", line: "Is there a mirror in there?" },
						chatterbox: { gesture: "chatting", line: "My cousin had a safe. Lovely safe. Empty." },
					},
				});
			},
			step: (now) => {
				if (open && now > shutsAt) close();
			},
			close: () => {
				turn += 1;
				reveal(false);
				box.Destroy();
				door.Destroy();
			},
		},
	];
}
