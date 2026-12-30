/** Small things people hold while they are at ease. Nothing here can be bumped into or picked up. */

import { Prop } from "shared/family/home/spots";

const NAME = "Prop";
type Look = readonly [Vector3, Vector3, Color3, Enum.Material];
const { Metal, SmoothPlastic, Wood, Fabric } = Enum.Material;

/** [size, offset from the hand, color, material]. */
const PROPS: Record<Exclude<Prop, "none">, Look> = {
	cue: [new Vector3(0.16, 5.4, 0.16), new Vector3(0, 1.2, -0.3), Color3.fromRGB(150, 116, 72), Wood],
	paper: [new Vector3(1.5, 0.06, 1.1), new Vector3(-0.5, -0.1, -0.8), Color3.fromRGB(206, 200, 184), SmoothPlastic],
	cup: [new Vector3(0.36, 0.46, 0.36), new Vector3(0, -0.1, -0.5), Color3.fromRGB(214, 208, 194), SmoothPlastic],
	pad: [new Vector3(0.9, 0.9, 0.3), new Vector3(0, -0.2, -0.5), Color3.fromRGB(104, 36, 38), Fabric],
	dart: [new Vector3(0.1, 0.1, 0.76), new Vector3(0, -0.12, -0.6), Color3.fromRGB(150, 140, 112), Metal],
	handset: [new Vector3(0.26, 0.92, 0.3), new Vector3(0, 0.06, -0.42), Color3.fromRGB(38, 36, 38), SmoothPlastic],
	chalk: [new Vector3(0.14, 0.14, 0.44), new Vector3(0, -0.12, -0.6), Color3.fromRGB(226, 222, 212), SmoothPlastic],
	can: [new Vector3(0.5, 0.62, 0.74), new Vector3(0, -0.36, -0.5), Color3.fromRGB(74, 94, 88), Metal],
	rag: [new Vector3(0.7, 0.12, 0.6), new Vector3(0, -0.24, -0.4), Color3.fromRGB(172, 164, 148), Fabric],
};

export function giveProp(model: Model, prop: Prop): void {
	const held = model.FindFirstChild(NAME);
	if (held?.GetAttribute("Kind") === prop) return;
	held?.Destroy();
	const hand = model.FindFirstChild("RightHand") as BasePart | undefined;
	if (hand === undefined || prop === "none") return;
	const [size, offset, color, material] = PROPS[prop];
	const part = new Instance("Part");
	part.Name = NAME;
	part.SetAttribute("Kind", prop);
	part.Size = size;
	part.Color = color;
	part.Material = material;
	part.CanCollide = false;
	part.CanQuery = false;
	part.CanTouch = false;
	part.Massless = true;
	part.CFrame = hand.CFrame.mul(new CFrame(offset));
	const weld = new Instance("WeldConstraint");
	weld.Part0 = hand;
	weld.Part1 = part;
	weld.Parent = part;
	part.Parent = model;
}
