/** Builds the parking garage from its layout, and the few things in it that move or light up. */

import { AMBER, CASE_SIZE, TEAL } from "server/jobs/cross/case";
import { buildPlace, PlaceMap } from "server/jobs/scenery";
import { buildOwnCar } from "server/jobs/tuesday/props";
import { box, group } from "server/world/JobProps";
import { buildSign } from "server/world/WorldBuilder";
import {
	CAR_LOAD,
	GARAGE_BLOCKS,
	GARAGE_PAINTS,
	GARAGE_SEE_THROUGH,
	GARAGE_TRIM,
	GARAGE_UNSEEN,
	LANE_Z,
	RAMP,
	SHAFT,
	THEIR_CAR_X,
	UPSTAIRS,
} from "shared/jobs/crossLayout";
import { Spot } from "shared/world/districtLayout";
import { Placement } from "shared/world/worldMap";

const M = Enum.Material;
const IRON = Color3.fromRGB(48, 48, 54);
const STEEL = Color3.fromRGB(128, 134, 142);
const HAZARD = Color3.fromRGB(244, 190, 40);
const GO = Color3.fromRGB(96, 220, 120);
const CONCRETE = Color3.fromRGB(158, 154, 148);
const OWN_PAINT = Color3.fromRGB(120, 44, 50);
const THEIR_PAINT = Color3.fromRGB(34, 86, 92);
const WEST = new Vector3(-1, 0, 0);

export const GARAGE: PlaceMap = {
	name: "Garage",
	blocks: GARAGE_BLOCKS,
	paints: GARAGE_PAINTS,
	unseen: GARAGE_UNSEEN,
	seeThrough: GARAGE_SEE_THROUGH,
	pieces: GARAGE_TRIM,
};
export function buildGarage(placement: Placement): Folder {
	const folder = buildPlace(GARAGE, placement);
	const at = (x: number, y: number, z: number) => new Vector3(placement.originX + x, y, placement.originZ + z);
	// A wedge stands with its tall end to the south, which is where the gallery is.
	const ramp = new Instance("WedgePart");
	ramp.Name = "Ramp";
	ramp.Anchored = true;
	ramp.Size = new Vector3(RAMP.x1 - RAMP.x0, UPSTAIRS, RAMP.z1 - RAMP.z0);
	ramp.CFrame = new CFrame(at((RAMP.x0 + RAMP.x1) / 2, UPSTAIRS / 2, (RAMP.z0 + RAMP.z1) / 2));
	ramp.Color = CONCRETE;
	ramp.Material = M.Concrete;
	ramp.Parent = folder;
	const own = buildOwnCar(at(-55, 0.1, CAR_LOAD.z), OWN_PAINT, folder);
	own.PivotTo(CFrame.lookAt(own.GetPivot().Position, own.GetPivot().Position.add(WEST)));
	return folder;
}

/** It drives nose first to the west. */
export function buildTheirCar(place: (spot: Spot, y?: number) => Vector3, parent: Instance): Model {
	const at = place({ x: THEIR_CAR_X, z: LANE_Z }, 0.1);
	const car = buildOwnCar(at, THEIR_PAINT, parent);
	car.PivotTo(CFrame.lookAt(at, at.add(WEST)));
	return car;
}

/** The platform of the passenger lift. Its middle is where feet stand. */
export function buildPlatform(at: Vector3, parent: Instance): Model {
	const root = box("Platform", new Vector3(9, 0.5, 9), at.add(new Vector3(0, -0.12, 0)), {
		color: STEEL,
		material: M.DiamondPlate,
	});
	const edges = [-4.4, 4.4].map((z) =>
		box("PlatformEdge", new Vector3(9, 0.56, 0.5), at.add(new Vector3(0, -0.1, z)), { color: HAZARD }),
	);
	const middle = box("PlatformMiddle", new Vector3(1, 0.2, 1), at, { color: IRON });
	middle.Transparency = 1;
	return group("PassengerLift", [middle, root, ...edges], parent);
}

/** The arm across the way out. It never opens, but it does try. */
export class Arm {
	private readonly bar: Part;
	private readonly rest: CFrame;

	constructor(place: (spot: Spot, y?: number) => Vector3, parent: Instance) {
		const hinge = place({ x: -40.5, z: -120.4 }, 3.6);
		this.rest = new CFrame(hinge);
		this.bar = box("Arm", new Vector3(0.5, 0.8, 9.4), hinge, { color: HAZARD }, parent);
		this.lift(0);
	}

