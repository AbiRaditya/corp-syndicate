/** What a cinematic borrows while it plays. Everything taken here comes with the way to give it back. */

import { allFighters } from "client/world";

const Players = game.GetService("Players");
const Workspace = game.GetService("Workspace");

/** Farther than anybody walks meanwhile: they were moved to another place. */
const MOVED = 40;

type GiveBack = () => void;

function whereIAm(): CFrame | undefined {
	const root = Players.LocalPlayer.Character?.FindFirstChild("HumanoidRootPart") as BasePart | undefined;
	return root?.CFrame;
}

/** Only remembers the view. Whoever takes it turns the camera themselves. */
export function takeCamera(): GiveBack {
	const camera = Workspace.CurrentCamera;
	if (camera === undefined) return () => {};
	const { CFrame: view, FieldOfView: wide } = camera;
	const from = whereIAm();
	return () => {
		// Roblox may have made another one meanwhile.
		const now = Workspace.CurrentCamera ?? camera;
		const to = whereIAm();
		now.FieldOfView = wide;
		if (from === undefined || to === undefined) now.CFrame = view;
		else {
			const gap = to.Position.sub(from.Position);
			// Carried along with them, and turned with them as well when they arrived somewhere new.
			now.CFrame = gap.Magnitude > MOVED ? to.mul(from.ToObjectSpace(view)) : view.add(gap);
		}
		// Never back to where it was fixed by somebody else, or nobody would let go of it again.
		now.CameraType = Enum.CameraType.Custom;
	};
}

/** Every key and button there is, walking included, except for `own`. Whatever is held down is let go. */
export function takeControls(own: InputContext): GiveBack {
	const off = new Array<InputContext>();
	for (const each of Players.LocalPlayer.GetDescendants()) {
		if (!each.IsA("InputContext") || each === own || !each.Enabled) continue;
		each.Enabled = false;
		off.push(each);
	}
	return () => {
		for (const each of off) each.Enabled = true;
	};
}

/** Names and health over people's heads. */
export function takeNameplates(): GiveBack {
	const off = new Array<BillboardGui>();
	for (const { model } of allFighters()) {
		const plate = model?.FindFirstChild("Plate", true);
		if (plate === undefined || !plate.IsA("BillboardGui") || !plate.Enabled) continue;
		plate.Enabled = false;
		off.push(plate);
	}
	return () => {
		for (const plate of off) plate.Enabled = true;
	};
}
