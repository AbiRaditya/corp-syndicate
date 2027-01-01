/** A door nobody can open without the key, drawn on both sides of a wall that has none in its finished model. */

import { Scene } from "server/jobs/scene";
import { box } from "server/world/JobProps";
import { Rect } from "shared/world/districtLayout";

const M = Enum.Material;
const DOOR = Color3.fromRGB(52, 78, 70);
const FRAME = Color3.fromRGB(74, 66, 60);
const NIGHT = Color3.fromRGB(12, 12, 16);
const THICK = 0.3;

export class LockedDoor {
	public open = false;
	private readonly solid: Part;
	private readonly leaves = new Array<Part>();

	constructor(scene: Scene, level: Instance, { x0, x1, z0, z1 }: Rect, top: number) {
		const [wide, x, z] = [x1 - x0, (x0 + x1) / 2, (z0 + z1) / 2];
		const middle = scene.place({ x, z }, top / 2);
		this.solid = box("LockedDoor", new Vector3(wide, top, 2), middle, { color: DOOR, solid: true }, level);
		this.solid.Transparency = 1;
		// The wall around it was drawn without a door, so there is one on either side of it.
		for (const side of [z0, z1]) {
			const face = scene.place({ x, z: side }, top / 2);
			const frame = new Vector3(wide + 0.9, top + 0.5, THICK);
			box("LockedDoorFrame", frame, face, { color: FRAME, material: M.Wood }, level);
			const out = side === z0 ? -0.1 : 0.1;
			const dark = face.add(new Vector3(0, 0, out));
			box("LockedDoorway", new Vector3(wide, top, THICK), dark, { color: NIGHT }, level);
			const leaf = new CFrame(face.add(new Vector3(0, 0, out * 2.5)));
			this.leaves.push(
				box("LockedDoorLeaf", new Vector3(wide, top, THICK), leaf, { color: DOOR, material: M.Metal }, level),
			);
		}
	}

	public unlock(): void {
		this.open = true;
		this.solid.CanCollide = false;
		this.solid.CanQuery = false;
		for (const leaf of this.leaves) {
			// Back against the wall, on its hinges.
			const hinge = leaf.CFrame.mul(new CFrame(-leaf.Size.X / 2, 0, 0));
			leaf.CFrame = hinge.mul(CFrame.Angles(0, math.rad(105), 0)).mul(new CFrame(leaf.Size.X / 2, 0, 0));
		}
	}
}
