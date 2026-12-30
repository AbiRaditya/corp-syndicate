/**
 * Puts an outfit on a body, on the street, in the mirror and in portraits.
 * Hair and hats are free shapes made by Roblox, in our own colors. Clothes are
 * the body's own colors plus a few thin blocks, so they never get in the way.
 */

import { Rgb } from "shared/family/style";
import { CLOTH, COMPLEXION_COLORS, HAIR_COLORS, HairId, HatId } from "shared/family/wardrobe/items";
import { Outfit, swatch } from "shared/family/wardrobe/outfit";

const LAYER = "Outfit";
export type V3 = readonly [number, number, number];

interface Shape {
	readonly mesh: number;
	/** The size of the shape as it was made, how big it should be here, and where, seen from the middle of the head. */
	readonly made: V3;
	readonly size: V3;
	readonly at: V3;
}

const HAIR_SHAPES: Partial<Record<HairId, Shape>> = {
	fringe: { mesh: 6938183147, made: [0.523, 0.676, 0.684], size: [1.24, 1.42, 1.42], at: [0, 0.06, 0.02] },
	sleek: { mesh: 6938205353, made: [0.598, 0.741, 0.708], size: [1.34, 1.5, 1.46], at: [0, 0.04, 0.02] },
	"side part": { mesh: 6938280167, made: [0.538, 0.715, 0.665], size: [1.26, 1.5, 1.4], at: [0, 0.04, 0.03] },
	fade: { mesh: 6938246999, made: [0.537, 0.605, 0.676], size: [1.26, 1.3, 1.42], at: [0, 0.16, 0.03] },
	"short curls": { mesh: 7142599429, made: [0.498, 0.59, 0.636], size: [1.26, 1.3, 1.4], at: [0, 0.14, 0.03] },
	afro: { mesh: 6937130923, made: [0.795, 0.825, 0.796], size: [1.84, 1.76, 1.72], at: [0, 0.14, 0.06] },
	"middle part": { mesh: 6933936443, made: [0.759, 0.809, 0.755], size: [1.6, 1.62, 1.52], at: [0, 0.02, 0.05] },
	waves: { mesh: 6937034645, made: [0.797, 0.932, 0.748], size: [1.64, 1.86, 1.5], at: [0, -0.1, 0.05] },
	bangs: { mesh: 6937111331, made: [0.645, 0.981, 0.703], size: [1.42, 1.96, 1.44], at: [0, -0.16, 0.04] },
	ponytail: { mesh: 6934021070, made: [0.66, 1.29, 0.967], size: [1.4, 2.5, 1.94], at: [0, -0.42, 0.28] },
	"top knot": { mesh: 7193639623, made: [0.444, 0.372, 0.751], size: [1.3, 0.96, 1.6], at: [0, 0.5, 0.08] },
	surfer: { mesh: 6938294794, made: [0.844, 0.81, 0.696], size: [1.72, 1.64, 1.44], at: [0, 0.0, 0.04] },
	dreads: { mesh: 7214350568, made: [0.561, 0.597, 0.684], size: [1.3, 1.3, 1.44], at: [0, 0.14, 0.03] },
	braids: { mesh: 7167534509, made: [0.684, 0.907, 0.703], size: [1.46, 1.84, 1.44], at: [0, -0.1, 0.04] },
	updo: { mesh: 81642452, made: [1.576, 1.737, 1.922], size: [1.756, 2.048, 2.048], at: [0, 0.393, 0] },
};

const HAT_SHAPES: Partial<Record<HatId, Shape>> = {
	cap: { mesh: 71483350, made: [1.911, 1.03, 2.524], size: [1.4, 0.8, 1.84], at: [0, 0.56, -0.2] },
	"flat cap": { mesh: 151779305, made: [1.099, 0.786, 1.5], size: [1.4, 0.78, 1.74], at: [0, 0.54, -0.14] },
};

/** Hair that would stick out through a hat is swapped for something close to the head. */
const UNDER_HAT: Partial<Record<HairId, HairId>> = {
	afro: "fade",
	updo: "sleek",
	"top knot": "sleek",
	dreads: "fade",
	"short curls": "fade",
	surfer: "waves",
	"middle part": "waves",
};

function toColor([r, g, b]: Rgb): Color3 {
	return Color3.fromRGB(r, g, b);
}

const cloth = (id: string) => toColor(swatch(CLOTH, id).color);
const shade = (color: Color3, share: number) => color.Lerp(new Color3(0, 0, 0), share);
const METAL = Color3.fromRGB(214, 184, 108);
const DARK = Color3.fromRGB(24, 22, 26);

