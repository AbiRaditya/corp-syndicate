/**
 * Roblox's camera stops right in front of a wall. Ours have sills, pipes and
 * door frames on them that nothing can touch, so it would end up inside those.
 * This moves it a little further away from the wall, and never past another.
 *
 * It also goes straight through a wall that is not drawn itself but has a
 * finished model on it. In front of those it is stopped here. Past a wall it
 * goes back out gently, or it would jump at every post of a fence.
 */

import { awayFrom, letOut, newLeash } from "shared/camera/occlusion";
import { DRIVE_TOP } from "shared/sim/driving";
import { DECOR, DRAWN_OVER } from "shared/sim/sight";

const CollectionService = game.GetService("CollectionService");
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
/** Away for this long, or this far off all at once, and the camera starts anew. */
const ELSEWHERE = { seconds: 0.2, studs: 8 };
/** In front of a wall, like Roblox does it. */
const SHORT_OF = 0.1;
const drawnOver = new RaycastParams();
drawnOver.FilterType = Enum.RaycastFilterType.Include;
drawnOver.RespectCanCollide = true;

function isWall(part: BasePart): boolean {
	const shown = (1 - part.Transparency) * (1 - part.LocalTransparencyModifier);
	const wall = shown > 1 - SEE_THROUGH || part.HasTag(DRAWN_OVER);
	return part.Anchored && wall && !part.HasTag(DECOR);
}

/** How far it can go up before there is a ceiling. */
function roomAbove(from: Vector3, up: number): number {
	const hit = Workspace.Raycast(from, new Vector3(0, up + HEADROOM, 0), walls);
	return hit !== undefined ? math.max(0, hit.Distance - HEADROOM) : up;
}

/** As far towards the camera as nothing with a model on it is in between. */
function stopped(focus: Vector3, eye: Vector3): Vector3 {
	const way = eye.sub(focus);
	const hit = Workspace.Raycast(focus, way, drawnOver);
	return hit !== undefined ? focus.add(way.Unit.mul(math.max(0, hit.Distance - SHORT_OF))) : eye;
}

function keepList(): void {
	const list = () => (drawnOver.FilterDescendantsInstances = CollectionService.GetTagged(DRAWN_OVER));
	let due = false;
	// A whole place arrives at once.
	const soon = () => {
		if (due) return;
		due = true;
		task.defer(() => {
			due = false;
			list();
		});
	};
	CollectionService.GetInstanceAddedSignal(DRAWN_OVER).Connect(soon);
	CollectionService.GetInstanceRemovedSignal(DRAWN_OVER).Connect(soon);
	list();
}

export function startWallGap(): void {
	keepList();
	let leash = newLeash(0);
	let about = Vector3.zero;
	let usedAt = 0;
	RunService.BindToRenderStep("WallGap", Enum.RenderPriority.Camera.Value + 1, (dt) => {
		const camera = Workspace.CurrentCamera;
		const root = Players.LocalPlayer.Character?.FindFirstChild("HumanoidRootPart");
		if (camera === undefined || root === undefined || camera.CameraType === Enum.CameraType.Scriptable) return;
		// Behind a car it goes through walls.
		if (root.GetAttribute(DRIVE_TOP) !== undefined) return;
		const was = camera.CFrame.Position;
		const focus = camera.Focus.Position;
		const now = os.clock();
		const way = stopped(focus, was).sub(focus);
		const room = way.Magnitude;
		// Somewhere else, or back from a scene: nothing to go on from.
		if (now - usedAt > ELSEWHERE.seconds || focus.sub(about).Magnitude > ELSEWHERE.studs) leash = newLeash(room);
		[about, usedAt] = [focus, now];
		const from = room > 0.01 ? focus.add(way.Unit.mul(letOut(leash, room, now, dt))) : was;
		if (from !== was) camera.CFrame = camera.CFrame.add(from.sub(was));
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
