/**
 * Hands out the finished models. They come in with the place file, in a folder
 * called Kit. When one is missing, callers draw what they always drew.
 */

import { Piece } from "shared/world/dressingLayout";
import { ModelId } from "shared/world/models";

const ServerStorage = game.GetService("ServerStorage");

const kit = ServerStorage.FindFirstChild("Kit");
/** Parts with this name inside a model take the color they are given: a family's car, or an awning. */
export const PAINTED = "Paint";

function kept(id: ModelId): BasePart | Model | undefined {
	const found = kit?.FindFirstChild(id);
	return found !== undefined && (found.IsA("BasePart") || found.IsA("Model")) ? found : undefined;
}

export function hasModel(id: ModelId): boolean {
	return kept(id) !== undefined;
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
		if (color !== undefined && part.Name === PAINTED) part.Color = color;
	}
	if (made.IsA("BasePart")) {
		made.Size = size;
		made.CFrame = at;
		return made;
	}
	const [, was] = made.GetBoundingBox();
	made.ScaleTo(made.GetScale() * (size.Y / was.Y));
	made.PivotTo(at);
	return made;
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

/** Whether a finished model already shows what this shape is for. */
export function isReplaced({ unless }: Piece): boolean {
	return unless !== undefined && hasModel(unless);
}

/** The finished model for this shape, where `at` is the middle of its bounds, already turned. */
export function modelFor(piece: Piece, at: CFrame, color?: Color3): BasePart | Model | undefined {
	if (piece.model === undefined) return undefined;
	const size = new Vector3(piece.x1 - piece.x0, piece.y1 - piece.y0, piece.z1 - piece.z0);
	const made = fromKit(piece.model, size, at, color);
	if (made === undefined) return undefined;
	made.Name = piece.name;
	for (const part of partsOf(made)) part.CastShadow = piece.shadow === true;
	return made;
}

/** The place to stand a model in, before the turns that only plain cylinders and wedges need. */
export function middleOf(piece: Piece): CFrame {
	const [x, y, z] = piece.turn ?? [0, 0, 0];
	return new CFrame((piece.x0 + piece.x1) / 2, (piece.y0 + piece.y1) / 2, (piece.z0 + piece.z1) / 2).mul(
		CFrame.Angles(math.rad(x), math.rad(y), math.rad(z)),
	);
}
