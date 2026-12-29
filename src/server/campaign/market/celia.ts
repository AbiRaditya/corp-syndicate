/** Celia's side of the market, and the van she never lets through. */

import { Scene } from "server/jobs/scene";
import { box } from "server/world/JobProps";
import { convoyAt } from "shared/campaign/marketSquare";

export const CELIA = "Celia";
export const CELIA_JACKET = Color3.fromRGB(122, 44, 74);
const VAN_HEIGHT = 4;

export function buildClinicVan(scene: Scene, parent: Instance): Part {
	const van = box("ClinicVan", new Vector3(8, VAN_HEIGHT * 2, 16), scene.place({ x: 0, z: 0 }, VAN_HEIGHT), {
		color: Color3.fromRGB(228, 232, 226),
	});
	const stripe = box("ClinicVanStripe", new Vector3(8.2, 1.2, 16.2), van.Position, {
		color: Color3.fromRGB(70, 170, 160),
		material: Enum.Material.Neon,
	});
	// It never stops for anyone, so it must not be able to pin them.
	stripe.Anchored = false;
	stripe.Massless = true;
	const weld = new Instance("WeldConstraint");
	weld.Part0 = van;
	weld.Part1 = stripe;
	weld.Parent = van;
	stripe.Parent = van;
	van.Parent = parent;
	return van;
}

export function placeVan(scene: Scene, van: Part, travelled: number): void {
	const { at, ahead } = convoyAt(travelled);
	const position = scene.place(at, VAN_HEIGHT);
	van.CFrame = CFrame.lookAt(position, position.add(new Vector3(ahead.x, 0, ahead.z)));
}
