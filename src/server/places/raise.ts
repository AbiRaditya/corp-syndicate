/** Turns the plain data of a place into the place itself. Finished models lie over the solid parts, where there are any. */

import { asDrawn } from "server/world/Kit";
import { drawPieces } from "server/world/Scenery";
import { buildBlock } from "server/world/WorldBuilder";
import { Finish, PlaceLamp } from "shared/places/models";
import { Place, Slope } from "shared/places/place";
import { Piece } from "shared/world/dressingLayout";
import { ModelId } from "shared/world/models";
import { DRAWN_OVER } from "shared/sim/sight";
import { Placement } from "shared/world/worldMap";

const Workspace = game.GetService("Workspace");
const SLOPE_THICK = 1;
const GLASS = Color3.fromRGB(96, 118, 130);

/**
 * A plate that feet walk on, with its upper side through both ends. The steps below it stay solid:
 * without them nobody who looks for a way finds the stairs.
 */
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

/** What lies under a finished surface, where the two do not quite meet. */
const UNDER = Color3.fromRGB(38, 35, 40);

export function putLamp(
	{ at, to, angle = 90, range, color, brightness }: PlaceLamp,
	origin: Vector3,
	parent: Instance,
): Light {
	const part = new Instance("Part");
	part.Name = "Lamp";
	part.Anchored = true;
	part.CanCollide = false;
	part.CanQuery = false;
	part.CanTouch = false;
	part.Transparency = 1;
	part.Size = Vector3.one;
	const here = origin.add(new Vector3(...at));
	part.CFrame = to !== undefined ? CFrame.lookAt(here, origin.add(new Vector3(...to))) : new CFrame(here);
	const light = to !== undefined ? new Instance("SpotLight") : new Instance("PointLight");
	if (light.IsA("SpotLight")) light.Angle = angle;
	light.Range = math.min(60, range);
	light.Brightness = brightness;
	light.Color = Color3.fromRGB(...color);
	light.Shadows = false;
	light.Parent = part;
	part.Parent = parent;
	return light;
}

/** Lays the finished models over it. Returns whether there were any. */
function finish({ models, lamps }: Finish<ModelId>, origin: Vector3, parent: Instance): boolean {
	let any = false;
	for (const { id, mid, at = [[0, 0, 0, 0] as const] } of models) {
		for (const [x, y, z, turn] of at) {
			const frame = new CFrame(origin.add(new Vector3(x, y, z))).mul(CFrame.Angles(0, math.rad(turn), 0));
			for (const part of asDrawn(id, frame, mid)) {
				part.Parent = parent;
				any = true;
			}
		}
	}
	for (const lamp of lamps) putLamp(lamp, origin, parent);
	return any;
}

export function raise(
	place: Place,
	pieces: ReadonlyArray<Piece>,
	placement: Placement,
	finished?: Finish<ModelId>,
): Folder {
	const folder = new Instance("Folder");
	folder.Name = place.name;
	const origin = new Vector3(placement.originX, 0, placement.originZ);
	const covered = finished !== undefined && finish(finished, origin, folder);
	for (const solid of place.solids) {
		const part = buildBlock(solid, placement, folder);
		if (covered) {
			part.Color = UNDER;
			part.Material = Enum.Material.SmoothPlastic;
			if (finished.seenThrough.has(solid.name)) {
				part.Transparency = 1;
				part.AddTag(DRAWN_OVER);
			}
		}
		if (solid.clear === true) {
			part.CanQuery = false;
			part.CastShadow = false;
			const railing = covered ? 1 : 0;
			part.Transparency = solid.y1 - solid.y0 > 5 ? 0.9 : railing;
			if (solid.y1 - solid.y0 > 5) part.Color = GLASS;
		}
		if (solid.unseen === true) {
			part.AddTag(DRAWN_OVER);
			part.Transparency = 1;
			part.CastShadow = false;
		}
	}
	for (const slope of place.slopes) buildSlope(slope, origin, folder);
	for (const part of drawPieces(pieces, new CFrame(origin))) part.Parent = folder;
	folder.Parent = Workspace;
	return folder;
}
