/** Finds a way on foot from one place to another. Yields while Roblox thinks about it. */

const PathfindingService = game.GetService("PathfindingService");

export function findWay(from: Vector3, to: Vector3): Array<Vector3> | undefined {
	const path = PathfindingService.CreatePath({ AgentRadius: 2, AgentHeight: 5, AgentCanJump: false });
	const [ok] = pcall(() => path.ComputeAsync(from, to));
	if (!ok || path.Status !== Enum.PathStatus.Success) return undefined;
	return path.GetWaypoints().map((waypoint) => waypoint.Position);
}
