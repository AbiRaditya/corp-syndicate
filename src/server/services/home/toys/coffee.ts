/** The percolator on the counter: put it on, pour a cup, and carry it to somebody before it is cold. */

import { Ground, Play } from "server/services/home/ToyBox";
import { Body } from "server/services/FighterService";
import { Point } from "shared/carry/carryRules";
import { BREWS_FOR, CUPS, STAYS_HOT } from "shared/family/home/coffee";

const STOVE: Point = { x: 52.4, z: -133.5 };
/** In front of the counter. */
const STANDS: Point = { x: 52.4, z: -131.2 };
const TOP = 3.9;
const { Glass, Metal, Neon, SmoothPlastic } = Enum.Material;
const rgb = Color3.fromRGB;
const ENAMEL = rgb(142, 140, 126);
const GREEN = rgb(44, 74, 60);
const IRON = rgb(38, 36, 38);
const CHROME = rgb(150, 150, 148);
const FLAME = rgb(86, 140, 220);
const SMOKE = "rbxasset://textures/particles/smoke_main.dds";

interface Made {
	readonly flame: BasePart;
	readonly steam: ParticleEmitter;
	readonly cups: ReadonlyArray<BasePart>;
}

function build({ make }: Ground): Made {
	const { x, z } = STOVE;
	make.finished("hall/stove", [1.9, 2.1, 1.3], [x, TOP + 1.05, z], 180, () => {
		// A gas ring for two pots, with the percolator on the left one.
		make.block([1.9, 0.5, 1.2], [x, TOP + 0.25, z], ENAMEL, SmoothPlastic);
		make.block([1.94, 0.1, 1.24], [x, TOP + 0.08, z], GREEN, SmoothPlastic);
		for (const dx of [-0.46, 0.46]) {
			make.tube(0.08, 0.72, [x + dx, TOP + 0.54, z - 0.06], IRON, Metal, [0, 0, 90]);
			make.tube(0.12, 0.22, [x + dx, TOP + 0.26, z + 0.64], IRON, SmoothPlastic, [0, 90, 0]);
		}
		const pot = x - 0.46;
		make.tube(0.86, 0.66, [pot, TOP + 1.06, z - 0.06], CHROME, Metal, [0, 0, 90]);
		make.tube(0.16, 0.52, [pot, TOP + 1.56, z - 0.06], CHROME, Metal, [0, 0, 90]);
		make.ball(0.24, [pot, TOP + 1.72, z - 0.06], rgb(120, 90, 50), Glass);
		make.block([0.34, 0.12, 0.12], [pot + 0.46, TOP + 1.3, z - 0.06], CHROME, Metal, [0, 0, 38]);
		make.block([0.12, 0.62, 0.14], [pot - 0.44, TOP + 1.1, z - 0.06], IRON);
		for (const dy of [0.34, -0.26]) make.block([0.26, 0.1, 0.12], [pot - 0.34, TOP + 1.1 + dy, z - 0.06], IRON);
	});
	const flame = make.tube(0.06, 0.5, [x - 0.46, TOP + 0.6, z - 0.06], FLAME, Neon, [0, 0, 90]);
	flame.Transparency = 1;
	const mouth = make.block([0.2, 0.1, 0.2], [x - 0.3, TOP + 1.7, z - 0.06], IRON);
	mouth.Transparency = 1;
	const steam = new Instance("ParticleEmitter");
	steam.Texture = SMOKE;
	steam.Color = new ColorSequence(rgb(226, 222, 214));
	steam.Size = new NumberSequence(0.18, 0.9);
	steam.Transparency = new NumberSequence(0.72, 1);
	steam.Lifetime = new NumberRange(0.9, 1.5);
	steam.Speed = new NumberRange(0.8, 1.5);
	steam.Rate = 9;
	steam.SpreadAngle = new Vector2(12, 12);
	steam.Enabled = false;
	steam.Parent = mouth;
	const cups = new Array<BasePart>();
	for (let i = 0; i < CUPS; i++) {
		const [column, row] = [i % 3, math.floor(i / 3)];
		cups.push(
			make.tube(
				0.32,
				0.38,
				[x - 1.5 - column * 0.5, TOP + 0.17 + row * 0.33, z + 0.24],
				ENAMEL,
				SmoothPlastic,
				[0, 0, 90],
			),
		);
	}
	return { flame, steam, cups };
}

