/** Plain gray wagons: what people stand on, and apart from that what they see, so a screen can rock one without moving the other. */

import { box } from "server/world/JobProps";
import { RIDE_SECONDS, RIDE_SEED, RIDE_STARTED, TRAIN_TAG, WAGON_INDEX, WAGON_TAG } from "shared/train/marks";
import { CARGO, DECK, ENGINE_Z0, HALF_WIDE, PADS, RAILS, WAGONS } from "shared/train/wagons";

const Workspace = game.GetService("Workspace");
const M = Enum.Material;
const IRON = Color3.fromRGB(62, 62, 70);
const PAINTS = [
	Color3.fromRGB(132, 74, 60),
	Color3.fromRGB(92, 94, 100),
	Color3.fromRGB(112, 118, 126),
	Color3.fromRGB(146, 62, 52),
];
const ROOF = Color3.fromRGB(104, 100, 102);
const CRATE = Color3.fromRGB(166, 126, 80);

export const TRUCK_X = 13.4;
export const TRUCK_Z = -28;

interface TrainSet {
	readonly folder: Folder;
	/** What the last wagon is made of, to stand on. */
	readonly last: ReadonlyArray<Part>;
	readonly truck: { readonly seen: Model; readonly solid: ReadonlyArray<Part> };
	readonly lever: Part;
}

