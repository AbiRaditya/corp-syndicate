/**
 * The instruments of the night garage for whatever is on screen while playing: capsules with a double rim, fins, round
 * windows and keys. Nothing here uses React, because it changes many times a second. The menus draw the same in kit.tsx.
 */

import {
	BODY,
	BRASS,
	EMBER,
	GAUGE,
	HEADING,
	IGNITION,
	INSET,
	IVORY,
	NIGHT,
	PETROL,
	RIM,
	WEIGHT,
} from "client/ui/family/theme";
import { LAMP } from "client/ui/likeness";
import { move, SINK } from "client/ui/motion";
import { AnyIcon, cellOf, DRAWN, IconName, ICONS, ICON_GRID, SHEETS } from "client/ui/pictures";

/** As round as it can be. */
export const CAPSULE = new UDim(0.5, 0);

export function round(target: Instance, radius: number | UDim): void {
	const corner = target.FindFirstChildOfClass("UICorner") ?? new Instance("UICorner");
	corner.CornerRadius = typeIs(radius, "number") ? new UDim(0, radius) : radius;
	corner.Parent = target;
}

export function outline(target: Instance, color = BRASS, thickness = 1): UIStroke {
	const stroke = new Instance("UIStroke");
	stroke.Color = color;
	stroke.Thickness = thickness;
	stroke.ApplyStrokeMode = Enum.ApplyStrokeMode.Border;
	stroke.Parent = target;
	return stroke;
}

export function pad(target: Instance, x: number, y: number): UIPadding {
	const padding = target.FindFirstChildOfClass("UIPadding") ?? new Instance("UIPadding");
	padding.PaddingLeft = new UDim(0, x);
	padding.PaddingRight = new UDim(0, x);
	padding.PaddingTop = new UDim(0, y);
	padding.PaddingBottom = new UDim(0, y);
	padding.Parent = target;
	return padding;
}

/** A dark edge around letters, so they can be read over any street without a box behind them. */
export function edged(label: TextLabel | TextButton, strength = 1): UIStroke {
	const stroke = new Instance("UIStroke");
	stroke.Name = "Edge";
	stroke.Color = NIGHT;
	stroke.Thickness = 1.8 * strength;
	stroke.Transparency = 0.1;
	stroke.LineJoinMode = Enum.LineJoinMode.Round;
	stroke.Parent = label;
	return stroke;
}

/** How much room its words take, in the units of its stage, when they may be this wide. */
export function measured(label: TextLabel | TextButton, most: number, zoom = 1): Vector2 {
	if (label.Text === "") return Vector2.zero;
	label.Size = UDim2.fromOffset(most, 400);
	const { X, Y } = label.TextBounds;
	return new Vector2(math.ceil(X / zoom) + 2, math.ceil(Y / zoom));
}

/** A double line in brass all around: a strong one, and a thin one inside it where there is room. */
export function rim(target: GuiObject, radius: number | UDim, inner = true, color = BRASS): UIStroke {
	round(target, radius);
	const outer = outline(target, color, RIM);
	outer.Name = "Rim";
	if (!inner) return outer;
	const line = new Instance("Frame");
	line.Name = "Inner";
	line.BackgroundTransparency = 1;
	line.Position = UDim2.fromOffset(INSET, INSET);
	line.Size = new UDim2(1, -INSET * 2, 1, -INSET * 2);
	round(line, typeIs(radius, "number") ? math.max(2, radius - INSET) : radius);
	outline(line, IVORY, 1).Transparency = 0.45;
	line.Parent = target;
	return outer;
}

/** Three short lines beside an instrument, longest at the top. What gives this family's signs away. */
export function fins(parent: GuiObject, side: "left" | "right", long = 44): Frame {
	const holder = new Instance("Frame");
	holder.Name = side === "left" ? "FinsLeft" : "FinsRight";
	holder.BackgroundTransparency = 1;
	holder.AnchorPoint = new Vector2(side === "left" ? 1 : 0, 0.5);
	holder.Position = new UDim2(side === "left" ? 0 : 1, side === "left" ? -4 : 4, 0.5, 0);
	holder.Size = UDim2.fromOffset(long, 18);
	[1, 0.76, 0.5].forEach((share, index) => {
		const fin = new Instance("Frame");
		fin.Name = `Fin${index + 1}`;
		fin.BackgroundColor3 = BRASS;
		fin.BorderSizePixel = 0;
		fin.AnchorPoint = new Vector2(side === "left" ? 1 : 0, 0);
		fin.Position = new UDim2(side === "left" ? 1 : 0, 0, 0, index * 7);
		fin.Size = new UDim2(share, 0, 0, 3);
		outline(fin, NIGHT, 1).Transparency = 0.5;
		fin.Parent = holder;
	});
	holder.Parent = parent;
	return holder;
}

/** A long petrol capsule. Solid, so it can be read over any street. */
export function capsule(parent: Instance, name: string, inner = false, radius: number | UDim = CAPSULE): Frame {
	const frame = new Instance("Frame");
	frame.Name = name;
	frame.BackgroundColor3 = PETROL;
	frame.BackgroundTransparency = 0.06;
	frame.BorderSizePixel = 0;
	rim(frame, radius, inner);
	frame.Parent = parent;
	return frame;
}

export function words(parent: Instance, name: string, size: number, font = BODY, color = IVORY): TextLabel {
	const label = new Instance("TextLabel");
	label.Name = name;
	label.BackgroundTransparency = 1;
	label.FontFace = font;
	label.Text = "";
	label.TextSize = size;
	label.TextColor3 = color;
	label.TextXAlignment = Enum.TextXAlignment.Left;
	if (font === HEADING) {
		const weight = new Instance("UIStroke");
		weight.Color = color;
		weight.Thickness = size * WEIGHT;
		weight.LineJoinMode = Enum.LineJoinMode.Miter;
		weight.Parent = label;
	}
	label.Parent = parent;
	return label;
}

