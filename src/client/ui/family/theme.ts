/**
 * The one look of every screen: the back wall of the pool hall, around 1950. What is printed on a form is always the
 * same, what is typed was filled in by somebody, and whatever the Boss decides is in red pencil.
 */

import React from "@rbxts/react";

/** Warm black, and the white of old photographs and painted letters. */
export const INK = Color3.fromRGB(27, 20, 15);
export const CREAM = Color3.fromRGB(245, 235, 212);
/** Paper, and the yellow pad beside the phone. */
export const MANILA = Color3.fromRGB(235, 222, 192);
export const CANARY = Color3.fromRGB(238, 216, 146);
/** The plaster under the lamps, the boards below it, and the picture frames. */
export const PLASTER = Color3.fromRGB(112, 82, 52);
export const OAK = Color3.fromRGB(50, 30, 19);
export const FRAME = Color3.fromRGB(33, 20, 13);
/** The paint outside: bottle green, and the gold for lettering and whatever wants a look. */
export const GREEN = Color3.fromRGB(32, 49, 38);
export const BRASS = Color3.fromRGB(243, 199, 116);
/** The Boss's pencil, and the one button that decides. */
export const RED = Color3.fromRGB(180, 54, 41);
export const BRICK = Color3.fromRGB(104, 30, 23);
export const GOOD = Color3.fromRGB(188, 214, 150);
export const BAD = Color3.fromRGB(252, 172, 144);
export const FADED = Color3.fromRGB(219, 201, 166);
/** Thin lines on anything dark, and the empty part of a bar. */
export const EDGE = Color3.fromRGB(146, 114, 76);
export const TRACK = Color3.fromRGB(56, 38, 26);
export const STONE = Color3.fromRGB(96, 94, 90);

const FAMILIES = "rbxasset://fonts/families/";
/** Signs and names: the geometric letters on shop fronts of the time. */
export const HEADING = new Font(`${FAMILIES}JosefinSans.json`, Enum.FontWeight.Bold);
/** Print: a plain newspaper gothic. */
export const BODY = new Font(`${FAMILIES}SourceSansPro.json`, Enum.FontWeight.Regular);
export const STRONG = new Font(`${FAMILIES}SourceSansPro.json`, Enum.FontWeight.Bold);
/** The typewriter on the desk. */
export const TYPED = new Font(`${FAMILIES}SpecialElite.json`);
/** Somebody's own hand. */
export const HAND = new Font(`${FAMILIES}Kalam.json`, Enum.FontWeight.Regular);

/** Words change color with what they are written on. */
export interface Surface {
	readonly dark: boolean;
	readonly text: Color3;
	readonly faded: Color3;
	/** Figures, and what matters most. */
	readonly accent: Color3;
	readonly good: Color3;
	readonly bad: Color3;
	/** Typewriter ribbon and fountain pens. */
	readonly written: Color3;
	/** The Boss's pencil. */
	readonly pencil: Color3;
	readonly line: Color3;
	readonly track: Color3;
	/** Something to press that is not the decision. */
	readonly plain: Color3;
}

/** Painted on the wall. */
export const ROOM: Surface = {
	dark: true,
	text: CREAM,
	faded: FADED,
	accent: BRASS,
	good: GOOD,
	bad: BAD,
	written: CREAM,
	pencil: Color3.fromRGB(226, 92, 70),
	line: EDGE,
	track: TRACK,
	plain: Color3.fromRGB(82, 54, 36),
};
/** Written on paper. */
export const PAPER: Surface = {
	dark: false,
	text: Color3.fromRGB(39, 31, 24),
	faded: Color3.fromRGB(102, 82, 56),
	accent: Color3.fromRGB(150, 42, 31),
	good: Color3.fromRGB(34, 84, 50),
	bad: Color3.fromRGB(150, 42, 31),
	written: Color3.fromRGB(38, 48, 84),
	pencil: RED,
	line: Color3.fromRGB(190, 168, 124),
	track: Color3.fromRGB(207, 189, 150),
	plain: Color3.fromRGB(217, 200, 162),
};
export const SurfaceContext = React.createContext<Surface>(ROOM);

export type Tone = Exclude<keyof Surface, "line" | "track" | "dark" | "pencil" | "plain">;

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
	/** Typed, and small headings. */
	readonly figure: number;
	readonly gap: number;
	readonly pad: number;
	readonly tap: number;
	/** Between the page and the edge of the screen. */
	readonly margin: number;
	/** The painted band at the top with the six rooms, the title under it if there is one, and the boards at the bottom. */
	readonly band: number;
	readonly header: number;
	readonly foot: number;
	/** Where Roblox's own buttons end, from the left. */
	readonly menu: number;
}

/** Roblox's own buttons sit above this line, in the top left corner. */
export const TOPBAR = 58;
/** The gold and the red line under the band, as on the front of the building. */
export const COURSES = 7;

const PHONE = {
	compact: true,
	small: 14,
	body: 16,
	heading: 20,
	title: 27,
	page: 27,
	figure: 14,
	gap: 10,
	pad: 12,
	margin: 12,
	band: 46,
	header: 34,
	foot: 54,
};
const LARGE = {
	compact: false,
	small: 17,
	body: 19,
	heading: 25,
	title: 38,
	page: 44,
	figure: 18,
	gap: 16,
	pad: 20,
	margin: 60,
	band: 56,
	header: 66,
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

/** The painted cloth a photographer hangs behind somebody. */
const BACKDROPS: ReadonlyArray<readonly [number, number, number]> = [
	[150, 112, 72],
	[98, 112, 92],
	[134, 92, 78],
	[92, 104, 122],
	[146, 122, 84],
	[108, 98, 110],
	[120, 104, 84],
	[84, 108, 108],
];

export function backdropOf(look: number): Color3 {
	const [r, g, b] = BACKDROPS[look % BACKDROPS.size()];
	return Color3.fromRGB(r, g, b);
}
