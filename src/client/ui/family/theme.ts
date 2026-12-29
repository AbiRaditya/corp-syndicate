/** The one look of every screen: a back room in Ironvale, 1998. Pine and ink for the room, cream for anything on paper, brass for the decision. */

import React from "@rbxts/react";

export const INK = Color3.fromRGB(16, 25, 25);
export const PINE = Color3.fromRGB(33, 57, 54);
/** Panels and rows, between the two. */
export const PANEL = Color3.fromRGB(24, 40, 38);
export const CREAM = Color3.fromRGB(247, 236, 211);
export const BRASS = Color3.fromRGB(255, 190, 90);
export const MINT = Color3.fromRGB(153, 228, 196);
export const CORAL = Color3.fromRGB(255, 153, 129);
export const FADED = Color3.fromRGB(184, 194, 180);
/** Thin outlines on the dark side. */
export const EDGE = Color3.fromRGB(86, 107, 99);
export const TRACK = Color3.fromRGB(58, 74, 70);
/** Behind a warning, always with words in it. */
export const RUST = Color3.fromRGB(88, 48, 40);
/** What is picked glows a little, like brass under a lamp. */
export const GLOW = Color3.fromRGB(74, 56, 34);
export const LIP = Color3.fromRGB(166, 94, 44);
export const STONE = Color3.fromRGB(96, 100, 100);

const FAMILIES = "rbxasset://fonts/families/";
/** The nearest that ship with Roblox to Barlow Condensed, Inter, DM Mono and Fraunces. */
export const HEADING = new Font(`${FAMILIES}Oswald.json`, Enum.FontWeight.Bold);
export const BODY = new Font(`${FAMILIES}BuilderSans.json`, Enum.FontWeight.Medium);
export const STRONG = new Font(`${FAMILIES}BuilderSans.json`, Enum.FontWeight.Bold);
export const FIGURES = new Font(`${FAMILIES}BuilderMono.json`, Enum.FontWeight.Regular);
export const SPOKEN = new Font(`${FAMILIES}Merriweather.json`, Enum.FontWeight.Regular, Enum.FontStyle.Italic);

/** Words change color with what they are written on. */
export interface Surface {
	readonly text: Color3;
	readonly faded: Color3;
	/** Small headings and figures. */
	readonly accent: Color3;
	readonly good: Color3;
	readonly bad: Color3;
	readonly line: Color3;
	readonly track: Color3;
}

export const ROOM: Surface = {
	text: CREAM,
	faded: FADED,
	accent: BRASS,
	good: MINT,
	bad: CORAL,
	line: EDGE,
	track: TRACK,
};
export const PAPER: Surface = {
	text: Color3.fromRGB(38, 34, 28),
	faded: Color3.fromRGB(98, 86, 68),
	accent: Color3.fromRGB(143, 47, 35),
	good: Color3.fromRGB(16, 92, 66),
	bad: Color3.fromRGB(152, 36, 30),
	line: Color3.fromRGB(196, 178, 140),
	track: Color3.fromRGB(206, 192, 160),
};
export const SurfaceContext = React.createContext<Surface>(ROOM);

export type Tone = Exclude<keyof Surface, "line" | "track">;

/** Phones get smaller sizes, but never text under 12 or anything to tap under 44. */
export interface Sizes {
	readonly compact: boolean;
	/** The smallest phones, where two of something has to do. */
	readonly narrow: boolean;
	/** The whole screen without notches, in the units everything is laid out in. */
	readonly screen: Vector2;
	/** How much larger than those units it is drawn. */
	readonly zoom: number;
	readonly small: number;
	readonly body: number;
	readonly heading: number;
	readonly title: number;
	readonly page: number;
	readonly figure: number;
	readonly gap: number;
	readonly pad: number;
	readonly tap: number;
	/** Between the page and the edge of the screen. */
	readonly margin: number;
	/** From the top of the screen to where a page's contents begin, and the same from the bottom. */
	readonly top: number;
	readonly foot: number;
	/** Where Roblox's own buttons end, from the left. */
	readonly menu: number;
}

/** Roblox's own buttons sit above this line, in the top left corner. */
export const TOPBAR = 58;
/** The bar with the six rooms, on anything larger than a phone. */
export const NAV = 62;

const PHONE = {
	compact: true,
	small: 14,
	body: 16,
	heading: 20,
	title: 28,
	page: 34,
	figure: 13,
	gap: 8,
	pad: 10,
	margin: 10,
	top: 58,
	foot: 56,
};
const LARGE = {
	compact: false,
	small: 17,
	body: 19,
	heading: 28,
	title: 40,
	page: 62,
	figure: 16,
	gap: 14,
	pad: 18,
	margin: 60,
	top: NAV + 112,
	foot: 84,
};
const TAP = 44;
const DESIGN = new Vector2(1280, 720);

export function isCompact(screen: Vector2): boolean {
	return math.min(screen.X, screen.Y) <= 500;
}

/** Everything is drawn for 1280 by 720 and grows with the screen. Phones are laid out in their own pixels. */
export function sizesFor(pixels: Vector2, menuEnd = 0): Sizes {
	const compact = isCompact(pixels);
	const fit = math.min(pixels.X / DESIGN.X, pixels.Y / DESIGN.Y);
	const zoom = compact ? 1 : math.clamp(fit, 0.76, 2);
	const screen = new Vector2(math.floor(pixels.X / zoom), math.floor(pixels.Y / zoom));
	const base = compact ? PHONE : LARGE;
	const margin = compact ? base.margin : math.max(24, math.floor((screen.X - 1160) / 2));
	return {
		...base,
		narrow: screen.X < 760,
		screen,
		zoom,
		margin,
		tap: math.ceil(TAP / math.min(zoom, 1)),
		menu: math.ceil(menuEnd / zoom),
	};
}

export const SizesContext = React.createContext<Sizes>(sizesFor(DESIGN));

export function useSizes(): Sizes {
	return React.useContext(SizesContext);
}

export function useSurface(): Surface {
	return React.useContext(SurfaceContext);
}

/** Behind a portrait, by the color somebody came in, so a face is easy to find again. */
const BACKDROPS: ReadonlyArray<readonly [number, number, number]> = [
	[166, 92, 40],
	[40, 96, 86],
	[96, 48, 88],
	[52, 70, 116],
	[142, 40, 44],
	[34, 104, 104],
	[150, 104, 40],
	[78, 84, 104],
];

export function backdropOf(look: number): Color3 {
	const [r, g, b] = BACKDROPS[look % BACKDROPS.size()];
	return Color3.fromRGB(r, g, b);
}