export class Dresser {
	private readonly layer = new Instance("Folder");

	constructor(
		private readonly model: Instance,
		name: string,
	) {
		this.layer.Name = name;
	}

	public find(name: string): BasePart | undefined {
		return this.model.FindFirstChild(name) as BasePart | undefined;
	}

	/** A thin block on a body part, at a spot seen from its middle. Turned in degrees. */
	public block(on: string, size: V3, at: V3, color: Color3, turn: V3 = [0, 0, 0], smooth = true): Part | undefined {
		const holder = this.find(on);
		if (holder === undefined) return undefined;
		const part = new Instance("Part");
		part.Size = new Vector3(...size);
		part.Color = color;
		part.Material = smooth ? Enum.Material.SmoothPlastic : Enum.Material.Fabric;
		part.CanCollide = false;
		part.CanQuery = false;
		part.CanTouch = false;
		part.Massless = true;
		part.CastShadow = false;
		const spin = CFrame.Angles(math.rad(turn[0]), math.rad(turn[1]), math.rad(turn[2]));
		part.CFrame = holder.CFrame.mul(new CFrame(...at)).mul(spin);
		part.Anchored = holder.Anchored;
		const weld = new Instance("WeldConstraint");
		weld.Part0 = holder;
		weld.Part1 = part;
		weld.Parent = part;
		part.Parent = this.layer;
		return part;
	}

	/** `squeeze` is how much of its size it keeps, to fit under a hat. */
	public shape(shape: Shape, color: Color3, squeeze = 1): void {
		const [x, y, z] = shape.at;
		const part = this.block("Head", [0.4, 0.4, 0.4], [x, y - (1 - squeeze) * 0.7, z], color);
		if (part === undefined) return;
		const mesh = new Instance("SpecialMesh");
		mesh.MeshType = Enum.MeshType.FileMesh;
		mesh.MeshId = `rbxassetid://${shape.mesh}`;
		const [made, size] = [shape.made, shape.size];
		mesh.Scale = new Vector3(size[0] / made[0], size[1] / made[1], size[2] / made[2]).mul(squeeze);
		mesh.Parent = part;
	}

	public color(names: ReadonlyArray<string>, color: Color3): void {
		for (const name of names) {
			const part = this.find(name);
			if (part !== undefined) part.Color = color;
		}
	}

	public done(): void {
		this.layer.Parent = this.model;
	}
}

const both = (part: string) => [`Left${part}`, `Right${part}`];

function dressHead(d: Dresser, outfit: Outfit): void {
	const hair = toColor(swatch(HAIR_COLORS, outfit.hairColor).color);
	const style = outfit.hat !== "none" ? (UNDER_HAT[outfit.hair] ?? outfit.hair) : outfit.hair;
	const shape = HAIR_SHAPES[style];
	if (shape !== undefined) d.shape(shape, hair, outfit.hat !== "none" ? 0.9 : 1);
	const hat = cloth(outfit.hatColor);
	const hatShape = HAT_SHAPES[outfit.hat];
	if (hatShape !== undefined) d.shape(hatShape, hat);
	else if (outfit.hat === "fedora") {
		const band = shade(hat, 0.45);
		for (const [size, y, color] of [
			[[2.02, 0.08, 2.02], 0.42, hat],
			[[1.36, 0.16, 1.36], 0.53, band],
			[[1.32, 0.5, 1.32], 0.84, hat],
		] as ReadonlyArray<readonly [V3, number, Color3]>) {
			const ring = d.block("Head", size, [0, y, -0.04], color);
			if (ring === undefined) continue;
			const round = new Instance("CylinderMesh");
			round.Parent = ring;
		}
		d.block("Head", [0.12, 0.1, 0.9], [0, 1.07, -0.04], shade(hat, 0.3));
	} else if (outfit.hat === "beanie") {
		const dome = d.block("Head", [1.44, 0.9, 1.44], [0, 0.5, 0.02], hat, [0, 0, 0], false);
		if (dome !== undefined) {
			const round = new Instance("SpecialMesh");
			round.MeshType = Enum.MeshType.Sphere;
			round.Scale = new Vector3(1, 1.25, 1);
			round.Parent = dome;
		}
		d.block("Head", [1.36, 0.24, 1.36], [0, 0.34, 0.01], shade(hat, 0.2), [0, 0, 0], false);
	}

	const front = -0.59;
	if (outfit.beard === "stubble") {
		const jaw = d.block("Head", [0.86, 0.3, 0.1], [0, -0.4, front + 0.06], hair);
		if (jaw !== undefined) jaw.Transparency = 0.72;
	}
	if (outfit.beard === "mustache" || outfit.beard === "beard") {
		d.block("Head", [0.42, 0.1, 0.08], [0, -0.13, front], hair);
	}
	if (outfit.beard === "goatee" || outfit.beard === "beard")
		d.block("Head", [0.3, 0.24, 0.1], [0, -0.45, front], hair);
	if (outfit.beard === "beard") {
		for (const side of [-1, 1]) {
			d.block("Head", [0.22, 0.42, 0.14], [side * 0.34, -0.36, front + 0.08], hair, [0, side * -24, 0]);
		}
	}

	if (outfit.glasses !== "none") {
		const frame = outfit.glasses === "round" ? METAL : DARK;
		for (const side of [-1, 1]) {
			const lens = d.block("Head", [0.34, 0.26, 0.05], [side * 0.22, 0.12, front - 0.03], frame);
			if (lens !== undefined && outfit.glasses === "round") {
				const round = new Instance("SpecialMesh");
				round.MeshType = Enum.MeshType.Sphere;
				round.Parent = lens;
			}
			if (lens !== undefined && outfit.glasses !== "shades") lens.Transparency = 0.45;
			d.block("Head", [0.04, 0.05, 0.6], [side * 0.58, 0.14, front + 0.3], frame);
		}
		d.block("Head", [0.12, 0.05, 0.05], [0, 0.15, front - 0.03], frame);
	}
}

