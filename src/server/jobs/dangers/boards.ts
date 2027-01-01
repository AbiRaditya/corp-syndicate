/** Boards over one of the ways in. */

import { Scene } from "server/jobs/scene";
import { box } from "server/world/JobProps";
import { WayIn } from "shared/watch/plan";

const M = Enum.Material;
const WOOD: ReadonlyArray<Color3> = [
	Color3.fromRGB(134, 98, 62),
	Color3.fromRGB(116, 84, 54),
	Color3.fromRGB(150, 112, 74),
];
const BOARD = 2;
const THICK = 0.4;
const HANGS = math.rad(2.5);

export function boardUp(scene: Scene, level: Instance, { over, from = 0, top }: WayIn): void {
	const { x0, x1, z0, z1 } = over;
	const [wide, high] = [x1 - x0, top - from];
	const middle = scene.place({ x: (x0 + x1) / 2, z: (z0 + z1) / 2 }, from + high / 2);
	const solid = box("Boarded", new Vector3(wide, high, z1 - z0), middle, { color: WOOD[0], solid: true }, level);
	solid.Transparency = 1;
	const count = math.ceil(high / BOARD);
	// Seen from the street and from inside, and nailed up in a hurry.
	for (const z of [z1, z0])
		for (let i = 0; i < count; i++) {
			const at = scene.place({ x: (x0 + x1) / 2, z }, from + (i + 0.5) * (high / count));
			const frame = new CFrame(at).mul(CFrame.Angles(0, 0, ((i % 3) - 1) * HANGS));
			const size = new Vector3(wide + 0.8, high / count - 0.25, THICK);
			box("Board", size, frame, { color: WOOD[i % WOOD.size()], material: M.WoodPlanks }, level);
		}
}
