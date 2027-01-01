/**
 * The one look of every screen: the dispatch desk of a night garage. Petrol enamel, ivory letters, brass rims, and one
 * orange button that starts the engine. What is measured sits on a dial, and the city itself is the way to a job.
 */

import React from "@rbxts/react";

/** The desk at night, the wells cut into it, and the enamel of whatever stands out from it. */
export const PETROL = Color3.fromRGB(3, 31, 37);
export const NIGHT = Color3.fromRGB(2, 20, 25);
export const ENAMEL = Color3.fromRGB(17, 70, 76);
/** Letters, instruments that are well, and the metal around everything. */
export const IVORY = Color3.fromRGB(255, 241, 201);
export const MINT = Color3.fromRGB(164, 242, 196);
export const BRASS = Color3.fromRGB(246, 191, 85);
/** The one button that decides, the plate under it, and the end of a scale nobody wants to reach. */
export const IGNITION = Color3.fromRGB(200, 68, 8);
export const EMBER = Color3.fromRGB(110, 36, 8);
export const ALERT = Color3.fromRGB(255, 146, 102);
/** Less important, thin lines, and the empty part of a scale. */
export const DIM = Color3.fromRGB(178, 196, 180);
export const RULE = Color3.fromRGB(122, 108, 66);
export const TRACK = Color3.fromRGB(14, 48, 54);
/** Somebody who is not here any more. */
export const ASH = Color3.fromRGB(84, 98, 98);

/** Rims are never thinner than this, or they are gone in the sun. */
export const RIM = 2;
/** From the outer line of a double rim to the inner one. */
export const INSET = 5;

const FAMILIES = "rbxasset://fonts/families/";
/** Station names and tabs: the geometric letters on shop fronts of the time. Always capitals. */
export const HEADING = new Font(`${FAMILIES}JosefinSans.json`, Enum.FontWeight.Bold);
/** Only in the paper: its name, and whatever happened last night. */
export const MASTHEAD = new Font(`${FAMILIES}Merriweather.json`, Enum.FontWeight.Bold);
export const HEADLINE = new Font(`${FAMILIES}Oswald.json`, Enum.FontWeight.Bold);
/** Gauges, ammunition, amounts and short commands. */
export const GAUGE = new Font(`${FAMILIES}TitilliumWeb.json`, Enum.FontWeight.Heavy);
/** One word shouted in a fight. */
export const SHOUT = new Font(`${FAMILIES}TitilliumWeb.json`, Enum.FontWeight.Bold, Enum.FontStyle.Italic);
/** The brief, captions and everything to be read. */
export const BODY = new Font(`${FAMILIES}SourceSansPro.json`, Enum.FontWeight.SemiBold);
export const STRONG = new Font(`${FAMILIES}SourceSansPro.json`, Enum.FontWeight.Bold);
/** In somebody's own words. */
export const SAID = new Font(`${FAMILIES}SourceSansPro.json`, Enum.FontWeight.Bold, Enum.FontStyle.Italic);

/** Sign letters are painted thicker than their font is cut: this much around them, as a share of their size. */
export const WEIGHT = 0.022;

/** Words change color with what they are written on. */
export interface Surface {
	readonly dark: boolean;
	readonly text: Color3;
	readonly faded: Color3;
	/** Figures, and what matters most. */
	readonly accent: Color3;
	readonly good: Color3;
	readonly bad: Color3;
	readonly line: Color3;
	readonly track: Color3;
}

/** On the desk, which is almost everything. */
export const PANEL: Surface = {
	dark: true,
	text: IVORY,
	faded: DIM,
	accent: BRASS,
	good: MINT,
	bad: ALERT,
	line: RULE,
	track: TRACK,
};
/** On the orange of whatever is picked. */
export const LIT: Surface = {
	dark: true,
	text: IVORY,
	faded: Color3.fromRGB(255, 226, 184),
	accent: IVORY,
	good: IVORY,
	bad: IVORY,
	line: BRASS,
	track: EMBER,
};
/** The Ironvale Ledger, and nothing else. */
export const NEWSPRINT = Color3.fromRGB(240, 230, 204);
export const PRINT: Surface = {
	dark: false,
	text: PETROL,
	faded: Color3.fromRGB(74, 84, 78),
	accent: Color3.fromRGB(140, 46, 6),
	good: Color3.fromRGB(14, 84, 62),
	bad: Color3.fromRGB(150, 42, 10),
	line: Color3.fromRGB(150, 140, 112),
	track: Color3.fromRGB(214, 202, 172),
};
export const SurfaceContext = React.createContext<Surface>(PANEL);

export type Tone = Exclude<keyof Surface, "line" | "track" | "dark">;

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
	/** Amounts and short commands. */
	readonly figure: number;
	readonly gap: number;
	readonly pad: number;
	readonly tap: number;
	/** Between the page and the edge of the screen. */
	readonly margin: number;
	/** The header with the six stations, the title under it if there is one, and the dispatch bar at the bottom. */
	readonly band: number;
	readonly header: number;
	readonly foot: number;
	/** Where Roblox's own buttons end, from the left. */
	readonly menu: number;
}

/** Roblox's own buttons sit above this line, in the top left corner. */
export const TOPBAR = 58;

const PHONE = {
	compact: true,
	small: 15,
	body: 18,
	heading: 19,
	title: 24,
	page: 21,
	figure: 20,
	gap: 8,
	pad: 12,
	margin: 8,
	band: 50,
	header: 30,
	foot: 60,
};
const LARGE = {
	compact: false,
	small: 18,
	body: 22,
	heading: 25,
	title: 34,
	page: 32,
	figure: 26,
	gap: 14,
	pad: 20,
	margin: 14,
	band: 70,
	header: 46,
	foot: 84,
};
const TAP = 44;
const DESIGN = new Vector2(1180, 650);

export function isCompact(screen: Vector2): boolean {
	return math.min(screen.X, screen.Y) <= 500;
}

/** Everything is drawn for 1180 by 650 and grows with the screen. Phones are laid out in their own pixels. */
export function sizesFor(pixels: Vector2, menuEnd = 0): Sizes {
	const compact = isCompact(pixels);
	const fit = math.min(pixels.X / DESIGN.X, pixels.Y / DESIGN.Y);
	const zoom = compact ? 1 : math.clamp(fit, 0.76, 2);
	const screen = new Vector2(math.floor(pixels.X / zoom), math.floor(pixels.Y / zoom));
	const base = compact ? PHONE : LARGE;
	const margin = compact ? base.margin : math.max(base.margin, math.floor((screen.X - 1360) / 2));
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

/** The light in somebody's window, so nobody is mistaken for anybody else. */
const WINDOWS: ReadonlyArray<readonly [number, number, number]> = [
	[38, 104, 108],
	[62, 122, 104],
	[120, 92, 50],
	[46, 92, 124],
	[92, 118, 78],
	[86, 92, 116],
	[126, 104, 66],
	[40, 116, 124],
];

export function backdropOf(look: number): Color3 {
	const [r, g, b] = WINDOWS[look % WINDOWS.size()];
	return Color3.fromRGB(r, g, b);
}