/** A shirt showing in the neck of a jacket: narrow at the bottom, wide at the top. */
function shirtFront(d: Dresser, shirt: Color3, jacket: Color3, lapels: boolean): void {
	d.block("UpperTorso", [0.62, 0.86, 0.04], [0, 0.42, -0.505], shirt);
	for (const side of [-1, 1]) {
		d.block("UpperTorso", [0.3, 1.06, 0.05], [side * 0.3, 0.34, -0.515], shade(jacket, lapels ? 0.14 : 0), [
			0,
			0,
			side * -17,
		]);
	}
}

function dressBodyParts(d: Dresser, outfit: Outfit, skin: Color3, jacket: Color3): void {
	const shirt = cloth(outfit.shirtColor);
	const trousers = cloth(outfit.trousersColor);
	const shoes = cloth(outfit.shoesColor);
	const { jacket: kind } = outfit;

	d.color(["Head", ...both("Hand")], skin);
	d.color(["LowerTorso", ...both("UpperLeg"), ...both("LowerLeg")], trousers);
	d.color(both("Foot"), shoes);
	d.block("LowerTorso", [2.0, 0.14, 1.02], [0, 0.14, 0], shade(trousers, 0.45));
	d.block("LowerTorso", [0.24, 0.16, 0.04], [0, 0.14, -0.515], METAL);
	if (outfit.shoes === "boots") {
		for (const side of ["Left", "Right"]) d.block(`${side}LowerLeg`, [1.03, 0.62, 1.01], [0, -0.36, 0], shoes);
	}
	for (const side of ["Left", "Right"]) {
		const sole = outfit.shoes === "trainers" ? Color3.fromRGB(238, 236, 230) : shade(shoes, 0.5);
		d.block(`${side}Foot`, [1.03, 0.1, 1.14], [0, -0.11, -0.05], sole);
	}

	if (kind === "none") {
		d.color(["UpperTorso", ...both("UpperArm")], shirt);
		d.color(both("LowerArm"), skin);
		for (const side of ["Left", "Right"])
			d.block(`${side}UpperArm`, [1.04, 0.18, 1.04], [0, -0.5, 0], shade(shirt, 0.12));
		d.block("UpperTorso", [0.1, 1.5, 0.04], [0, 0, -0.505], shade(shirt, 0.1));
	} else if (kind === "bowling") {
		d.color(["UpperTorso"], jacket);
		d.color(both("UpperArm"), jacket);
		d.color(both("LowerArm"), skin);
		for (const side of [-1, 1]) d.block("UpperTorso", [0.36, 1.69, 0.04], [side * 0.62, 0, -0.505], shirt);
		for (const side of ["Left", "Right"]) d.block(`${side}UpperArm`, [1.04, 0.16, 1.04], [0, -0.48, 0], shirt);
	} else if (kind === "waistcoat") {
		d.color(["UpperTorso"], jacket);
		d.color([...both("UpperArm"), ...both("LowerArm")], shirt);
		shirtFront(d, shirt, jacket, false);
		for (let i = 0; i < 3; i++) d.block("UpperTorso", [0.08, 0.08, 0.04], [0, -0.2 - i * 0.24, -0.52], METAL);
	} else {
		d.color(["UpperTorso", ...both("UpperArm"), ...both("LowerArm")], jacket);
		if (kind === "suit") {
			shirtFront(d, shirt, jacket, true);
			d.block("UpperTorso", [0.08, 0.08, 0.04], [0.06, -0.34, -0.52], shade(jacket, 0.4));
			d.block("UpperTorso", [0.3, 0.08, 0.04], [0.58, 0.34, -0.51], shirt);
			for (const side of ["Left", "Right"]) d.block(`${side}LowerArm`, [1.02, 0.08, 1.02], [0, -0.53, 0], shirt);
		} else {
			const trim = shade(jacket, 0.26);
			d.block("UpperTorso", [0.34, 0.5, 0.04], [0, 0.6, -0.505], shirt);
			d.block("UpperTorso", [0.07, 1.3, 0.05], [0, -0.18, -0.51], kind === "denim" ? METAL : trim);
			for (const side of [-1, 1]) {
				// A collar that stands up a little, and a pocket on each side.
				d.block("UpperTorso", [0.42, 0.24, 0.1], [side * 0.32, 0.8, -0.5], trim, [18, 0, side * 24]);
				d.block(
					"UpperTorso",
					[0.46, kind === "denim" ? 0.34 : 0.1, 0.05],
					[side * 0.52, kind === "denim" ? 0.18 : -0.42, -0.51],
					trim,
				);
			}
			d.block("UpperTorso", [1.97, 0.16, 1.03], [0, -0.78, 0], trim);
		}
	}
}