export function buildTrain(origin: Vector3, seed: number, seconds: number): TrainSet {
	const folder = new Instance("Folder");
	folder.Name = "TrainTryOut";
	const at = (x: number, y: number, z: number) => origin.add(new Vector3(x, y, z));
	const solid = (size: Vector3, x: number, y: number, z: number) => {
		const part = box("Footing", size, at(x, y, z), { color: IRON, solid: true }, folder);
		part.Transparency = 1;
		part.CastShadow = false;
		return part;
	};
	const wagonOf = (index: number, middle: number) => {
		const model = new Instance("Model");
		model.Name = `Wagon${index}`;
		const root = box("Root", Vector3.one, at(0, RAILS, middle), { color: IRON }, model);
		root.Transparency = 1;
		model.PrimaryPart = root;
		model.SetAttribute(WAGON_INDEX, index);
		model.AddTag(WAGON_TAG);
		model.Parent = folder;
		const see = (size: Vector3, x: number, y: number, z: number, color: Color3, material?: Enum.Material) =>
			box("Seen", size, at(x, y, z), { color, material }, model);
		return see;
	};
	const last = new Array<Part>();
	PADS.forEach(({ z0, z1, top, wagon, id }) => {
		const wide = id === "tank" ? 5.4 : HALF_WIDE * 2;
		const part = solid(new Vector3(wide, 2, z1 - z0), 0, top - 1, (z0 + z1) / 2);
		if (wagon === 3) last.push(part);
	});
	// Crates are as deep as they are high, or somebody could get under them.
	const crates = PADS.filter(({ top, wagon }) => wagon === 1 && top > DECK);
	for (const { z0, z1, top } of crates)
		solid(new Vector3(10, top - DECK, z1 - z0), 0, (top + DECK) / 2, (z0 + z1) / 2);
	for (const { x0, x1, z0, z1 } of CARGO)
		solid(new Vector3(x1 - x0, 4.5, z1 - z0), (x0 + x1) / 2, DECK + 2.25, (z0 + z1) / 2);

	WAGONS.forEach(({ name, z0, z1 }, index) => {
		const middle = (z0 + z1) / 2;
		const long = z1 - z0;
		const see = wagonOf(index, middle);
		const paint = PAINTS[index];
		see(new Vector3(9, 1.2, long), 0, RAILS + 3.4, middle, IRON, M.Metal);
		for (const end_z of [z0 + 6, z1 - 6]) {
			see(new Vector3(7, 2.6, 7), 0, RAILS + 1.6, end_z, Color3.fromRGB(44, 42, 46));
		}
		see(new Vector3(1.2, 1, 3.4), 0, RAILS + 3.2, z1 + 1.6, IRON, M.Metal);
		if (name === "flatcar") {
			see(new Vector3(10, 1, long), 0, DECK - 0.5, middle, Color3.fromRGB(122, 88, 60), M.WoodPlanks);
			for (const { z0: a, z1: b, top } of crates) {
				for (const x of [-2.55, 2.55])
					see(
						new Vector3(4.8, top - DECK, b - a - 0.2),
						x,
						(top + DECK) / 2,
						(a + b) / 2,
						CRATE,
						M.WoodPlanks,
					);
			}
			for (const { x0, x1, z0: a, z1: b } of CARGO)
				see(new Vector3(x1 - x0, 4.5, b - a), (x0 + x1) / 2, DECK + 2.25, (a + b) / 2, CRATE, M.WoodPlanks);
			return;
		}
		if (name === "tank") {
			const tank = see(new Vector3(long - 1, 9.4, 9.4), 0, -5, middle, paint, M.Metal);
			tank.Shape = Enum.PartType.Cylinder;
			tank.CFrame = new CFrame(at(0, -5, middle)).mul(CFrame.Angles(0, math.pi / 2, 0));
			see(new Vector3(5.4, 0.4, long), 0, -0.2, middle, ROOF, M.DiamondPlate);
			for (const x of [-2.6, 2.6]) see(new Vector3(0.2, 0.3, long), x, 0.1, middle, Color3.fromRGB(244, 190, 40));
			return;
		}
		see(new Vector3(9.6, 9, long - 0.4), 0, -5.1, middle, paint, M.WoodPlanks);
		see(new Vector3(10, 0.7, long), 0, -0.35, middle, ROOF, M.Metal);
		for (let z = z0 + 5; z < z1 - 2; z += 6) see(new Vector3(10.1, 0.12, 0.4), 0, 0.05, z, IRON);
		for (const x of [-4.9, 4.9]) see(new Vector3(0.25, 0.25, long), x, 0.1, middle, Color3.fromRGB(244, 190, 40));
	});
	// Ladders at both ends of every wagon, where whoever fell climbs back up.
	for (const { z0, z1 } of WAGONS) {
		for (const z of [z0 + 2, z1 - 2]) {
			for (const x of [-5.2, 5.2]) {
				for (let y = RAILS + 3; y < -0.5; y += 1.5)
					box(
						"Rung",
						new Vector3(0.3, 0.25, 1.8),
						at(x, y, z),
						{ color: Color3.fromRGB(128, 122, 112) },
						folder,
					);
			}
		}
	}
	const see = wagonOf(4, ENGINE_Z0 + 21);
	see(new Vector3(9, 8, 36), 0, -5, ENGINE_Z0 + 20, Color3.fromRGB(48, 50, 58), M.Metal);
	see(new Vector3(10, 11, 9), 0, -4, ENGINE_Z0 + 37, Color3.fromRGB(56, 58, 66), M.Metal);
	const stack = see(new Vector3(5, 3, 3), 0, 1, ENGINE_Z0 + 8, IRON, M.Metal);
	stack.Shape = Enum.PartType.Cylinder;
	stack.CFrame = new CFrame(at(0, 1, ENGINE_Z0 + 8)).mul(CFrame.Angles(0, 0, math.pi / 2));
	stack.Name = "Stack";

	const lever = box(
		"Pin",
		new Vector3(0.7, 3.4, 0.7),
		at(1.6, 1.5, 37.2),
		{ color: Color3.fromRGB(200, 52, 44) },
		folder,
	);

	// Alongside, for getting aboard.
	const truck = new Instance("Model");
	truck.Name = "Truck";
	const bed = box(
		"Bed",
		new Vector3(8, 1, 20),
		at(TRUCK_X, DECK - 0.5, TRUCK_Z),
		{ color: Color3.fromRGB(112, 84, 58) },
		truck,
	);
	truck.PrimaryPart = bed;
	box(
		"Cab",
		new Vector3(8, 6, 7),
		at(TRUCK_X, DECK + 1, TRUCK_Z - 13.5),
		{ color: Color3.fromRGB(64, 92, 84) },
		truck,
	);
	for (const z of [-14, 6]) {
		box(
			"Wheels",
			new Vector3(8.6, 3.4, 3.4),
			at(TRUCK_X, RAILS + 0.7, TRUCK_Z + z),
			{ color: Color3.fromRGB(34, 32, 34) },
			truck,
		);
	}
	truck.Parent = folder;
	const under = [solid(new Vector3(8, 2, 20), TRUCK_X, DECK - 1, TRUCK_Z)];
	// Not much of a wall, but nobody drives a truck without one.
	under.push(solid(new Vector3(0.6, 6, 20), TRUCK_X + 4, DECK + 2, TRUCK_Z));

	folder.SetAttribute(RIDE_SEED, seed);
	folder.SetAttribute(RIDE_SECONDS, seconds);
	folder.SetAttribute(RIDE_STARTED, Workspace.GetServerTimeNow());
	folder.SetAttribute("Origin", origin);
	folder.AddTag(TRAIN_TAG);
	folder.Parent = Workspace;
	return { folder, last, truck: { seen: truck, solid: under }, lever };
}
