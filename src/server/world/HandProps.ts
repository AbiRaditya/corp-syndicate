/** Small things people hold while they are at ease. Nothing here can be bumped into or picked up. */

import { Prop } from "shared/family/home/spots";
import { Style, writeStyle } from "shared/family/pool/style";
import { CUE_KIND, CueAttribute, PROP, TOUCH } from "shared/tags";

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
	brush: [new Vector3(0.12, 0.12, 1.1), new Vector3(0, -0.12, -0.7), Color3.fromRGB(150, 116, 72), Wood],
	card: [new Vector3(1.1, 1.4, 0.06), new Vector3(0, -0.9, -0.2), Color3.fromRGB(222, 214, 192), SmoothPlastic],
	domino: [new Vector3(0.56, 0.18, 1), new Vector3(0, -0.1, -0.85), Color3.fromRGB(212, 204, 184), SmoothPlastic],
	"domino left": [
		new Vector3(0.56, 0.18, 1),
		new Vector3(0, -0.1, -0.85),
		Color3.fromRGB(212, 204, 184),
		SmoothPlastic,
	],
	rag: [new Vector3(0.7, 0.12, 0.6), new Vector3(0, -0.24, -0.4), Color3.fromRGB(172, 164, 148), Fabric],
};

/** A line and a few dots on both sides of a domino. */
function pips(piece: BasePart): void {
	for (const face of [Enum.NormalId.Top, Enum.NormalId.Bottom]) {
		const gui = new Instance("SurfaceGui");
		gui.Face = face;
		gui.SizingMode = Enum.SurfaceGuiSizingMode.PixelsPerStud;
		gui.PixelsPerStud = 60;
		gui.LightInfluence = 1;
		const mark = (x: number, y: number, wide: number, tall: number, soft: boolean) => {
			const frame = new Instance("Frame");
			frame.AnchorPoint = new Vector2(0.5, 0.5);
			frame.Position = UDim2.fromScale(x, y);
			frame.Size = UDim2.fromScale(wide, tall);
			frame.BackgroundColor3 = Color3.fromRGB(34, 30, 32);
			frame.BorderSizePixel = 0;
			const corner = new Instance("UICorner");
			corner.CornerRadius = new UDim(soft ? 0.5 : 0, 0);
			corner.Parent = frame;
			frame.Parent = gui;
		};
		mark(0.5, 0.5, 0.8, 0.03, false);
		for (const [x, y] of [
			[0.27, 0.14],
			[0.5, 0.25],
			[0.73, 0.36],
			[0.27, 0.64],
			[0.73, 0.86],
		] as const)
			mark(x, y, 0.19, 0.106, true);
		gui.Parent = piece;
	}
}

/** Written on both sides, for the whole room to see. */
function number(card: BasePart, text: string): void {
	for (const face of [Enum.NormalId.Front, Enum.NormalId.Back]) {
		const gui = new Instance("SurfaceGui");
		gui.Face = face;
		gui.SizingMode = Enum.SurfaceGuiSizingMode.PixelsPerStud;
		gui.PixelsPerStud = 50;
		gui.LightInfluence = 1;
		const label = new Instance("TextLabel");
		label.Size = UDim2.fromScale(1, 1);
		label.BackgroundTransparency = 1;
		label.Font = Enum.Font.GothamBlack;
		label.TextColor3 = Color3.fromRGB(44, 38, 36);
		label.TextScaled = true;
		// Held up by the hand, it hangs the other way round.
		label.Rotation = 180;
		label.Text = text;
		label.Parent = gui;
		gui.Parent = card;
	}
}

export function giveProp(model: Model, prop: Prop): void {
	const held = model.FindFirstChild(PROP);
	if (held?.GetAttribute("Kind") === prop) return;
	held?.Destroy();
	const hand = model.FindFirstChild(prop === "domino left" ? "LeftHand" : "RightHand") as BasePart | undefined;
	if (hand === undefined || prop === "none") return;
	const [size, offset, color, material] = PROPS[prop];
	const part = new Instance("Part");
	part.Name = PROP;
	part.SetAttribute("Kind", prop);
	part.Size = size;
	part.Color = color;
	part.Material = material;
	part.CanCollide = false;
	part.CanQuery = false;
	part.CanTouch = false;
	part.Massless = true;
	part.CFrame = hand.CFrame.mul(new CFrame(offset));
	// Every screen draws the cue itself, right through both hands.
	if (prop === CUE_KIND) part.Transparency = 1;
	if (prop === "card") number(part, "7");
	if (prop === "domino" || prop === "domino left") pips(part);
	const weld = new Instance("WeldConstraint");
	weld.Part0 = hand;
	weld.Part1 = part;
	weld.Parent = part;
	part.Parent = model;
}

export interface CueShot {
	/** Where the white ball lies in the world, and which way it is going to go. */
	readonly white: Vector3;
	readonly way: Vector3;
	readonly middle: Vector3;
	readonly style: Style;
}

/** Down over the table for this shot, or upright again. */
export function aimCue(model: Model, shot: CueShot | undefined): void {
	const cue = model.FindFirstChild(PROP);
	if (cue?.GetAttribute("Kind") !== CUE_KIND) return;
	const line = shot !== undefined ? CFrame.lookAt(shot.white, shot.white.add(shot.way)) : undefined;
	cue.SetAttribute(CueAttribute.Style, shot !== undefined ? writeStyle(shot.style) : undefined);
	cue.SetAttribute(CueAttribute.Table, shot?.middle);
	cue.SetAttribute(CueAttribute.Shot, line);
}

/** Their free hand on a ball, or off it again. */
export function touchBall(model: Model, ball: Model | undefined): void {
	const cue = model.FindFirstChild(PROP);
	cue?.FindFirstChild(TOUCH)?.Destroy();
	if (ball === undefined || cue?.GetAttribute("Kind") !== CUE_KIND) return;
	const touch = new Instance("ObjectValue");
	touch.Name = TOUCH;
	touch.Value = ball;
	touch.Parent = cue;
}