function dressNeck(d: Dresser, outfit: Outfit): void {
	const color = cloth(outfit.neckColor);
	if (outfit.neck === "tie") {
		d.block("UpperTorso", [0.2, 0.16, 0.06], [0, 0.74, -0.53], shade(color, 0.12));
		d.block("UpperTorso", [0.22, 0.95, 0.05], [0, 0.2, -0.535], color);
	} else if (outfit.neck === "bow tie") {
		for (const side of [-1, 1])
			d.block("UpperTorso", [0.24, 0.2, 0.08], [side * 0.15, 0.72, -0.54], color, [0, 0, side * 12]);
		d.block("UpperTorso", [0.1, 0.12, 0.1], [0, 0.72, -0.55], shade(color, 0.2));
	} else if (outfit.neck === "scarf") {
		d.block("UpperTorso", [1.24, 0.26, 1.14], [0, 0.84, 0], color, [0, 0, 0], false);
		d.block("UpperTorso", [0.32, 0.9, 0.1], [0.28, 0.4, -0.55], shade(color, 0.1), [0, 0, 5], false);
	} else if (outfit.neck === "chain") {
		for (const side of [-1, 1])
			d.block("UpperTorso", [0.06, 0.52, 0.05], [side * 0.18, 0.64, -0.53], METAL, [0, 0, side * -34]);
		d.block("UpperTorso", [0.12, 0.14, 0.06], [0, 0.42, -0.535], METAL);
	}
	if (outfit.wrist === "watch") {
		d.block("LeftLowerArm", [1.05, 0.12, 1.05], [0, -0.44, 0], DARK);
		d.block("LeftLowerArm", [0.06, 0.26, 0.26], [-0.53, -0.44, 0], METAL);
	} else if (outfit.wrist === "bracelet") d.block("RightLowerArm", [1.05, 0.08, 1.05], [0, -0.46, 0], METAL);
}

/** Healed marks: fine, pale lines on whole skin, where a hat or a jacket never hides them. */
const SCARS: ReadonlyArray<readonly [V3, V3, V3]> = [
	[
		[0.03, 0.26, 0.02],
		[0.36, 0.2, -0.6],
		[0, 0, 18],
	],
	[
		[0.03, 0.2, 0.02],
		[-0.4, -0.12, -0.57],
		[0, 0, -52],
	],
];

function dressScars(d: Dresser, skin: Color3, marks: number): void {
	const pale = skin.Lerp(new Color3(1, 0.92, 0.88), 0.5);
	for (let i = 0; i < math.min(marks, SCARS.size()); i++) {
		const [size, at, turn] = SCARS[i];
		d.block("Head", size, at, pale, turn);
	}
}

/**
 * Take off whatever they had on and put this on. Safe to call as often as you
 * like. `marks` is how many healed scars show.
 */
