/** The cat: asleep somewhere, on her way to a saucer, or graciously letting herself be touched. Her legs and tail are moved on every screen. */

import { Ground, Play } from "server/services/home/ToyBox";
import { Mover } from "server/world/HallGames";
import { findWay } from "server/world/Walkways";
import { drawnSize, fromKit, partsOf } from "server/world/Kit";
import { turned, Workbench } from "server/world/Workbench";
import { Point } from "shared/carry/carryRules";
import {
	AT_SAUCER,
	DRINKS_FOR,
	HUNGRY_AGAIN,
	Nest,
	nestOn,
	PETTED,
	SAUCER,
	STAYS_FOR,
	TROTS,
} from "shared/family/home/cat";
import { facingTo } from "shared/family/home/hall";
import { pick } from "shared/family/home/reactions";
import { CAT_TAG } from "shared/tags";

const Workspace = game.GetService("Workspace");
const { SmoothPlastic } = Enum.Material;
const rgb = Color3.fromRGB;
const FUR = rgb(74, 68, 66);
const SHADE = rgb(44, 41, 43);
const BIB = rgb(170, 162, 146);
const EYES = rgb(206, 178, 70);
const CHINA = rgb(112, 124, 130);
const DAY = 86400;
const JUMPS = 0.45;

export type CatMood = "sleeps" | "walks" | "drinks" | "sits";

/** Looks along -Z, with her paws at zero. The beginning of a part's name tells the screens what it moves with. */
function build({ make }: Ground): Model {
	const cat = make.group("Cat");
	const size = drawnSize("street/cat");
	const made = size !== undefined ? fromKit("street/cat", size, new CFrame(0, size.Y / 2, 0)) : undefined;
	if (made === undefined) draw(make, cat);
	else for (const part of partsOf(made)) part.Parent = cat;
	// Something between her paws that never moves by itself, so that everything else can.
	const paws = make.ball(0.1, [0, 0, 0], SHADE, SmoothPlastic, cat);
	paws.Name = "Paws";
	paws.Position = Vector3.zero;
	paws.Transparency = 1;
	cat.PrimaryPart = paws;
	// Screens wait until all of her is there.
	cat.SetAttribute("Limbs", cat.GetChildren().size() - 1);
	cat.AddTag(CAT_TAG);
	return cat;
}

/** Until the finished one is there. */
function draw(make: Workbench, cat: Model): void {
	const { Ball, Cylinder, Wedge } = Enum.PartType;
	const put = (
		name: string,
		shape: Enum.PartType,
		size: readonly [number, number, number],
		at: readonly [number, number, number],
		color: Color3,
		turn: readonly [number, number, number] = [0, 0, 0],
	): Part => {
		const part = make.block(size, [0, 0, 0], color, SmoothPlastic, undefined, cat);
		part.Name = name;
		part.Shape = shape;
		part.CFrame = new CFrame(...at).mul(turned(turn));
		part.CastShadow = false;
		return part;
	};
	put("Body", Cylinder, [0.72, 0.56, 0.56], [0, 0.6, 0.06], FUR, [0, 90, 0]);
	put("Chest", Ball, [0.58, 0.58, 0.58], [0, 0.62, -0.28], FUR);
	put("Rump", Ball, [0.6, 0.6, 0.6], [0, 0.6, 0.4], FUR);
	put("Bib", Ball, [0.38, 0.38, 0.38], [0, 0.58, -0.43], BIB);
	put("Head", Ball, [0.56, 0.56, 0.56], [0, 1.02, -0.62], FUR);
	put("HeadMuzzle", Ball, [0.26, 0.26, 0.26], [0, 0.94, -0.84], BIB);
	put("HeadNose", Ball, [0.07, 0.07, 0.07], [0, 0.99, -0.97], rgb(168, 108, 104));
	for (const side of [-1, 1]) {
		put("HeadEar", Wedge, [0.08, 0.26, 0.2], [side * 0.17, 1.32, -0.6], SHADE, [0, side * 24, side * -10]);
		put("HeadEye", Ball, [0.1, 0.1, 0.1], [side * 0.13, 1.07, -0.85], EYES);
		put(`LegFront${side}`, Cylinder, [0.46, 0.17, 0.17], [side * 0.15, 0.23, -0.32], SHADE, [0, 0, 90]);
		put(`LegBack${side}`, Cylinder, [0.46, 0.2, 0.2], [side * 0.17, 0.23, 0.42], SHADE, [0, 0, 90]);
	}
	// From where it grows to its white tip.
	const [root, tip] = [new Vector3(0, 0.74, 0.62), new Vector3(0, 1.3, 1.14)];
	const tail = put("Tail", Cylinder, [tip.sub(root).Magnitude, 0.13, 0.13], [0, 0, 0], FUR);
	tail.CFrame = CFrame.lookAt(root.Lerp(tip, 0.5), tip).mul(CFrame.Angles(0, math.rad(90), 0));
	put("TailTip", Ball, [0.17, 0.17, 0.17], [tip.X, tip.Y, tip.Z], BIB);
}

