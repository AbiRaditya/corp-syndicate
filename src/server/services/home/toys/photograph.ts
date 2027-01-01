/** A camera on three legs. Everybody lines up, somebody counts, and what comes out hangs in the hall for good. */

import { Ground, Play } from "server/services/home/ToyBox";
import { Body } from "server/services/FighterService";
import { V3 } from "server/world/Workbench";
import { FamilyPhotograph, Posed } from "shared/family/familyTypes";
import { readGesture } from "shared/family/home/gestures";
import { BEHIND_CAMERA, BOSS_POSE, COUNTS_FROM, isInFrame, posed, TRIPOD } from "shared/family/home/photograph";
import { FighterAttribute, PHOTOGRAPH_TAG } from "shared/tags";

const Workspace = game.GetService("Workspace");
const { Fabric, Glass, Metal, Wood } = Enum.Material;
const rgb = Color3.fromRGB;
const OAK = rgb(132, 90, 56);
const BLACK = rgb(30, 27, 28);
const BRASS = rgb(170, 132, 68);
const CLOTH = rgb(38, 34, 38);
const WALNUT = rgb(70, 46, 32);
const MAT = rgb(160, 150, 126);
/** On the wall between the jukebox and the corner. */
const WALL = { x: 32.45, y: 9.2, z: -87.4 };
/** Nobody waits forever for somebody who cannot find the way. */
const WAITS = 16;
/** Long enough to see how it turned out. */
const DEVELOPS = 1.4;
const LENS = 5.1;

function build({ make }: Ground): void {
	const { x, z } = TRIPOD;
	make.solid([1.4, 5, 1.4], [x, 2.5, z]);
	make.finished("hall/camera", [2.6, 6, 2.6], [x, 3, z], 90, () => {
		for (const turn of [0, 120, 240]) {
			const way = math.rad(turn);
			const [dx, dz] = [math.cos(way), -math.sin(way)];
			make.block([0.16, 4.6, 0.16], [x + dx * 0.55, 2.2, z + dz * 0.55], OAK, Wood, [0, turn, 14]);
		}
		make.tube(0.3, 0.5, [x, 4.4, z], BRASS, Metal, [0, 0, 90]);
		make.block([0.5, 1.2, 1.3], [x - 0.5, LENS, z], OAK, Wood);
		make.block([0.6, 0.9, 1], [x + 0.05, LENS, z], BLACK, Fabric);
		make.block([0.2, 1.1, 1.2], [x + 0.42, LENS, z], OAK, Wood);
		make.tube(0.44, 0.52, [x + 0.68, LENS, z], BRASS, Metal);
		make.tube(0.06, 0.4, [x + 0.91, LENS, z], rgb(58, 72, 92), Glass);
		// The cloth somebody hides under.
		make.block([0.9, 0.1, 1.5], [x - 1.1, LENS + 0.6, z], CLOTH, Fabric, [0, 0, 16]);
		for (const side of [-0.74, 0.74])
			make.block([0.9, 0.8, 0.06], [x - 1.05, LENS + 0.16, z + side], CLOTH, Fabric, [0, 0, 10]);
	});
	// And the pan that flashes, on its own arm.
	make.finished("hall/camera flash", [1.337, 1.699, 0.568], [x - 0.34, 6.38, z - 1], 90, () => {
		make.block([0.14, 0.14, 0.9], [x - 0.3, LENS + 0.5, z - 0.95], BRASS, Metal);
		make.tube(1.1, 0.12, [x - 0.3, LENS + 1, z - 1.36], BRASS, Metal, [0, 0, 90]);
		make.block([0.12, 0.34, 1], [x - 0.2, LENS + 1.7, z - 1.36], rgb(150, 146, 138), Metal, [0, 0, 18]);
	});
}

