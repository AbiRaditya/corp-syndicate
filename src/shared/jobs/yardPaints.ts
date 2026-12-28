/** The part of Ironvale's palette that the freight yard and the railway are painted in. */

import { Paint, Piece } from "shared/world/dressingLayout";

export const YARD_PAINTS = [
	"brickSoot",
	"brickWine",
	"teal",
	"tealDark",
	"concrete",
	"concreteDark",
	"asphalt",
	"steel",
	"iron",
	"rust",
	"hazard",
	"black",
	"wood",
	"woodDark",
	"crate",
	"stone",
	"canvas",
	"toolRed",
	"ivory",
	"roadPaint",
	"roadYellow",
	"puddle",
	"glassDark",
	"litWarm",
	"litDim",
	"neonRed",
	"neonAmber",
	"neonTeal",
	"signBlue",
	"trim",
	"tower",
	"towerFar",
	"path",
] as const;
export type YardPaint = (typeof YARD_PAINTS)[number];

export function isYardPaint(paint: Paint): paint is YardPaint {
	return (YARD_PAINTS as ReadonlyArray<Paint>).includes(paint);
}

/** Anything without a place in the palette would come out grey, so tests look for it. */
export function unknownPaint(pieces: ReadonlyArray<Piece>): Piece | undefined {
	return pieces.find(({ paint }) => !isYardPaint(paint));
}

/** A big sign on a wall or a post. */
export interface Board {
	readonly text: string;
	readonly at: Vector3;
	readonly facing: Vector3;
	readonly width: number;
}
