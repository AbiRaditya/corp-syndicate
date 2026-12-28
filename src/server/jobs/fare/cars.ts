/** Cars that follow a route, drawn like every other car in Ironvale. */

import { drawCar } from "server/world/Dressing";
import { box, group } from "server/world/JobProps";
import { Spot } from "shared/world/districtLayout";

const M = Enum.Material;
/** The middle of a car's body when its wheels are on the road. */
export const CAR_MIDDLE = 2.9;

interface Trim {
	/** A lamp on the roof, for cabs. */
	readonly lamp?: Color3;
	/** On the doors, for cars that have to be told apart. */
	readonly stripe?: Color3;
	/** Headlights that show from far away. */
	readonly lights?: boolean;
}

/** `at` is the middle of its body in the world, and `ahead` the way it faces. */
export function buildCar(name: string, color: Color3, at: Vector3, ahead: Spot, trim: Trim, parent: Instance): Model {
	// Things on a route look along their own -z.
	const frame = CFrame.lookAt(at, at.add(new Vector3(ahead.x, 0, ahead.z)));
	const body = box(`${name}Middle`, Vector3.one, frame, { color });
	body.Transparency = 1;
	const parts: Array<BasePart> = [body];
	const car = drawCar(frame.mul(new CFrame(0, 0.1 - CAR_MIDDLE, 0)).mul(CFrame.Angles(0, math.rad(180), 0)), color);
	for (const part of car.GetChildren()) if (part.IsA("BasePart")) parts.push(part);
	const { lamp, stripe, lights } = trim;
	if (lamp !== undefined) {
		const look = { color: lamp, material: M.Neon };
		parts.push(box("CabLamp", new Vector3(3.4, 1, 1.4), frame.mul(new CFrame(0, 3.5, -0.6)), look));
	}
	if (stripe !== undefined) {
		for (const side of [-4, 4]) {
			const door = frame.mul(new CFrame(side, 0.4, 0));
			parts.push(box("CarStripe", new Vector3(0.12, 0.7, 14), door, { color: stripe, material: M.Neon }));
		}
	}
	if (lights === true) {
		for (const side of [-2.6, 2.6]) {
			const look = { color: Color3.fromRGB(255, 240, 204), material: M.Neon };
			parts.push(box("Beam", new Vector3(1.2, 0.8, 0.2), frame.mul(new CFrame(side, -0.4, -9.2)), look));
		}
	}
	const model = group(name, parts, parent);
	car.Destroy();
	return model;
}
