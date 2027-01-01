/**
 * Roblox's camera stops right in front of a wall. Ours have sills, pipes and
 * door frames on them that nothing can touch, so it would end up inside those.
 * This moves it a little further away from the wall, and never past another.
 */

import { awayFrom } from "shared/camera/occlusion";
import { DRIVE_TOP } from "shared/sim/driving";
import { DECOR } from "shared/sim/sight";

const Players = game.GetService("Players");
const RunService = game.GetService("RunService");
const Workspace = game.GetService("Workspace");

/** As far as most of what hangs on a wall stands out. */
const GAP = 2.2;
/** With its back to a wall, the player's own head would fill the screen. Nearer than this, it also rises by half of what is missing. */
const ROOM = 4;
const RISES = 0.5;
const HEADROOM = 0.6;
/** Roblox's camera does not stop at anything more see-through than this either. */
const SEE_THROUGH = 0.25;

const solid = new OverlapParams();
solid.RespectCanCollide = true;
const walls = new RaycastParams();
walls.RespectCanCollide = true;
const FLAT = new Vector3(1, 0, 1);

function isWall(part: BasePart): boolean {
	const shown = (1 - part.Transparency) * (1 - part.LocalTransparencyModifier);
	return part.Anchored && shown > 1 - SEE_THROUGH && !part.HasTag(DECOR);
}

/** How far it can go up before there is a ceiling. */
function roomAbove(from: Vector3, up: number): number {
	const hit = Workspace.Raycast(from, new Vector3(0, up + HEADROOM, 0), walls);
	return hit !== undefined ? math.max(0, hit.Distance - HEADROOM) : up;
}

export function startWallGap(): void {
	RunService.BindToRenderStep("WallGap", Enum.RenderPriority.Camera.Value + 1, () => {
		const camera = Workspace.CurrentCamera;
		const root = Players.LocalPlayer.Character?.FindFirstChild("HumanoidRootPart");
		if (camera === undefined || root === undefined || camera.CameraType === Enum.CameraType.Scriptable) return;
		// Behind a car it goes through walls.
		if (root.GetAttribute(DRIVE_TOP) !== undefined) return;
		const from = camera.CFrame.Position;
		let eye = from;
		for (const part of Workspace.GetPartBoundsInRadius(from, GAP, solid)) {
			if (!isWall(part)) continue;
			const { CFrame: at, Size } = part;
			eye = eye.add(at.VectorToWorldSpace(awayFrom(Size.div(2), at.PointToObjectSpace(eye), GAP)));
		}
		if (eye === from) return;
		const push = eye.sub(from).mul(FLAT);
		const left = from.add(push).sub(camera.Focus.Position).mul(FLAT).Magnitude;
		const up = math.min(push.Magnitude, (ROOM - left) * RISES);
		camera.CFrame = camera.CFrame.add(push.add(new Vector3(0, up > 0 ? roomAbove(from.add(push), up) : 0, 0)));
	});
}