export function coffee(ground: Ground): ReadonlyArray<Play> {
	const { hall, hands, hold, make, noise } = ground;
	const { cups, flame, steam } = build(ground);
	const pot = make.at([STOVE.x, TOP + 1, STOVE.z]);
	let left = 0;
	let readyAt: number | undefined;
	let coldAt = math.huge;
	let boiling: Sound | undefined;
	/** Who walks about with a full cup. */
	const carriers = new Set<Body>();

	const turnOff = () => {
		boiling?.Destroy();
		boiling = undefined;
		flame.Transparency = 1;
		steam.Enabled = false;
		readyAt = undefined;
	};
	const showCups = () => cups.forEach((cup, index) => (cup.Transparency = index < CUPS - carriers.size() ? 0 : 1));
	const putDown = (by: Body) => {
		carriers.delete(by);
		hold(by, "none");
		hands(by, undefined);
		showCups();
	};
	const pour = (by: Body) => {
		left -= 1;
		if (left === 0) steam.Enabled = false;
		carriers.add(by);
		noise("pour", pot);
		hands(by, "reach", 0.9);
		task.delay(0.9, () => {
			if (!carriers.has(by)) return;
			hold(by, "cup");
			hands(by, "carry cup");
			showCups();
		});
	};
	return [
		{
			toy: { id: "coffee", at: STANDS, label: "Put the coffee on", rests: 1, reach: 3.2 },
			label: (by) => {
				if (carriers.has(by)) return "Put the cup back";
				if (readyAt !== undefined) return undefined;
				return left > 0 ? "Pour a cup of coffee" : "Put the coffee on";
			},
			begin: (by) => {
				if (carriers.has(by)) putDown(by);
				else if (left > 0) pour(by);
				else {
					readyAt = os.clock() + BREWS_FOR;
					flame.Transparency = 0;
					noise("flame", pot);
					boiling = noise("boiling", pot);
					hands(by, "reach", 0.9);
					hall.notice(STANDS, {
						within: 14,
						most: 2,
						says: {
							sleepyhead: { gesture: "stretch", line: "Do I smell... mmm." },
							chatterbox: { gesture: "clap", line: "Coffee! Put a name on mine!" },
							steady: { gesture: "check watch", line: "Three o'clock already?" },
							scaredy: { gesture: "startled", line: "What's that HISSING?", hops: true },
							greedy: { gesture: "count", line: "How many cups is that? Each?" },
						},
					});
				}
			},
			step: (now) => {
				if (readyAt !== undefined) {
					steam.Enabled = now > readyAt - BREWS_FOR * 0.6;
					if (now >= readyAt) {
						turnOff();
						left = CUPS;
						coldAt = now + STAYS_HOT;
						steam.Enabled = true;
						noise("cup", pot);
					}
				} else if (left > 0 && now > coldAt) {
					left = 0;
					steam.Enabled = false;
				}
				// Somebody who was knocked about, or left, has no cup any more.
				for (const by of carriers) if (by.model.Parent === undefined) carriers.delete(by);
			},
			close: turnOff,
		},
		{
			// Everybody they come close to is somebody to give it to.
			toy: { id: "cup", at: STANDS, label: "Give", carried: true, rests: 0.5 },
			label: (by) => {
				if (!carriers.has(by)) return undefined;
				const who = hall.nearestFor(ground.spotOf(by));
				return who !== undefined ? `Give ${who.name.split(" ")[0]} the coffee` : undefined;
			},
			begin: (by) => {
				const who = hall.nearestFor(ground.spotOf(by));
				if (!carriers.has(by) || who === undefined) return false;
				putDown(by);
				hands(by, "offer", 1.2);
				noise("cup", by.root.Position);
				hall.bringCoffee(who.id, ground.spotOf(by));
				return true;
			},
		},
	];
}
