/** Finds a way on foot from one place to another. Yields while Roblox thinks about it. */

import { stepsAround, wayBy } from "shared/world/stepOff";

const PathfindingService = game.GetService("PathfindingService");
const Workspace = game.GetService("Workspace");

/** From their middle to the floor. */
const STANDS = 3.2;
/** Nobody climbs for it, and nobody jumps from a gallery. */
const DROP = 4.5;
const RISE = 0.8;
const PERSON = new Vector3(2, 4.4, 2);

export function findWay(from: Vector3, to: Vector3): Array<Vector3> | undefined {
	return ask(from, to) ?? wayBy(from, to, firmAround(from, to), ask);
}

function ask(from: Vector3, to: Vector3): Array<Vector3> | undefined {
	const path = PathfindingService.CreatePath({ AgentRadius: 2, AgentHeight: 5, AgentCanJump: false });
	const [ok] = pcall(() => path.ComputeAsync(from, to));
	if (!ok || path.Status !== Enum.PathStatus.Success) return undefined;
	return path.GetWaypoints().map((waypoint) => waypoint.Position);
}

/** Floor within a step or two that somebody fits on, with nothing in between. */
function firmAround(from: Vector3, to: Vector3): Array<Vector3> {
	const params = new RaycastParams();
	params.RespectCanCollide = true;
	const out = new Array<Vector3>();
	for (const spot of stepsAround(from, to)) {
		if (Workspace.Raycast(from, spot.sub(from), params) !== undefined) continue;
		const floor = Workspace.Raycast(spot, new Vector3(0, -STANDS - DROP, 0), params);
		if (floor === undefined || floor.Position.Y > from.Y - STANDS + RISE) continue;
		const middle = floor.Position.add(new Vector3(0, STANDS, 0));
		if (Workspace.GetPartBoundsInBox(new CFrame(middle), PERSON).some((part) => part.CanCollide)) continue;
		out.push(floor.Position);
	}
	return out;
}
