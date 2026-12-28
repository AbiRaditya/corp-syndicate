/** What every version of A Familiar Voice shares: the cab depot, and Mrs. Vega in it. */

import { buildPlace } from "server/jobs/bell/build";
import { StoryJob } from "server/jobs/bell/story";
import { Actor, Look } from "server/jobs/tuesday/actor";
import { drawCar } from "server/world/Dressing";
import { box, group } from "server/world/JobProps";
import { toColor } from "server/world/StripDisplay";
import { PRIMER, worn } from "shared/family/style";
import {
	CAB_X,
	CAB_Z,
	DEPOT_BLOCKS,
	DEPOT_FACING,
	DEPOT_GIVE_UP,
	DEPOT_PAINTS,
	DEPOT_START,
	DEPOT_TRIM,
	DEPOT_UNSEEN,
	OWN_CAR,
} from "shared/jobs/depotLayout";
import { Spot } from "shared/world/districtLayout";

export const VEGA = "Mrs. Vega";
const VEGA_LOOK: Look = {
	name: VEGA,
	jacket: Color3.fromRGB(226, 168, 36),
	hat: Color3.fromRGB(58, 52, 60),
	pockets: false,
};
const CAB_YELLOW = Color3.fromRGB(226, 168, 36);

export abstract class DepotJob extends StoryJob {
	public readonly start: Spot = DEPOT_START;
	public readonly facing: Spot = DEPOT_FACING;
	public readonly peaceful = true;
	protected vega!: Actor;

	/** Where Mrs. Vega stands, and which way she looks. */
	protected abstract readonly vegaAt: Spot;
	protected abstract readonly vegaFaces: Spot;
	protected abstract furnish(level: Instance): void;

	public build(): Instance {
		const { scene } = this;
		this.level = buildPlace(
			{ name: "Depot", blocks: DEPOT_BLOCKS, trim: DEPOT_TRIM, paints: DEPOT_PAINTS, unseen: DEPOT_UNSEEN },
			scene.placement,
		);
		for (const x of [-CAB_X, CAB_X]) this.parkCab({ x, z: CAB_Z });
		const own = scene.place({ x: (OWN_CAR.x0 + OWN_CAR.x1) / 2, z: (OWN_CAR.z0 + OWN_CAR.z1) / 2 }, 0.08);
		const paint = toColor(worn(scene.family.state, "paint")?.color ?? PRIMER);
		drawCar(new CFrame(own), paint).Parent = this.level;
		this.vega = this.add(VEGA_LOOK, this.vegaAt, this.vegaFaces);
		this.furnish(this.level);
		return this.level;
	}

	private parkCab(at: Spot): void {
		const spot = this.scene.place(at, 0.05);
		const cab = drawCar(new CFrame(spot), CAB_YELLOW);
		cab.Parent = this.level;
		const lamp = { color: Color3.fromRGB(255, 214, 120), material: Enum.Material.Neon };
		box("CabLamp", new Vector3(3.4, 1, 1.4), spot.add(new Vector3(0, 6.3, -0.6)), lamp, this.level);
	}

	/** Until the job is done, the way out is by the car. After that it is beside the last thing that was done. */
	protected finishAt: Spot = DEPOT_GIVE_UP;

	public exit(): Spot {
		return this.finishAt;
	}
}

/** A small yellow cab for the painted town, heading towards its own -z. */
export function buildToyCab(at: Vector3, parent: Instance): Model {
	const put = (name: string, size: Vector3, y: number, z: number, color: Color3, material?: Enum.Material) =>
		box(name, size, at.add(new Vector3(0, y, z)), { color, material });
	const dark = Color3.fromRGB(34, 42, 54);
	const root = put("ToyRoot", Vector3.one, 0, 0, dark);
	root.Transparency = 1;
	const parts = [
		root,
		put("ToyBody", new Vector3(2.2, 0.9, 4.4), 0.95, 0, CAB_YELLOW),
		put("ToyRoof", new Vector3(2, 0.8, 2.2), 1.8, 0.2, CAB_YELLOW),
		put("ToyGlass", new Vector3(2.06, 0.5, 2.26), 1.75, 0.2, dark),
		put("ToyWheels", new Vector3(2.4, 0.7, 0.8), 0.4, -1.3, dark),
		put("ToyWheels", new Vector3(2.4, 0.7, 0.8), 0.4, 1.3, dark),
		put("ToyLamp", new Vector3(0.9, 0.4, 0.4), 2.4, 0.2, Color3.fromRGB(255, 214, 120), Enum.Material.Neon),
	];
	return group("ToyCab", parts, parent);
}