/** A flat sign: painted once there is a sheet, and drawn from a few shapes until then. */
export function icon(parent: Instance, name: AnyIcon, size: number, color = IVORY, behind = PETROL): Frame {
	const holder = new Instance("Frame");
	holder.Name = "Icon";
	holder.BackgroundTransparency = 1;
	holder.Size = UDim2.fromOffset(size, size);
	holder.Parent = parent;
	showIcon(holder, name, color, behind);
	return holder;
}

/** Another sign in the same place. */
export function showIcon(holder: Frame, name: AnyIcon, color = IVORY, behind = PETROL): void {
	if (holder.GetAttribute("Sign") === name) return;
	holder.SetAttribute("Sign", name);
	holder.ClearAllChildren();
	const index = ICONS.indexOf(name as IconName);
	// The painted crate has too many boards for the size it has in the field.
	if (SHEETS.icons !== "" && index >= 0 && name !== "crate") {
		const { offset, size } = cellOf(index, ICON_GRID);
		const painted = new Instance("ImageLabel");
		painted.BackgroundTransparency = 1;
		painted.Size = UDim2.fromScale(1, 1);
		painted.Image = SHEETS.icons;
		painted.ImageRectOffset = offset;
		painted.ImageRectSize = size;
		painted.ImageColor3 = color;
		painted.ZIndex = holder.ZIndex;
		painted.Parent = holder;
		return;
	}
	const unit = holder.Size.X.Offset / 24;
	for (const { at, round: radii, turn = 0, line, cut } of DRAWN[name]) {
		const [x, y, wide, tall] = at;
		const edge = line !== undefined ? line * unit : 0;
		const piece = new Instance("Frame");
		piece.Name = "Piece";
		piece.BorderSizePixel = 0;
		piece.BackgroundColor3 = cut === true ? behind : color;
		piece.Position = UDim2.fromOffset(x * unit + edge, y * unit + edge);
		piece.Size = UDim2.fromOffset(wide * unit - edge * 2, tall * unit - edge * 2);
		piece.Rotation = turn;
		piece.ZIndex = holder.ZIndex;
		if (radii !== undefined) {
			const corner = new Instance("UICorner");
			const [top, bottom] = radii.map((each) => new UDim(0, math.max(0, each * unit - edge)));
			corner.TopLeftRadius = top;
			corner.TopRightRadius = top;
			corner.BottomLeftRadius = bottom;
			corner.BottomRightRadius = bottom;
			corner.Parent = piece;
		}
		if (line !== undefined) {
			piece.BackgroundTransparency = 1;
			outline(piece, color, edge).LineJoinMode =
				radii !== undefined ? Enum.LineJoinMode.Round : Enum.LineJoinMode.Miter;
		}
		piece.Parent = holder;
	}
}

/** A round window with somebody in it. */
export function window(parent: Instance, name: string, size: number): { frame: ViewportFrame; edge: UIStroke } {
	const frame = new Instance("ViewportFrame");
	frame.Name = name;
	frame.Size = UDim2.fromOffset(size, size);
	frame.BackgroundColor3 = Color3.fromRGB(52, 128, 128);
	frame.BorderSizePixel = 0;
	for (const [property, value] of pairs(LAMP)) frame[property as "Ambient"] = value as Color3;
	round(frame, CAPSULE);
	const edge = outline(frame, BRASS, 3);
	frame.Parent = parent;
	return { frame, edge };
}

export interface Plate {
	readonly button: TextButton;
	/** Orange for the thing to do now, petrol for everything else. */
	readonly setMain: (main: boolean) => void;
}

/** A switch with a word on it. It gives way under a thumb. */
export function plate(parent: Instance, name: string, text: string, size: number): Plate {
	const button = new Instance("TextButton");
	button.Name = name;
	button.Text = text;
	button.FontFace = GAUGE;
	button.TextSize = size;
	button.TextWrapped = true;
	button.TextColor3 = IVORY;
	button.AutoButtonColor = false;
	button.BorderSizePixel = 0;
	button.Parent = parent;
	pad(button, 6, 0);
	rim(button, CAPSULE, false);
	const lip = new Instance("UIShadow");
	lip.Color = EMBER;
	lip.BlurRadius = new UDim(0, 0);
	lip.Offset = UDim2.fromOffset(0, SINK);
	lip.Parent = button;
	const give = new Instance("UIScale");
	give.Name = "Give";
	give.Parent = button;
	button.MouseButton1Down.Connect(() => move(give, "press", { Scale: 0.94 }));
	for (const up of [button.MouseButton1Up, button.MouseLeave]) up.Connect(() => move(give, "release", { Scale: 1 }));
	const setMain = (main: boolean) => {
		button.BackgroundColor3 = main ? IGNITION : PETROL;
		button.BackgroundTransparency = main ? 0 : 0.06;
		lip.Enabled = main;
	};
	setMain(false);
	return { button, setMain };
}

/** A key as it looks on a keyboard, with a letter on it. */
export function keyCap(parent: Instance, letter: string, size: number): TextLabel {
	const key = words(parent, "Key", size, GAUGE);
	key.Text = letter;
	key.AutomaticSize = Enum.AutomaticSize.X;
	key.Size = UDim2.fromOffset(0, math.floor(size * 1.5));
	key.TextXAlignment = Enum.TextXAlignment.Center;
	key.BackgroundColor3 = NIGHT;
	key.BackgroundTransparency = 0;
	round(key, 5);
	outline(key, IVORY, 1.5);
	pad(key, math.floor(size * 0.42), 0);
	return key;
}
