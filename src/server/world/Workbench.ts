/** Makes the plain parts that a family's own things are put together from. Nothing is solid unless it says so. */

import { ModelId } from "shared/world/models";
import { fromKit, partsOf } from "server/world/Kit";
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

	/** The finished model in this box, turned from how it was drawn, or nothing when there is none. */
	public model(
		id: ModelId,
		size: V3,
		at: V3,
		turn: V3 = [0, 0, 0],
		parent = this.folder,
	): Array<BasePart> | undefined {
		const made = fromKit(id, new Vector3(...size), new CFrame(this.at(at)).mul(turned(turn)));
		if (made === undefined) return undefined;
		made.Parent = parent;
		return partsOf(made);
	}

	/** The same for something that looks one way, or else whatever `draw` puts together. */
	public finished(id: ModelId, size: V3, at: V3, facing: number, draw: () => void): void {
		// Models are made looking along +z, and a facing of 180 degrees is just that.
		if (this.model(id, size, at, [0, 180 - facing, 0]) === undefined) draw();
	}
}
