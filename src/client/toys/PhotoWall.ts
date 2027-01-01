/** The family's own photograph. Who is in it comes with the save, and every screen develops it for itself. */

import { Figure, Pose } from "client/places/figure";
import { FamilyPhotograph, FamilyState, Posed } from "shared/family/familyTypes";
import { EasePose } from "shared/family/home/beats";
import { GESTURES, isGesture } from "shared/family/home/gestures";
import { FamilyView } from "shared/family/messages";
import { Person } from "shared/family/wardrobe/finished";
import { RemoteName, waitForRemote } from "shared/remotes";
import { PHOTOGRAPH_TAG } from "shared/tags";

const CollectionService = game.GetService("CollectionService");
const SEPIA = Color3.fromRGB(226, 190, 140);
const PAPER = Color3.fromRGB(172, 142, 102);
/** Joints as gestures know them, and the limb each of them turns. */
const LIMBS: ReadonlyArray<readonly [keyof EasePose, string]> = [
	["Waist", "UpperTorso"],
	["Neck", "Head"],
	["RightShoulder", "RightUpperArm"],
	["RightElbow", "RightLowerArm"],
	["LeftShoulder", "LeftUpperArm"],
	["LeftElbow", "LeftLowerArm"],
	["RightHip", "RightUpperLeg"],
	["RightKnee", "RightLowerLeg"],
	["LeftHip", "LeftUpperLeg"],
	["LeftKnee", "LeftLowerLeg"],
];
const LENS = 34;
/** As far away as it takes to get all of them in. */
const LEAST_FAR = 9;
const PER_STUD = 1.25;

let latest: FamilyState | undefined;

function poseFrom(gesture: string): { readonly pose: Pose; readonly low: number } {
	const first = isGesture(gesture) ? GESTURES[gesture].beats[0] : undefined;
	const pose: Pose = {};
	for (const [joint, limb] of LIMBS) {
		const [x, y, z] = first?.pose[joint] ?? [0, 0, 0];
		pose[limb] = CFrame.Angles(math.rad(x), math.rad(y), math.rad(z));
	}
	return { pose, low: first?.low ?? 0 };
}

/** As they looked at home, or as they were last seen. Somebody who is gone is still in the picture. */
function personOf(state: FamilyState, { id }: Posed): Person | undefined {
	// Their own head is not one of ours, so here they have a plain one.
	if (id === 0) return { outfit: state.bossLook, complexion: 0 };
	const recruit = state.recruits.find((each) => each.id === id);
	if (recruit !== undefined) {
		const { complexion, face, wardrobe } = recruit;
		return { complexion, face, outfit: wardrobe.home };
	}
	return [...state.graves, ...state.alumni].find((each) => each.id === id);
}

function develop(print: BasePart, state: FamilyState, { who }: FamilyPhotograph): void {
	print.FindFirstChildOfClass("SurfaceGui")?.Destroy();
	const gui = new Instance("SurfaceGui");
	gui.Face = Enum.NormalId.Right;
	gui.SizingMode = Enum.SurfaceGuiSizingMode.PixelsPerStud;
	gui.PixelsPerStud = 90;
	gui.LightInfluence = 1;
	gui.MaxDistance = 70;
	const view = new Instance("ViewportFrame");
	view.Size = UDim2.fromScale(1, 1);
	view.BackgroundColor3 = PAPER;
	view.BorderSizePixel = 0;
	view.ImageColor3 = SEPIA;
	view.Ambient = Color3.fromRGB(150, 144, 136);
	view.LightColor = Color3.fromRGB(255, 240, 214);
	view.LightDirection = new Vector3(0.5, -0.7, 1);
	let widest = 2;
	for (const posed of who) {
		const person = personOf(state, posed);
		if (person === undefined) continue;
		const { across, back, pose: gesture } = posed;
		const { pose, low } = poseFrom(gesture);
		const figure = new Figure(person, undefined, view);
		// They look along -Z, and to the right of the camera is to the left of them.
		figure.hold(new CFrame(-across, -low, back), pose);
		widest = math.max(widest, math.abs(across) + 1.4);
	}
	const floor = new Instance("Part");
	floor.Anchored = true;
	floor.Size = new Vector3(40, 0.2, 14);
	floor.Position = new Vector3(0, -0.35, 2);
	floor.Color = Color3.fromRGB(118, 88, 60);
	floor.Material = Enum.Material.SmoothPlastic;
	floor.Parent = view;
	const wall = floor.Clone();
	wall.Size = new Vector3(40, 22, 0.4);
	wall.Position = new Vector3(0, 10, 6.4);
	wall.Color = Color3.fromRGB(150, 126, 92);
	wall.Parent = view;
	const camera = new Instance("Camera");
	camera.FieldOfView = LENS;
	const far = math.max(LEAST_FAR, widest * 2 * PER_STUD);
	camera.CFrame = CFrame.lookAt(new Vector3(0, 3.5, -far), new Vector3(0, 2.7, 1));
	camera.Parent = view;
	view.CurrentCamera = camera;
	view.Parent = gui;
	// Worn at the edges, as if it had always hung there.
	const edge = new Instance("UIStroke");
	edge.Color = Color3.fromRGB(70, 50, 34);
	edge.Thickness = 5;
	edge.Transparency = 0.55;
	edge.Parent = view;
	gui.Parent = print;
}

/** Call it whenever something is hung up, or the family has changed. */
function look(print: Instance): void {
	const state = latest;
	const { photograph } = state ?? {};
	if (state === undefined || photograph === undefined || !print.IsA("BasePart")) return;
	const taken = print.GetAttribute("Taken");
	if (taken !== photograph.at || print.GetAttribute("Seen") === taken) return;
	print.SetAttribute("Seen", taken);
	task.spawn(() => develop(print, state, photograph));
}

export function startPhotoWall(): void {
	CollectionService.GetInstanceAddedSignal(PHOTOGRAPH_TAG).Connect(look);
	waitForRemote(RemoteName.Family).OnClientEvent.Connect((view) => {
		latest = (view as FamilyView).state;
		for (const each of CollectionService.GetTagged(PHOTOGRAPH_TAG)) look(each);
	});
}
