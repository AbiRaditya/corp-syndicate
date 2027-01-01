/** Turns the plain data of a place into the place itself. Finished models lie over the solid parts, where there are any. */

import { drawPieces } from "server/world/Scenery";
import { buildBlock } from "server/world/WorldBuilder";
import { Place, Slope } from "shared/places/place";
import { Piece } from "shared/world/dressingLayout";
import { Placement } from "shared/world/worldMap";

const Workspace = game.GetService("Workspace");
const SLOPE_THICK = 1;
const GLASS = Color3.fromRGB(150, 178, 184);

/** A plate that feet walk on, with its upper side through both ends. */
function buildSlope({ from, to, width }: Slope, origin: Vector3, parent: Instance): void {
	const way = to.sub(from);
	const part = new Instance("Part");
	part.Name = "Slope";
	part.Anchored = true;
	part.Transparency = 1;
	part.CastShadow = false;
	// Nobody hides behind stairs, and no shot stops at them.
	part.CanQuery = false;
	part.Size = new Vector3(width, SLOPE_THICK, way.Magnitude);
	const frame = CFrame.lookAt(origin.add(from.add(to).div(2)), origin.add(to));
	part.CFrame = frame.mul(new CFrame(0, -SLOPE_THICK / 2, 0));
	part.Parent = parent;
}

export function raise(place: Place, pieces: ReadonlyArray<Piece>, placement: Placement): Folder {
	const folder = new Instance("Folder");
	folder.Name = place.name;
	const origin = new Vector3(placement.originX, 0, placement.originZ);
	for (const solid of place.solids) {
		const part = buildBlock(solid, placement, folder);
		if (solid.step === true) part.CanCollide = false;
		if (solid.clear === true) {
			part.CanQuery = false;
			part.CastShadow = false;
			part.Transparency = solid.y1 - solid.y0 > 5 ? 0.75 : 0;
			if (solid.y1 - solid.y0 > 5) part.Color = GLASS;
		}
		if (solid.unseen === true) {
			part.Transparency = 1;
			part.CastShadow = false;
		}
	}
	for (const slope of place.slopes) buildSlope(slope, origin, folder);
	for (const part of drawPieces(pieces, new CFrame(origin))) part.Parent = folder;
	folder.Parent = Workspace;
	return folder;
}
