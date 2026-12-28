/** Routes written on the thing that moves, so every screen can draw it smoothly between server updates. */

import { Track } from "shared/jobs/track";

export const MOVER_TAG = "Mover";

const COUNT = "Stops";
const SPEED = "Speed";
const STARTED = "StartedAt";
const SHUTTLE = "Shuttle";

export function writeTrack(mover: PVInstance, track: Track): void {
	const old = mover.GetAttribute(COUNT);
	track.points.forEach((point, index) => mover.SetAttribute(`Stop${index}`, point));
	for (let i = track.points.size(); i < (typeIs(old, "number") ? old : 0); i++) {
		mover.SetAttribute(`Stop${i}`, undefined);
	}
	mover.SetAttribute(SPEED, track.speed);
	mover.SetAttribute(SHUTTLE, track.shuttle === true);
	mover.SetAttribute(STARTED, track.startedAt);
	mover.SetAttribute(COUNT, track.points.size());
	mover.AddTag(MOVER_TAG);
}

export function clearTrack(mover: PVInstance): void {
	mover.RemoveTag(MOVER_TAG);
	mover.SetAttribute(COUNT, undefined);
}

export function readTrack(mover: Instance): Track | undefined {
	const count = mover.GetAttribute(COUNT);
	const speed = mover.GetAttribute(SPEED);
	const startedAt = mover.GetAttribute(STARTED);
	if (!typeIs(count, "number") || !typeIs(speed, "number") || !typeIs(startedAt, "number")) return undefined;
	const points = new Array<Vector3>();
	for (let i = 0; i < count; i++) {
		const point = mover.GetAttribute(`Stop${i}`);
		if (!typeIs(point, "Vector3")) return undefined;
		points.push(point);
	}
	return { points, speed, startedAt, shuttle: mover.GetAttribute(SHUTTLE) === true };
}

/** Upright, facing the way it goes. */
export function frameOn(at: Vector3, ahead: Vector3): CFrame {
	const flat = new Vector3(ahead.X, 0, ahead.Z);
	return flat.Magnitude < 0.05 ? new CFrame(at) : CFrame.lookAt(at, at.add(flat));
}