export function cat(ground: Ground): ReadonlyArray<Play> {
	const { family, hall, hands, make, noise, rng, say } = ground;
	const animal = build(ground);
	const mover = new Mover(ground.glides);
	const nest: Nest = nestOn(Workspace.GetServerTimeNow() / DAY, family.home);
	const { x, z } = SAUCER;
	make.finished("hall/saucer", [0.95, 0.15, 0.95], [x, 0.155, z], 0, () => {
		make.tube(0.1, 0.95, [x, 0.14, z], CHINA, SmoothPlastic, [0, 0, 90]);
	});
	const milk = make.tube(0.04, 0.72, [x, 0.2, z], rgb(176, 172, 160), SmoothPlastic, [0, 0, 90]);
	milk.Transparency = 1;

	let mood: CatMood = "sleeps";
	/** Goes up with everything she sets out to do. */
	let trip = 0;
	let leavesAt = math.huge;
	let hungryAt = 0;

	const does = (what: CatMood) => {
		mood = what;
		animal.SetAttribute("Does", what);
	};
	const lie = (at: Point, y: number, facing: number): CFrame =>
		new CFrame(make.at([at.x, y, at.z])).mul(CFrame.Angles(0, math.rad(-facing), 0));
	const bed = lie(nest, nest.y, nest.facing);
	animal.PivotTo(bed);
	does("sleeps");

	/** On her own four feet, and up or down at either end. Yields while she thinks about the way. */
	const walk = (from: CFrame, points: ReadonlyArray<Vector3>, rest: CFrame, arrive: () => void) => {
		trip += 1;
		const mine = trip;
		const way = [from];
		const stops = [...points, rest.Position];
		let here = from.Position;
		let far = 0;
		for (const stop of stops) {
			const ahead = stop.sub(here).mul(new Vector3(1, 0, 1));
			if (ahead.Magnitude < 0.3) continue;
			// Turned first, and then off.
			way.push(CFrame.lookAt(here, here.add(ahead)));
			way.push(CFrame.lookAt(stop, stop.add(ahead)));
			far += stop.sub(here).Magnitude;
			here = stop;
		}
		const seconds = math.max(JUMPS, far / TROTS);
		does("walks");
		mover.send([
			{ thing: animal, after: 0, seconds, way, slows: false },
			{ thing: animal, after: seconds, seconds: 0.25, way: [way[way.size() - 1], rest], slows: true },
		]);
		task.delay(seconds + 0.25, () => trip === mine && make.folder.Parent !== undefined && arrive());
	};
	const over = ({ x: px, z: pz }: Point) => make.at([px, 0.1, pz]);
	const route = (from: Point, to: Point): Array<Vector3> => {
		const found = findWay(over(from).add(new Vector3(0, 1, 0)), over(to).add(new Vector3(0, 1, 0)));
		const ground = over(from).Y;
		return (found ?? [over(from), over(to)]).map(({ X, Z }) => new Vector3(X, ground, Z));
	};
	const atSaucer = lie(AT_SAUCER, 0.1, facingTo(AT_SAUCER, SAUCER));

	const comes = () =>
		task.spawn(() => {
			const points = route(nest.foot, AT_SAUCER);
			if (make.folder.Parent === undefined) return;
			walk(animal.GetPivot(), points, atSaucer, () => {
				does("drinks");
				const mine = trip;
				task.delay(DRINKS_FOR, () => {
					if (trip !== mine || make.folder.Parent === undefined) return;
					milk.Transparency = 1;
					does("sits");
					leavesAt = os.clock() + STAYS_FOR;
				});
				hall.notice(AT_SAUCER, {
					within: 26,
					most: 2,
					says: {
						scaredy: { gesture: "hide", line: "Is it a tiger? It's a small tiger." },
						hothead: { gesture: "slump", line: "Who's a good girl. ...Nobody heard that." },
						loner: { gesture: "nod", line: "She gets it." },
						greedy: { gesture: "count", line: "Real milk? For THAT?" },
						chatterbox: { gesture: "chatting", line: "We had a cat. Well. It had us." },
						sleepyhead: { gesture: "stretch", line: "That's the life." },
						quick: { gesture: "chin up", line: "She's faster than Lou." },
					},
				});
			});
		});
	const goesHome = () => {
		leavesAt = math.huge;
		task.spawn(() => {
			const points = route(AT_SAUCER, nest.foot);
			if (make.folder.Parent !== undefined) walk(animal.GetPivot(), points, bed, () => does("sleeps"));
		});
	};
	return [
		{
			toy: {
				...{ id: "saucer", at: AT_SAUCER, label: "Put out some milk", reach: 3.2, rests: 2 },
				hands: { gesture: "crouch down", seconds: 1.3 },
			},
			label: () => (mood === "sleeps" && os.clock() > hungryAt ? "Put out some milk" : undefined),
			begin: () => {
				hungryAt = os.clock() + HUNGRY_AGAIN;
				milk.Transparency = 0;
				noise("pour", make.at([x, 0.5, z]));
				does("walks");
				// She has to hear about it first.
				task.delay(1.2, comes);
			},
			step: (now) => {
				if (now > leavesAt) goesHome();
			},
			close: () => {
				trip += 1;
			},
		},
		...[true, false].map(
			(asleep): Play => ({
				toy: {
					...{ id: asleep ? "cat asleep" : "cat", at: asleep ? nest.foot : AT_SAUCER },
					...{ label: "Pet the cat", reach: asleep ? 3.4 : 4, rests: 1.6 },
				},
				label: () => (mood === (asleep ? "sleeps" : "sits") ? "Pet the cat" : undefined),
				begin: (by) => {
					hands(by, asleep && nest.y > 2 ? "reach" : "crouch down", 1.4);
					animal.SetAttribute("Petted", Workspace.GetServerTimeNow());
					say("The cat", pick(PETTED, rng));
					if (!asleep) leavesAt = os.clock() + STAYS_FOR;
				},
			}),
		),
	];
}
