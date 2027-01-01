/** The same signs, paper and pencil as in the back room, for what is on screen while playing. Nothing here uses React, because it changes many times a second. */

import { BODY, BRICK, CREAM, GREEN, HEADING, INK, RED } from "client/ui/family/theme";

export function round(target: Instance, radius: number | UDim): void {
	const corner = target.FindFirstChildOfClass("UICorner") ?? new Instance("UICorner");
	corner.CornerRadius = typeIs(radius, "number") ? new UDim(0, radius) : radius;
	corner.Parent = target;
}

export function outline(target: Instance, color = CREAM, thickness = 1): UIStroke {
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
	stroke.Color = INK;
	stroke.Thickness = 1.6 * strength;
	stroke.Transparency = 0.3;
	stroke.LineJoinMode = Enum.LineJoinMode.Round;
	stroke.Parent = label;
	return stroke;
}

/** Dark glass you can see a little of the street through. `lined` is for something asked of the Boss. */
export function panel(parent: Instance, name: string, lined = true): Frame {
	const frame = new Instance("Frame");
	frame.Name = name;
	frame.BackgroundColor3 = INK;
	frame.BackgroundTransparency = 0.2;
	frame.BorderSizePixel = 0;
	frame.Parent = parent;
	if (lined) {
		const edge = new Instance("Frame");
		edge.Name = "Mark";
		edge.Size = new UDim2(0, 4, 1, 0);
		edge.BackgroundColor3 = RED;
		edge.BorderSizePixel = 0;
		edge.Parent = frame;
	}
	return frame;
}

export function words(parent: Instance, name: string, size: number, font = BODY, color = CREAM): TextLabel {
	const label = new Instance("TextLabel");
	label.Name = name;
	label.BackgroundTransparency = 1;
	label.FontFace = font;
	label.Text = "";
	label.TextSize = size;
	label.TextColor3 = color;
	label.TextXAlignment = Enum.TextXAlignment.Left;
	label.Parent = parent;
	return label;
}

export interface Plate {
	readonly button: TextButton;
	/** Red for the thing to do now, green enamel for everything else. */
	readonly setMain: (main: boolean) => void;
}

/** A small enamel plate with a word on it. */
export function plate(parent: Instance, name: string, text: string, size: number): Plate {
	const button = new Instance("TextButton");
	button.Name = name;
	button.Text = text;
	button.FontFace = HEADING;
	button.TextSize = size;
	button.TextWrapped = true;
	button.TextColor3 = CREAM;
	button.BorderSizePixel = 0;
	button.Parent = parent;
	// Sign letters sit high in their line.
	pad(button, 4, 0).PaddingTop = new UDim(0, math.floor(size * 0.22));
	const lip = new Instance("UIShadow");
	lip.Color = BRICK;
	lip.BlurRadius = new UDim(0, 0);
	lip.Offset = UDim2.fromOffset(0, 3);
	lip.Parent = button;
	const setMain = (main: boolean) => {
		button.BackgroundColor3 = main ? RED : GREEN;
		button.BackgroundTransparency = main ? 0 : 0.18;
		lip.Enabled = main;
	};
	setMain(false);
	return { button, setMain };
}

/** A key as it looks on a keyboard, with a letter on it. */
export function keyCap(parent: Instance, letter: string, size: number): TextLabel {
	const key = words(parent, "Key", size, HEADING);
	key.Text = letter;
	key.AutomaticSize = Enum.AutomaticSize.X;
	key.Size = UDim2.fromOffset(0, math.floor(size * 1.5));
	key.TextXAlignment = Enum.TextXAlignment.Center;
	key.BackgroundColor3 = INK;
	key.BackgroundTransparency = 0.35;
	round(key, 4);
	outline(key, CREAM, 1.5);
	pad(key, math.floor(size * 0.42), 0).PaddingTop = new UDim(0, math.floor(size * 0.24));
	return key;
}
