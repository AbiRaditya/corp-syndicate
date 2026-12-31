/** What a family shows on the Strip: its car, and a copy of one recruit who only stands there. */

import { createCrewModel, Dress } from "server/world/CrewModels";
import { drawCar } from "server/world/Dressing";
import { Pose, PosedPart, Rgb } from "shared/family/style";
import { BAYS, CAR_SIZE } from "shared/world/stripLayout";

const Workspace = game.GetService("Workspace");

/** The top of the lot the cars stand on. */
const GROUND = 0.1;
const CAR_HEIGHT = 5.6;
const NAME_DISTANCE = 40;

export function toColor([r, g, b]: Rgb): Color3 {
	return Color3.fromRGB(r, g, b);
}

/** A car in this family's bay, with one unseen block that stops people. */
export function parkCar(home: number, color: Color3): Model {
	const { car, nose } = BAYS[home];
	const at = new CFrame(car.x, GROUND, car.z).mul(CFrame.Angles(0, nose === 1 ? 0 : math.rad(180), 0));
	const model = drawCar(at, color, "car/alderman");
	// Roblox's camera only stops at parts that are both visible and solid, so no part is both.
	const solid = new Instance("Part");
	solid.Name = "CarSolid";
	solid.Anchored = true;
	solid.Transparency = 1;
	solid.CastShadow = false;
	solid.Size = new Vector3(CAR_SIZE.width, CAR_HEIGHT, CAR_SIZE.length);
	solid.CFrame = at.mul(new CFrame(0, CAR_HEIGHT / 2, 0));
	solid.Parent = model;
	return model;
}

/** Each part of a body, what it hangs from, and the attachment both share. From the middle outwards. */
const JOINTS: ReadonlyArray<readonly [string, string, string]> = [
	["LowerTorso", "HumanoidRootPart", "RootRigAttachment"],
	["UpperTorso", "LowerTorso", "WaistRigAttachment"],
	["Head", "UpperTorso", "NeckRigAttachment"],
	["RightUpperArm", "UpperTorso", "RightShoulderRigAttachment"],
	["RightLowerArm", "RightUpperArm", "RightElbowRigAttachment"],
	["RightHand", "RightLowerArm", "RightWristRigAttachment"],
	["LeftUpperArm", "UpperTorso", "LeftShoulderRigAttachment"],
	["LeftLowerArm", "LeftUpperArm", "LeftElbowRigAttachment"],
	["LeftHand", "LeftLowerArm", "LeftWristRigAttachment"],
	["RightUpperLeg", "LowerTorso", "RightHipRigAttachment"],
	["RightLowerLeg", "RightUpperLeg", "RightKneeRigAttachment"],
	["RightFoot", "RightLowerLeg", "RightAnkleRigAttachment"],
	["LeftUpperLeg", "LowerTorso", "LeftHipRigAttachment"],
	["LeftLowerLeg", "LeftUpperLeg", "LeftKneeRigAttachment"],
	["LeftFoot", "LeftLowerLeg", "LeftAnkleRigAttachment"],
];

interface Piece {
	readonly part: BasePart;
	readonly holder: BasePart;
	readonly offset: CFrame;
}

/** Hair and clothes, and where they belong on the body. Noted before anybody moves. */
const worn = new WeakMap<Model, ReadonlyArray<Piece>>();

function piecesOn(model: Model): ReadonlyArray<Piece> {
	const known = worn.get(model);
	if (known !== undefined) return known;
	const pieces = new Array<Piece>();
	for (const weld of model.GetDescendants()) {
		if (!weld.IsA("WeldConstraint")) continue;
		const [holder, part] = [weld.Part0, weld.Part1];
		if (holder !== undefined && part !== undefined)
			pieces.push({ part, holder, offset: holder.CFrame.ToObjectSpace(part.CFrame) });
	}
	worn.set(model, pieces);
	return pieces;
}

/** Hold a body still. What it wears hangs from it, and so moves along without being told. */
export function freeze(model: Model): ReadonlyArray<BasePart> {
	const parts = model.GetDescendants().filter((each): each is BasePart => each.IsA("BasePart"));
	const loose = new Set(piecesOn(model).map(({ part }) => part));
	for (const part of parts) {
		part.Anchored = !loose.has(part);
		part.CanCollide = false;
		part.CanTouch = false;
	}
	return parts;
}

/**
 * Put every part where the pose wants it. An anchored body is not moved by its
 * joints, so this works it out from the attachments the joints are made of.
 * Call it before the body is in the world.
 */
export function strike(model: Model, pose: Pose): void {
	const find = (name: string) => model.FindFirstChild(name) as BasePart | undefined;
	for (const [name, parentName, joint] of JOINTS) {
		const [part, holder] = [find(name), find(parentName)];
		const inner = part?.FindFirstChild(joint) as Attachment | undefined;
		const outer = holder?.FindFirstChild(joint) as Attachment | undefined;
		if (part === undefined || holder === undefined || inner === undefined || outer === undefined) continue;
		const [x, y, z] = pose[name as PosedPart] ?? [0, 0, 0];
		const turn = CFrame.Angles(math.rad(x), math.rad(y), math.rad(z));
		part.CFrame = holder.CFrame.mul(outer.CFrame).mul(turn).mul(inner.CFrame.Inverse());
	}
	// Outside the world nothing hangs from anything yet.
	if (model.IsDescendantOf(Workspace)) return;
	for (const { part, holder, offset } of piecesOn(model)) part.CFrame = holder.CFrame.mul(offset);
}

/** Yields while the body loads. Anchored, without a weapon, and known to nothing that fights. */
export function standBeside(home: number, name: string, dress: Dress, pose: Pose): Model {
	const model = createCrewModel(name, undefined, dress);
	const { friend, nose } = BAYS[home];
	const parts = freeze(model);
	const root = model.FindFirstChild("HumanoidRootPart") as BasePart | undefined;
	if (root !== undefined) {
		const spot = new Vector3(friend.x, GROUND + 3, friend.z);
		root.CFrame = CFrame.lookAt(spot, spot.add(new Vector3(0, 0, nose)));
		strike(model, pose);
		// Nothing pulls them down, so set their feet on the ground.
		let lowest = math.huge;
		for (const part of parts) lowest = math.min(lowest, part.Position.Y - part.Size.Y / 2);
		root.CFrame = root.CFrame.add(new Vector3(0, GROUND - lowest, 0));
		strike(model, pose);
	}
	const humanoid = model.FindFirstChildOfClass("Humanoid");
	if (humanoid !== undefined) {
		humanoid.EvaluateStateMachine = false;
		humanoid.HealthDisplayType = Enum.HumanoidHealthDisplayType.AlwaysOff;
		humanoid.NameDisplayDistance = NAME_DISTANCE;
	}
	return model;
}
