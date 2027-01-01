/** The neon crown over the deck. When it goes out, everything it lit goes dark with it. */

import { Scene } from "server/jobs/scene";
import { mover } from "server/places/movers";
import { putLamp } from "server/places/raise";
import { CROWN_LAMPS, CROWN_MOVERS } from "shared/places/garageModels";

/** So many of the place's lamps belong to the crown. */
const ITS_LAMPS = 2;
export const OTHER_LAMPS = CROWN_LAMPS.filter((_, index) => index >= ITS_LAMPS);
const DARK = Color3.fromRGB(70, 34, 34);

export class Crown {
	private readonly tubes = new Array<{ readonly part: BasePart; readonly color: Color3 }>();
	private readonly lamps = new Array<Light>();

	constructor(scene: Scene, level: Instance) {
		const origin = scene.place({ x: 0, z: 0 });
		const neon = mover(CROWN_MOVERS, "crown/neon", new CFrame(origin), level);
		for (const part of neon?.GetDescendants() ?? [])
			if (part.IsA("BasePart")) this.tubes.push({ part, color: part.Color });
		if (neon === undefined) return;
		for (let i = 0; i < ITS_LAMPS; i++) this.lamps.push(putLamp(CROWN_LAMPS[i], origin, level));
	}

	public light(on: boolean): void {
		for (const { part, color } of this.tubes) {
			part.Material = on ? Enum.Material.Neon : Enum.Material.Glass;
			part.Color = on ? color : DARK;
		}
		for (const lamp of this.lamps) lamp.Enabled = on;
	}
}
