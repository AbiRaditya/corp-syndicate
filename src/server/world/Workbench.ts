/** Makes the plain parts that a family's own things are put together from. Nothing is solid unless it says so. */

import { ModelId } from "shared/world/models";
import { fromKit, hasModel } from "server/world/Kit";
import { Spot } from "shared/world/districtLayout";

export type V3 = readonly [number, number, number];
const { SmoothPlastic } = Enum.Material;
const BLACK = Color3.fromRGB(28, 26, 28);

export function turned([x, y, z]: V3): CFrame {
	return CFrame.Angles(math.rad(x), math.rad(y), math.rad(z));
}

export class Workbench {
	/** `place` turns a spot on the block into one in the world. */
	constructor(
		public readonly place: (spot: Spot) => Spot,
		public readonly folder: Instance,
	) {}

	/** A place on the block, `y` above the floor, in the world. */
	public at([x, y, z]: V3): Vector3 {
		const spot = this.place({ x, z });
		return new Vector3(spot.x, y, spot.z);
	}

	public block(
		size: V3,
		at: V3,
		color: Color3,
		material: Enum.Material = SmoothPlastic,
		turn: V3 = [0, 0, 0],
		parent = this.folder,
	): Part {
		const part = new Instance("Part");
		part.Anchored = true;
		part.CanCollide = false;
		part.CanQuery = false;
		part.CanTouch = false;
		part.CastShadow = size[0] * size[1] * size[2] > 1;
		part.Size = new Vector3(...size);
		part.Color = color;
		part.Material = material;
		part.CFrame = new CFrame(this.at(at)).mul(turned(turn));
		part.Parent = parent;
		return part;
	}

	/** A cylinder: its length first, and then how wide it is. Lies along x unless it is turned. */
	public tube(
		long: number,
		wide: number,
		at: V3,
		color: Color3,
		material: Enum.Material = SmoothPlastic,
		turn: V3 = [0, 0, 0],
		parent = this.folder,
	): Part {
		const part = this.block([long, wide, wide], at, color, material, turn, parent);
		part.Shape = Enum.PartType.Cylinder;
		return part;
	}

	public ball(
		wide: number,
		at: V3,
		color: Color3,
		material: Enum.Material = SmoothPlastic,
		parent = this.folder,
	): Part {
		const part = this.block([wide, wide, wide], at, color, material, [0, 0, 0], parent);
		part.Shape = Enum.PartType.Ball;
		return part;
	}

	/** Something to walk around, for people and for whoever looks for a way. */
	public solid(size: V3, at: V3): Part {
		const part = this.block(size, at, BLACK);
		part.Transparency = 1;
		part.CastShadow = false;
		part.CanCollide = true;
		part.CanQuery = true;
		return part;
	}

	public group(name: string): Model {
		const model = new Instance("Model");
		model.Name = name;
		model.Parent = this.folder;
		return model;
	}

	/** The finished model, as large as this, or else whatever `draw` puts together. Returns whether it was there. */
	public finished(id: ModelId, size: V3, at: V3, facing: number, draw: () => void): boolean {
		if (!hasModel(id)) {
			draw();
			return false;
		}
		// Models are made looking along +z, and a facing of 180 degrees is just that.
		const frame = new CFrame(this.at(at)).mul(CFrame.Angles(0, math.rad(180 - facing), 0));
		const made = fromKit(id, new Vector3(...size), frame);
		if (made !== undefined) made.Parent = this.folder;
		return true;
	}
}