	/** Degrees off level. */
	public lift(degrees: number): void {
		// It turns about its south end.
		this.bar.CFrame = this.rest.mul(CFrame.Angles(math.rad(degrees), 0, 0)).mul(new CFrame(0, 0, -4.7));
	}
}

export const CASE_HEIGHT = CASE_SIZE.Y;
/** A case on show, for when nobody can carry it. */
export function buildCaseProp(at: Vector3, color: Color3, parent: Instance): Part {
	return box("CaseProp", CASE_SIZE, at, { color, material: M.Leather }, parent);
}

// ── Going down ─────────────────────────────────────────────────────────────

/** The second car lift: a platform between four masts. */
export function buildCarLift(at: Vector3, parent: Instance): Model {
	const middle = box("CarLiftMiddle", Vector3.one, at, { color: IRON });
	middle.Transparency = 1;
	const floor = box("CarLiftFloor", new Vector3(10.6, 0.8, 9.6), at.add(new Vector3(0, -0.4, 0)), {
		color: STEEL,
		material: M.DiamondPlate,
	});
	const edges = [-4.8, 4.8].map((z) =>
		box("CarLiftEdge", new Vector3(10.8, 1, 0.5), at.add(new Vector3(0, -0.3, z)), {
			color: TEAL,
			material: M.Neon,
		}),
	);
	return group("CarLift", [middle, floor, ...edges], parent);
}

/** Slides down the masts. Where it meets the platform is where to turn it round. */
export function buildMastLight(at: Vector3, parent: Instance): Model {
	const middle = box("LightMiddle", Vector3.one, at, { color: AMBER });
	middle.Transparency = 1;
	const bars = [-5.2, 5.2].map((z) =>
		box("MastLight", new Vector3(11.6, 0.7, 0.4), at.add(new Vector3(0, 0, z)), { color: AMBER, material: M.Neon }),
	);
	return group("MastLight", [middle, ...bars], parent);
}

/** A shutter in the front or the back of the second lift. */
export function buildShaftDoor(front: boolean, place: (spot: Spot, y?: number) => Vector3, parent: Instance): Part {
	const x = (SHAFT.x0 + SHAFT.x1) / 2;
	const z = front ? SHAFT.z1 + 0.2 : SHAFT.z0 - 0.2;
	return box("ShaftDoor", new Vector3(10, 7, 0.4), place({ x, z }, 3.5), { color: STEEL, material: M.Metal }, parent);
}

// ── Counteroffer ───────────────────────────────────────────────────────────

/** Two painted squares, and a cross between them. */
export function buildMark(at: Vector3, text: string, color: Color3, width: number, parent: Instance): void {
	const flat = box(
		"Mark",
		new Vector3(width, 0.08, width),
		at.add(new Vector3(0, 0.05, 0)),
		{ color, material: M.Neon },
		parent,
	);
	flat.Transparency = 0.35;
	const gui = new Instance("SurfaceGui");
	gui.Face = Enum.NormalId.Top;
	gui.SizingMode = Enum.SurfaceGuiSizingMode.PixelsPerStud;
	gui.PixelsPerStud = 24;
	const label = new Instance("TextLabel");
	label.Size = UDim2.fromScale(0.94, 0.94);
	label.Position = UDim2.fromScale(0.03, 0.03);
	label.BackgroundTransparency = 1;
	label.Font = Enum.Font.GothamBold;
	label.TextScaled = true;
	label.TextColor3 = IRON;
	label.Text = text;
	label.Parent = gui;
	gui.Parent = flat;
}

/** From the gallery's rail down to your car. Its low end is above everyone's head. */
export function buildChute(from: Vector3, to: Vector3, parent: Instance): void {
	const slope = CFrame.lookAt(from.add(to).div(2), to);
	const length = to.sub(from).Magnitude;
	box("Chute", new Vector3(3.4, 0.4, length), slope, { color: STEEL, material: M.Metal }, parent);
	for (const x of [-1.8, 1.8]) {
		const side = slope.mul(new CFrame(x, 0.5, 0));
		box("ChuteSide", new Vector3(0.3, 1.3, length), side, { color: HAZARD }, parent);
	}
	buildSign("RETURNS", from.add(new Vector3(0.6, 5.6, 0)), new Vector3(1, 0, 0), 8, parent);
	box(
		"ChuteMat",
		new Vector3(3, 0.1, 6),
		from.add(new Vector3(2.6, -0.95, 0)),
		{ color: GO, material: M.Neon },
		parent,
	);
}