export function photograph(ground: Ground): ReadonlyArray<Play> {
	const { family, hall, hands, make, rng, tell } = ground;
	build(ground);
	const lens = make.at([TRIPOD.x + 0.9, LENS, TRIPOD.z]);
	const pan = make.at([TRIPOD.x + 0.1, LENS + 1.9, TRIPOD.z - 1.3]);
	let picture: Model | undefined;
	/** The one that is being taken. */
	let turn = 0;
	let busy = false;

	/** Every screen draws who is in it. Here it is only a frame with the day on it. */
	const hang = ({ at, who }: FamilyPhotograph) => {
		picture?.Destroy();
		const { x, y, z } = WALL;
		const model = make.group("Photograph");
		const framed = make.model("hall/photo frame", [5.4, 4, 0.3], [x - 0.15, y, z], [0, 90, 0], model) !== undefined;
		if (!framed) {
			make.block([0.3, 4, 5.4], [x - 0.1, y, z], WALNUT, Wood, undefined, model);
			make.block([0.1, 3.5, 4.9], [x + 0.08, y, z], MAT, Enum.Material.SmoothPlastic, undefined, model);
			make.block([0.1, 0.36, 2], [x + 0.12, y - 1.86, z], BRASS, Metal, undefined, model);
		}
		// Behind the edge of the frame when it has one.
		const size: V3 = framed ? [0.06, 3.1, 4.5] : [0.06, 3, 4.4];
		const print = make.block(
			size,
			[x + (framed ? -0.1 : 0.13), y, z],
			rgb(120, 98, 72),
			undefined,
			undefined,
			model,
		);
		print.Name = "Print";
		print.SetAttribute("Taken", at);
		print.SetAttribute("People", who.size());
		print.AddTag(PHOTOGRAPH_TAG);
		picture = model;
	};
	const { photograph: taken } = family.state;
	if (taken !== undefined) hang(taken);

	const expose = (by: Body) => {
		const who = new Array<Posed>();
		const at = ground.spotOf(by);
		if (by.model.Parent !== undefined && isInFrame(at)) {
			const pose = readGesture(by.record.GetAttribute(FighterAttribute.Mood)) ?? BOSS_POSE;
			who.push(posed(0, pose, at));
		}
		for (const { id, pose, at: spot } of hall.posing(isInFrame)) who.push(posed(id, pose, spot));
		tell({ kind: "flash", at: pan });
		ground.noise("shutter", lens);
		if (who.size() === 0) {
			ground.say("The camera", "A very fine picture of a wall.");
			return;
		}
		const shot: FamilyPhotograph = { at: Workspace.GetServerTimeNow(), who };
		task.delay(DEVELOPS, () => {
			if (make.folder.Parent === undefined) return;
			family.state.photograph = shot;
			// Every screen needs the people in it before the frame.
			ground.publish();
			hang(shot);
		});
	};

	const count = (by: Body, left: number, mine: number) => {
		if (turn !== mine || make.folder.Parent === undefined) return;
		if (left === 0) {
			expose(by);
			task.delay(1.6, () => {
				if (turn !== mine) return;
				busy = false;
				hands(by, undefined);
				hall.dismiss("photograph");
			});
			return;
		}
		tell({ kind: "count", left, at: lens });
		ground.noise("switch", lens);
		if (left === 1 && isInFrame(ground.spotOf(by))) hands(by, BOSS_POSE);
		task.delay(1, () => count(by, left - 1, mine));
	};

	return [
		{
			toy: {
				...{ id: "camera", at: BEHIND_CAMERA, label: "Take a family photograph" },
				...{ reach: 3.6, rests: 4, hands: { gesture: "crouch down", seconds: 1.2 } },
			},
			label: () => (busy ? undefined : "Take a family photograph"),
			begin: (by) => {
				turn += 1;
				const mine = turn;
				let begun = false;
				const start = () => {
					if (begun || turn !== mine) return;
					begun = true;
					count(by, COUNTS_FROM, mine);
				};
				busy = true;
				ground.say("The camera", "Everybody in front of the wall! You too, if you're quick.");
				if (!hall.linesUp(rng.nextInteger(0, 20), start)) start();
				// Whoever cannot find the way is not in it.
				task.delay(WAITS, start);
			},
			close: () => {
				turn += 1;
			},
		},
	];
}