export function dressBody(model: Instance, outfit: Outfit, complexion: number, jacket?: Color3, marks = 0): void {
	model.FindFirstChild(LAYER)?.Destroy();
	// Roblox would paint the whole arm one color again.
	model.FindFirstChildOfClass("BodyColors")?.Destroy();
	const d = new Dresser(model, LAYER);
	const skin = toColor(COMPLEXION_COLORS[complexion % COMPLEXION_COLORS.size()]);
	dressBodyParts(d, outfit, skin, jacket ?? cloth(outfit.jacketColor));
	dressHead(d, outfit);
	dressNeck(d, outfit);
	dressScars(d, skin, marks);
	d.done();
}

const ARMOR = "Armor";
export type ArmorLook = "padded" | "vest" | "heavy";

/** Protection goes over everything, so a rival can always see it. Nothing takes it off. */
export function showArmor(model: Instance, look: ArmorLook | undefined): void {
	model.FindFirstChild(ARMOR)?.Destroy();
	if (look === undefined) return;
	const d = new Dresser(model, ARMOR);
	const color = look === "padded" ? Color3.fromRGB(112, 96, 70) : Color3.fromRGB(52, 58, 66);
	const thick = look === "heavy" ? 0.26 : look === "vest" ? 0.17 : 0.12;
	for (const side of [-1, 1]) {
		d.block("UpperTorso", [1.62, 1.2, thick], [0, -0.12, side * (0.52 + thick / 2)], color, [0, 0, 0], false);
		d.block("UpperTorso", [0.3, 0.14, 1.12], [side * 0.6, 0.86, 0], shade(color, 0.2), [0, 0, 0], false);
		if (look === "padded") continue;
		d.block(
			"UpperTorso",
			[0.44, 0.34, 0.14],
			[side * 0.46, -0.36, -0.52 - thick - 0.05],
			shade(color, 0.25),
			[0, 0, 0],
			false,
		);
	}
	if (look === "heavy") {
		for (const side of ["Left", "Right"])
			d.block(`${side}UpperArm`, [1.12, 0.5, 1.12], [0, 0.34, 0], color, [0, 0, 0], false);
	}
	d.done();
}

/** Where each part of someone standing still is, and how big: for mirrors and portraits, which need no joints. */
const FIGURE: ReadonlyArray<readonly [string, V3, V3]> = [
	["Head", [1.16, 1.18, 1.16], [0, 4.62, 0]],
	["UpperTorso", [1.94, 1.7, 1], [0, 3.2, 0]],
	["LowerTorso", [1.99, 0.4, 1], [0, 2.16, 0]],
	["LeftUpperArm", [1, 1.24, 1], [-1.48, 3.42, 0]],
	["RightUpperArm", [1, 1.24, 1], [1.48, 3.42, 0]],
	["LeftLowerArm", [1, 1.12, 1], [-1.48, 2.66, 0]],
	["RightLowerArm", [1, 1.12, 1], [1.48, 2.66, 0]],
	["LeftHand", [0.98, 0.32, 1.03], [-1.48, 1.98, 0]],
	["RightHand", [0.98, 0.32, 1.03], [1.48, 1.98, 0]],
	["LeftUpperLeg", [0.99, 1.36, 0.97], [-0.5, 1.6, 0]],
	["RightUpperLeg", [0.99, 1.36, 0.97], [0.5, 1.6, 0]],
	["LeftLowerLeg", [0.99, 1.3, 0.97], [-0.5, 0.86, 0]],
	["RightLowerLeg", [0.99, 1.3, 0.97], [0.5, 0.86, 0]],
	["LeftFoot", [1, 0.31, 1], [-0.5, 0.16, 0]],
	["RightFoot", [1, 0.31, 1], [0.5, 0.16, 0]],
];

/** Somebody to look at, facing -Z with their feet at zero. Only head and shoulders for a portrait. */
export function buildFigure(outfit: Outfit, complexion: number, whole: boolean, marks = 0): Model {
	const model = new Instance("Model");
	for (const [name, size, at] of FIGURE) {
		if (!whole && at[1] < 3) continue;
		const part = new Instance("Part");
		part.Name = name;
		part.Size = new Vector3(...size);
		part.CFrame = new CFrame(...at);
		part.Anchored = true;
		part.Material = Enum.Material.SmoothPlastic;
		part.Parent = model;
		if (name !== "Head") continue;
		const round = new Instance("SpecialMesh");
		round.MeshType = Enum.MeshType.Head;
		round.Scale = new Vector3(1.2, 1.2, 1.2);
		round.Parent = part;
		const face = new Instance("Decal");
		face.Texture = "rbxasset://textures/face.png";
		face.Face = Enum.NormalId.Front;
		face.Parent = part;
	}
	dressBody(model, outfit, complexion, undefined, marks);
	return model;
}
