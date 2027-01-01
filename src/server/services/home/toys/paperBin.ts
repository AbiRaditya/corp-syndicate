/** A wire bin in the corner, and no end of old shopping lists to throw at it. */

import { Ground, Play, User } from "server/services/home/ToyBox";
import { Mover } from "server/world/HallGames";
import { distance } from "shared/carry/carryRules";
import {
	arc,
	BIN,
	BIN_TOP,
	canToss,
	chanceFrom,
	FARTHEST,
	MISSED,
	ON_A_ROLL,
	WENT_IN,
} from "shared/family/home/paperBall";
import { pick } from "shared/family/home/reactions";

const { Metal, SmoothPlastic } = Enum.Material;
const rgb = Color3.fromRGB;
const WIRE = rgb(58, 62, 60);
const PAPER = rgb(168, 160, 140);
const MOST_BALLS = 7;
const LEAVES_HAND = 0.32;
const FLIES = 0.055;

export function paperBin(ground: Ground): ReadonlyArray<Play> {
	const { hall, hands, make, noise, rng, say } = ground;
	const { x, z } = BIN;
	make.solid([1.7, 2, 1.7], [x, 1, z]);
	make.finished("hall/wastebasket", [1.7, 2.1, 1.7], [x, 1.05, z], 0, () => {
		make.tube(0.1, 1.3, [x, 0.08, z], WIRE, Metal, [0, 0, 90]);
		for (const [y, wide] of [
			[0.7, 1.44],
			[1.4, 1.58],
		] as const) {
			const ring = make.tube(0.1, wide, [x, y, z], WIRE, Metal, [0, 0, 90]);
			ring.Transparency = 0.35;
		}
		for (let i = 0; i < 12; i++) {
			const angle = (i / 12) * math.pi * 2;
			const [dx, dz] = [math.cos(angle), -math.sin(angle)];
			const turn = math.deg(angle);
			make.block([0.06, 2, 0.06], [x + dx * 0.74, 1, z + dz * 0.74], WIRE, Metal, [0, turn, -4]);
		}
		for (let i = 0; i < 8; i++) {
			const angle = (i / 8) * math.pi * 2;
			const [dx, dz] = [math.cos(angle) * 0.8, -math.sin(angle) * 0.8];
			make.block([0.1, 0.1, 0.66], [x + dx, BIN_TOP - 0.06, z + dz], WIRE, Metal, [0, math.deg(angle), 0]);
		}
	});
	const mover = new Mover(ground.glides);
	const balls = new Array<BasePart>();
	let turn = 0;
	let roll = 0;

	const ball = (): BasePart => {
		let made = balls[turn];
		if (made === undefined) {
			made = make.ball(0.42, [x, 0.3, z], PAPER, SmoothPlastic);
			balls[turn] = made;
		}
		turn = (turn + 1) % MOST_BALLS;
		return made;
	};
	/** Returns whether it goes in. */
	const toss = (from: Vector3, far: number): boolean => {
		const good = rng.nextNumber() < chanceFrom(far);
		const thing = ball();
		const around = rng.nextNumber() * math.pi * 2;
		const beside = new Vector3(math.cos(around), 0, math.sin(around));
		const rim = make.at([x, BIN_TOP + 0.2, z]);
		const over = arc(from, good ? rim : rim.add(beside.mul(0.85)));
		const spun = over.map((point, i) => new CFrame(point).mul(CFrame.Angles(i * 0.9, i * 0.5, 0)));
		const seconds = 0.3 + far * FLIES;
		const last = good ? make.at([x, 0.4 + (turn % 3) * 0.3, z]) : undefined;
		// Off the rim and across the floor, but never through the wall.
		const away = make.at([x + 1.6 + rng.nextNumber() * 1.4, 0.24, z + 1.2 + rng.nextNumber() * 2]);
		const stops = last ?? away;
		mover.send([
			{ thing, after: 0, seconds, way: spun, slows: false },
			{
				thing,
				after: seconds,
				seconds: good ? 0.16 : 0.55,
				way: [spun[spun.size() - 1], new CFrame(stops)],
				slows: true,
			},
		]);
		task.delay(seconds, () => make.folder.Parent !== undefined && noise("paper lands", stops));
		return good;
	};
	return [
		{
			toy: {
				id: "paper ball",
				at: BIN,
				label: "Throw a paper ball",
				reach: FARTHEST,
				rests: 0.9,
				noise: "crumple",
			},
			label: (by) => {
				const { X, Z } = by.root.CFrame.LookVector;
				return canToss(ground.spotOf(by), { x: X, z: Z }) ? "Throw a paper ball" : undefined;
			},
			begin: (by) => {
				const far = distance(ground.spotOf(by), BIN);
				hands(by, "toss paper", 0.8);
				task.delay(LEAVES_HAND, () => {
					const hand = by.model.FindFirstChild("RightHand");
					if (hand?.IsA("BasePart") !== true || make.folder.Parent === undefined) return;
					const good = toss(hand.Position, far);
					roll = good ? roll + 1 : 0;
					task.delay(0.4 + far * FLIES, () => {
						if (good && roll >= ON_A_ROLL) say("The bin", `${roll} in a row.`);
						else say("The bin", pick(good ? WENT_IN : MISSED, rng));
						if (roll === ON_A_ROLL) hall.cheer(BIN);
					});
				});
			},
			used: ({ at, model }: User, effect) => {
				const hand = model?.FindFirstChild("RightHand");
				if (effect !== "paper ball" || hand?.IsA("BasePart") !== true) return;
				task.delay(
					LEAVES_HAND,
					() => make.folder.Parent !== undefined && toss(hand.Position, distance(at, BIN)),
				);
			},
		},
	];
}
