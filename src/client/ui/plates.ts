/** The same pine, cream and brass as the back room, for what is on screen while playing. Nothing here uses React, because it changes many times a second. */

import { BODY, BRASS, CREAM, EDGE, HEADING, INK, LIP } from "client/ui/family/theme";

const BRASS_SHINE = new ColorSequence(Color3.fromRGB(255, 219, 138), Color3.fromRGB(255, 174, 74));
const ON_BRASS = Color3.fromRGB(34, 26, 14);

export function round(target: Instance, radius: number | UDim): void {
	const corner = new Instance("UICorner");
	corner.CornerRadius = typeIs(radius, "number") ? new UDim(0, radius) : radius;
	corner.Parent = target;
}

export function outline(target: Instance, color = EDGE, thickness = 1): UIStroke {
	const stroke = new Instance("UIStroke");
	stroke.Color = color;
	stroke.Thickness = thickness;
	stroke.ApplyStrokeMode = Enum.ApplyStrokeMode.Border;
	stroke.Parent = target;
	return stroke;
}

export function pad(target: Instance, x: number, y: number): UIPadding {
	const padding = new Instance("UIPadding");
	padding.PaddingLeft = new UDim(0, x);
	padding.PaddingRight = new UDim(0, x);
	padding.PaddingTop = new UDim(0, y);
	padding.PaddingBottom = new UDim(0, y);
	padding.Parent = target;
	return padding;
}

/** Ink you can see a little of the street through, with brass down the left side. */
export function panel(parent: Instance, name: string, lined = true): Frame {
	const frame = new Instance("Frame");
	frame.Name = name;
	frame.BackgroundColor3 = INK;
	frame.BackgroundTransparency = 0.14;
	frame.BorderSizePixel = 0;
	frame.Parent = parent;
	if (!lined) round(frame, 4);
	else {
		const edge = new Instance("Frame");
		edge.Name = "Brass";
		edge.Size = new UDim2(0, 4, 1, 0);
		edge.BackgroundColor3 = BRASS;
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
	/** Brass for the thing to do now, ink for everything else. */
	readonly setMain: (main: boolean) => void;
}

export function plate(parent: Instance, name: string, text: string, size: number): Plate {
	const button = new Instance("TextButton");
	button.Name = name;
	button.Text = text;
	button.FontFace = HEADING;
	button.TextSize = size;
	button.TextWrapped = true;
	button.BorderSizePixel = 0;
	button.Parent = parent;
	const shine = new Instance("UIGradient");
	shine.Rotation = 90;
	shine.Color = BRASS_SHINE;
	shine.Parent = button;
	const stroke = outline(button);
	const setMain = (main: boolean) => {
		shine.Enabled = main;
		button.BackgroundColor3 = main ? new Color3(1, 1, 1) : INK;
		button.BackgroundTransparency = main ? 0 : 0.14;
		button.TextColor3 = main ? ON_BRASS : CREAM;
		stroke.Color = main ? LIP : EDGE;
		stroke.Thickness = main ? 2 : 1;
	};
	setMain(false);
	return { button, setMain };
}
