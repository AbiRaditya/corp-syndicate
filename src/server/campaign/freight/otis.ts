/** Otis and his docks: numbered, lit, and watched from a train of old boxcars. */

import { Scene } from "server/jobs/scene";
import { box } from "server/world/JobProps";
import { buildSign } from "server/world/WorldBuilder";
import { DOCKS } from "shared/campaign/freightYard";

const M = Enum.Material;
export const OTIS = "Otis";
export const OTIS_JACKET = Color3.fromRGB(196, 190, 172);
export const BOXCARS_LOOK = Color3.fromRGB(112, 58, 46);
const OFF = Color3.fromRGB(84, 80, 76);
const LIT = Color3.fromRGB(255, 190, 90);

/** A number and a loading lamp over every dock. Returns the lamps, in the order of DOCKS. */
export function buildFreight(scene: Scene, parent: Instance): ReadonlyArray<Part> {
	return DOCKS.map(({ at }, index) => {
		buildSign(`${index + 1}`, scene.place({ x: at.x, z: at.z - 6.4 }, 17), new Vector3(0, 0, 1), 4, parent);
		const place = scene.place({ x: at.x, z: at.z - 6 }, 14.4);
		return box("DockLamp", new Vector3(3, 1, 1), place, { color: OFF }, parent);
	});
}

/** "empty" is the dock with nothing on it, a number one of the two real ones. Undefined turns them all off. */
export function lightDock(lamps: ReadonlyArray<Part>, which: "empty" | number | undefined): void {
	DOCKS.forEach(({ holds }, index) => {
		const lamp = lamps[index];
		if (lamp === undefined) return;
		const on = which === "empty" ? holds === undefined : which !== undefined && holds === which;
		lamp.Color = on ? LIT : OFF;
		lamp.Material = on ? M.Neon : M.SmoothPlastic;
	});
}
