/**
 * Hands out the finished models. They come in with the place file, in a folder
 * called Kit. When one is missing, callers draw what they always drew.
 */

import { Piece, Side } from "shared/world/dressingLayout";
import { ModelId } from "shared/world/models";

const ServerStorage = game.GetService("ServerStorage");

const kit = ServerStorage.FindFirstChild("Kit");
/** Parts with this name inside a model take the color they are given: a family's car, or an awning. */
export const PAINTED = "Paint";

/** A surface covers the color of the part below it, so it has to be tinted as well. */
export function paint(part: BasePart, color: Color3): void {
	part.Color = color;
	const surface = part.FindFirstChildOfClass("SurfaceAppearance");
	if (surface !== undefined) surface.Color = color;
}

function kept(id: ModelId): BasePart | Model | undefined {
	const found = kit?.FindFirstChild(id);
	return found !== undefined && (found.IsA("BasePart") || found.IsA("Model")) ? found : undefined;
}

/** Models carry their own size, because their parts may be turned or missing. */
function sizeOf(made: BasePart | Model): Vector3 {
	const known = made.GetAttribute("Size");
	if (typeIs(known, "Vector3")) return known;
	return made.IsA("BasePart") ? made.Size : made.GetBoundingBox()[1];
}

export function hasModel(id: ModelId): boolean {
	return kept(id) !== undefined;
}

/** As large as it was drawn, or undefined without one. */
export function drawnSize(id: ModelId | undefined): Vector3 | undefined {
	const known = id !== undefined ? kept(id) : undefined;
	return known !== undefined ? sizeOf(known) : undefined;
}

/** Our own painted sky, when there is one. */
export function skyFromKit(): Sky | undefined {
	return kit?.FindFirstChildOfClass("Sky")?.Clone();
}

/** Every part of something that may be one part or many. */
export function partsOf(made: BasePart | Model): Array<BasePart> {
	const parts = made.GetDescendants().filter((each): each is BasePart => each.IsA("BasePart"));
	if (made.IsA("BasePart")) parts.unshift(made);
	return parts;
}

/**
 * A copy that fills this box, standing at `at`, or undefined when there is no
 * such model. It is only there to be seen: nothing can be bumped into, hit or
 * found by a ray.
 */
export function fromKit(id: ModelId, size: Vector3, at: CFrame, color?: Color3): BasePart | Model | undefined {
	const made = kept(id)?.Clone();
	if (made === undefined) return undefined;
	for (const part of partsOf(made)) {
		part.Anchored = true;
		part.CanCollide = false;
		part.CanQuery = false;
		part.CanTouch = false;
		if (color !== undefined && part.Name === PAINTED) paint(part, color);
	}
	if (made.IsA("BasePart")) {
		made.Size = size;
		made.CFrame = at;
		return made;
	}
	// Each part sits about the middle of the whole, so all of them can be stretched the same way.
	const stretch = size.div(sizeOf(made));
	const middle = made.GetPivot();
	for (const part of partsOf(made)) {
		const offset = middle.ToObjectSpace(part.CFrame);
		part.Size = part.Size.mul(stretch);
		part.CFrame = at.mul(new CFrame(offset.Position.mul(stretch)).mul(offset.Rotation));
	}
	return made;
}

/** One that was drawn in the studs of its own place, as large as it was drawn. `mid` is its middle. */
export function asDrawn(id: ModelId, origin: CFrame, [x, y, z]: readonly [number, number, number]): Array<BasePart> {
	const known = kept(id);
	if (known === undefined) return [];
	const made = fromKit(id, sizeOf(known), origin.mul(new CFrame(x, y, z)));
	return made !== undefined ? partsOf(made) : [];
}

/** The same, fixed to a part that moves: something carried, or held in a hand. */
export function wear(
	id: ModelId,
	size: Vector3,
	holder: BasePart,
	offset = new CFrame(),
): BasePart | Model | undefined {
	const made = fromKit(id, size, holder.CFrame.mul(offset));
	if (made === undefined) return undefined;
	for (const part of partsOf(made)) {
		part.Anchored = false;
		part.Massless = true;
		const weld = new Instance("WeldConstraint");
		weld.Part0 = holder;
		weld.Part1 = part;
		weld.Parent = part;
	}
	return made;
}

/** Whether there is nothing plain to draw: a model shows it already, or only a model can. */
export function isReplaced({ unless, model, modelOnly, within }: Piece): boolean {
	if (within !== undefined && !hasModel(within)) return true;
	if (unless !== undefined && hasModel(unless)) return true;
	return modelOnly === true && (model === undefined || !hasModel(model));
}

/** Models are made looking S. */
const FACING: Record<Side, number> = { S: 0, E: 90, N: 180, W: -90 };

/** The finished model for this shape, where `at` is the middle of its bounds, already turned. */
export function modelFor(piece: Piece, at: CFrame, color?: Color3): BasePart | Model | undefined {
	const { model, face = "S", hung } = piece;
	const kind = model !== undefined ? kept(model) : undefined;
	if (model === undefined || kind === undefined) return undefined;
	const bounds = new Vector3(piece.x1 - piece.x0, piece.y1 - piece.y0, piece.z1 - piece.z0);
	const aside = face === "E" || face === "W";
	let size = aside ? new Vector3(bounds.Z, bounds.Y, bounds.X) : bounds;
	let frame = at.mul(CFrame.Angles(0, math.rad(FACING[face]), 0));
	if (hung === true) {
		const own = sizeOf(kind);
		const depth = own.Z * (size.Y / own.Y);
		frame = frame.mul(new CFrame(0, 0, (depth - size.Z) / 2));
		size = new Vector3(size.X, size.Y, depth);
	}
	const made = fromKit(model, size, frame, color);
	if (made === undefined) return undefined;
	made.Name = piece.name;
	for (const part of partsOf(made)) part.CastShadow = piece.shadow === true;
	return made;
}

/** The part of a model a lamp shines from. */
export function lampOf(made: BasePart | Model): BasePart | undefined {
	const parts = partsOf(made);
	return parts.find((part) => part.Name === "Glow") ?? parts[0];
}

/** The place to stand a model in, before the turns that only plain cylinders and wedges need. */
export function middleOf(piece: Piece): CFrame {
	const [x, y, z] = piece.turn ?? [0, 0, 0];
	return new CFrame((piece.x0 + piece.x1) / 2, (piece.y0 + piece.y1) / 2, (piece.z0 + piece.z1) / 2).mul(
		CFrame.Angles(math.rad(x), math.rad(y), math.rad(z)),
	);
}
