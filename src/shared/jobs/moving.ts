/** Routes written on the thing that moves, so every screen can draw it smoothly between server updates. */

import { Track } from "shared/jobs/track";

export const MOVER_TAG = "Mover";

/** The stops in one piece of text. Attributes have no room for a long railway. */
const ROUTE = "Route";
const SPEED = "Speed";
const STARTED = "StartedAt";
const SHUTTLE = "Shuttle";

/** Read once, not on every frame. */
const known = new Map<string, ReadonlyArray<Vector3>>();
const MOST_KNOWN = 200;

function textOf(points: ReadonlyArray<Vector3>): string {
	return points.map(({ X, Y, Z }) => string.format("%.2f,%.2f,%.2f", X, Y, Z)).join(";");
}

function pointsIn(text: string): ReadonlyArray<Vector3> {
	const before = known.get(text);
	if (before !== undefined) return before;
	const points = text.split(";").map((each) => {
		const [x, y, z] = each.split(",");
		return new Vector3(tonumber(x) ?? 0, tonumber(y) ?? 0, tonumber(z) ?? 0);
	});
	if (known.size() >= MOST_KNOWN) known.clear();
	known.set(text, points);
	return points;
}

export function writeTrack(mover: PVInstance, track: Track): void {
	let route = mover.FindFirstChild(ROUTE) as StringValue | undefined;
	if (route === undefined) {
		route = new Instance("StringValue");
		route.Name = ROUTE;
		route.Parent = mover;
	}
	route.Value = textOf(track.points);
	mover.SetAttribute(SPEED, track.speed);
	mover.SetAttribute(SHUTTLE, track.shuttle === true);
	mover.SetAttribute(STARTED, track.startedAt);
	mover.AddTag(MOVER_TAG);
}

export function clearTrack(mover: PVInstance): void {
	mover.RemoveTag(MOVER_TAG);
	mover.SetAttribute(STARTED, undefined);
}

export function readTrack(mover: Instance): Track | undefined {
	const route = mover.FindFirstChild(ROUTE);
	const speed = mover.GetAttribute(SPEED);
	const startedAt = mover.GetAttribute(STARTED);
	if (route === undefined || !route.IsA("StringValue")) return undefined;
	if (!typeIs(speed, "number") || !typeIs(startedAt, "number")) return undefined;
	return { points: pointsIn(route.Value), speed, startedAt, shuttle: mover.GetAttribute(SHUTTLE) === true };
}

/** Upright, facing the way it goes. */
export function frameOn(at: Vector3, ahead: Vector3): CFrame {
	const flat = new Vector3(ahead.X, 0, ahead.Z);
	return flat.Magnitude < 0.05 ? new CFrame(at) : CFrame.lookAt(at, at.add(flat));
}
