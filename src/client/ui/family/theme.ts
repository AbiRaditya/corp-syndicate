/** Colours and sizes shared by the management screens. They match the HUD and the raid screens. */

import React from "@rbxts/react";
import { LOOK_COLORS } from "shared/family/looks";

export const DARK = Color3.fromRGB(28, 26, 28);
export const CARD = Color3.fromRGB(52, 46, 46);
export const RAISED = Color3.fromRGB(82, 73, 71);
export const LIGHT = Color3.fromRGB(255, 240, 214);
export const FADED = Color3.fromRGB(190, 176, 158);
export const RED = Color3.fromRGB(146, 40, 48);
export const GOLD = Color3.fromRGB(236, 182, 44);
export const WARNING = Color3.fromRGB(255, 150, 120);
export const STONE = Color3.fromRGB(96, 94, 96);

/** Phones get smaller sizes, but never text under 12 or anything to tap under 40. */
export interface Sizes {
	readonly compact: boolean;
	/** The whole screen, without notches. */
	readonly screen: Vector2;
	/** Room for a tab's contents, inside the panel's margins. */
	readonly width: number;
	readonly small: number;
	readonly body: number;
	readonly title: number;
	readonly gap: number;
	readonly pad: number;
	readonly tap: number;
}

/** Roblox's own buttons sit above this line, in the top left corner. */
export const TOPBAR = 58;

const PHONE = { compact: true, small: 12, body: 13, title: 16, gap: 8, pad: 10, tap: 40 };
const LARGE = { compact: false, small: 14, body: 16, title: 20, gap: 12, pad: 16, tap: 44 };

export function sizesFor(screen: Vector2, width: number): Sizes {
	return { ...(isCompact(screen) ? PHONE : LARGE), screen, width };
}

export function isCompact(screen: Vector2): boolean {
	return math.min(screen.X, screen.Y) <= 500;
}

export const SizesContext = React.createContext<Sizes>(sizesFor(new Vector2(1280, 720), 900));

export function useSizes(): Sizes {
	return React.useContext(SizesContext);
}

export function jacketColor(look: number): Color3 {
	const [r, g, b] = LOOK_COLORS[look % LOOK_COLORS.size()];
	return Color3.fromRGB(r, g, b);
}
