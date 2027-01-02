/**
 * Hangs finished clothes, hair and faces on a standard body. Every garment is a
 * model of loose pieces, drawn on somebody who stands upright. A piece is named
 * after the body part it hangs on and the thing that decides its color, such as
 * "LeftUpperArm.cloth". It turns with that body part and never bends, so it
 * works for walking, fighting, falling and for portraits alike.
 *
 * The models come in with the place file, in a folder called Wardrobe. Both the
 * server and the screens use them. Without it, dress.ts draws plain blocks.
 */

import { FACE_TAG } from "shared/tags";

/** What somebody can pick a color for. "fixed" pieces keep their own colors. */
export type Tint = "cloth" | "shirt" | "trousers" | "shoes" | "hat" | "band" | "neck" | "hair" | "skin" | "fixed";
/** What it is made of when nobody chose anything else. */
const MADE_OF: Record<Tint, string> = {
	cloth: "wool",
	shirt: "cotton",
	trousers: "wool",
	shoes: "leather",
	hat: "felt",
	band: "silk",
	neck: "silk",
	hair: "hair",
	skin: "skin",
	fixed: "kit",
};

/** What everything somebody wears is kept in, on their body. */
export const LAYER = "Outfit";

export interface Garment {
	/** The name of its model, such as "coat/double". */
	readonly model: string;
	/** Another material for some of its pieces: a pinstripe, or a check. */
	readonly surfaces?: Partial<Record<Tint, string>>;
	/** Only these pieces get another color than the rest of the outfit has. */
	readonly colors?: Partial<Record<Tint, Color3>>;
	/** Pieces of it that stay in the drawer. */
	readonly without?: ReadonlyArray<Tint>;
}

/** The middle of every body part of somebody standing upright, seen from the middle of the body. */
const STANDING: ReadonlyMap<string, readonly [number, number, number]> = new Map([
	["Head", [0, 1.6744, 0]],
	["UpperTorso", [0, 0.2496, 0]],
	["LowerTorso", [0, -0.7998, 0]],
	["LeftUpperArm", [-1.4721, 0.4281, 0]],
	["RightUpperArm", [1.4721, 0.4281, 0]],
	["LeftLowerArm", [-1.4721, -0.2016, 0]],
	["RightLowerArm", [1.4721, -0.2016, 0]],
	["LeftHand", [-1.4721, -0.8653, 0]],
	["RightHand", [1.4721, -0.8653, 0]],
	["LeftUpperLeg", [-0.4979, -1.4714, 0]],
	["RightUpperLeg", [0.4979, -1.4714, 0]],
	["LeftLowerLeg", [-0.4979, -2.3339, 0]],
	["RightLowerLeg", [0.4979, -2.3339, 0]],
	["LeftFoot", [-0.4979, -3.0364, 0]],
	["RightFoot", [0.4979, -3.0364, 0]],
]);
export const BODY_PARTS: ReadonlyArray<string> = [...STANDING].map(([name]) => name);

function wardrobe(): Instance | undefined {
	return game.GetService("ReplicatedStorage").FindFirstChild("Wardrobe");
}

function find(name: string): Instance | undefined {
	return wardrobe()?.FindFirstChild(name);
}

export function hasGarment(name: string): boolean {
	return find(name) !== undefined;
}

/** "Head.fixed.features" are the brows, eyes and mouth of a face. They are painted, and move. */
const FEATURES = "features";
/** Which surface a piece shows now. */
const SURFACE = "Surface";
/** Lay a surface over a piece, in place of the one it had. */
function cover(piece: BasePart, name: string): void {
	if (piece.GetAttribute(SURFACE) === name) return;
	const found = wardrobe()?.FindFirstChild("Surfaces")?.FindFirstChild(name);
	if (found === undefined || !found.IsA("SurfaceAppearance")) return;
	piece.SetAttribute(SURFACE, name);
	// Only a mesh can show one.
	if (!piece.IsA("MeshPart")) return;
	piece.FindFirstChildOfClass("SurfaceAppearance")?.Destroy();
	found.Clone().Parent = piece;
}

/** What a piece is called, taken apart: "Head.skin.face" hangs on the head, takes the skin's color and shows a face. */
export function readName(name: string): { readonly on: string; readonly tint: Tint; readonly surface?: string } {
	const [on, tint, surface] = name.split(".");
	return { on, tint: tint as Tint, surface };
}

/** What a piece is made of: always what its own name says, or else what was chosen for the garment. */
export function surfaceOf(name: string, garment: Garment, face: string | undefined): string {
	const { tint, surface } = readName(name);
	if (surface === "face") return face !== undefined ? `face-${face}` : MADE_OF.skin;
	return surface ?? garment.surfaces?.[tint] ?? MADE_OF[tint];
}

/**
 * Whether what is put on a body part is held in place by itself. Only on a figure to look at.
 * Somebody who lies still is held in place as well, but only until they get up, and nobody lets go of their clothes then.
 */
export function isHeldStill(holder: BasePart): boolean {
	return holder.Anchored && holder.Parent?.FindFirstChildOfClass("Humanoid") === undefined;
}

function hangPiece(piece: BasePart, holder: BasePart, parent: Instance): BasePart {
	const { on } = readName(piece.Name);
	const made = piece.Clone();
	made.Anchored = isHeldStill(holder);
	made.CanCollide = false;
	made.CanQuery = false;
	made.CanTouch = false;
	made.Massless = true;
	made.CFrame = holder.CFrame.mul(new CFrame(...STANDING.get(on)!).ToObjectSpace(piece.CFrame));
	const weld = new Instance("WeldConstraint");
	weld.Part0 = holder;
	weld.Part1 = made;
	weld.Parent = made;
	made.Parent = parent;
	return made;
}

export interface Wearing {
	readonly garments: ReadonlyArray<Garment>;
	readonly colors: Partial<Record<Tint, Color3>>;
	/** Which painted face, by id. */
	readonly face?: string;
}

/** Hang all of this on a body. The plain body parts underneath disappear, unless `keep` names them. */
export function hang(
	model: Instance,
	layer: Instance,
	{ garments, colors, face }: Wearing,
	keep: ReadonlyArray<string> = [],
): void {
	for (const garment of garments) {
		for (const piece of find(garment.model)?.GetChildren() ?? []) {
			if (!piece.IsA("BasePart")) continue;
			const { on, tint, surface } = readName(piece.Name);
			if (garment.without?.includes(tint) === true) continue;
			const holder = model.FindFirstChild(on);
			if (holder === undefined || !holder.IsA("BasePart")) continue;
			const made = hangPiece(piece, holder, layer);
			// Big pieces throw a shadow. Buttons would only cost a phone its time.
			const moves = surface === FEATURES;
			made.CastShadow = tint === "cloth" || tint === "trousers" || (on === "Head" && !moves);
			if (moves) {
				made.SetAttribute("Face", face);
				made.AddTag(FACE_TAG);
			}
			const color = tint === "fixed" ? undefined : (garment.colors?.[tint] ?? colors[tint]);
			if (color !== undefined) made.Color = color;
			cover(made, surfaceOf(piece.Name, garment, face));
		}
	}
	for (const name of BODY_PARTS) {
		const part = model.FindFirstChild(name);
		if (part === undefined || !part.IsA("BasePart") || keep.includes(name)) continue;
		part.Transparency = 1;
		for (const each of part.GetChildren()) if (each.IsA("Decal")) each.Transparency = 1;
	}
}
