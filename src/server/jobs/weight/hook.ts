/** The magnet on its chain. Trolley, links, magnet and load each follow their own route, and together they move as one crane. */

import { Scene } from "server/jobs/scene";
import { box } from "server/world/JobProps";
import { FINISHES } from "server/world/Scenery";
import { swayPath } from "shared/jobs/craneRules";
import { CRANE_Z, GIRDER_Y, SWING_FAR, SWING_NEAR } from "shared/jobs/freightLayout";
import { LOAD_HEIGHT } from "shared/jobs/freightScenery";
import { clearTrack } from "shared/jobs/moving";
import { lengthOf } from "shared/jobs/track";

const TROLLEY_Y = GIRDER_Y - 1;
const LINKS = 5;
/** High enough to clear everything that stands in the yard. */
export const HIGH = 21.5;
/** From the magnet down to the middle of its load. */
const BELOW = 1 + LOAD_HEIGHT / 2;
const SWAY_SPEED = 10;
const FALL_SPEED = 34;

interface Hanging {
	readonly thing: PVInstance;
	/** 0 at the trolley, 1 at the magnet. */
	readonly share: number;
	readonly below: number;
}

export class Hook {
	private readonly chain = new Array<Hanging>();
	private readonly magnet: Part;
	private load: Hanging | undefined;

	constructor(
		private readonly scene: Scene,
		x: number,
		level: Instance,
	) {
		const iron = { color: FINISHES.iron.color, material: Enum.Material.Metal };
		const put = (name: string, size: Vector3, share: number, look = iron) => {
			const part = box(name, size, this.world(this.spot(x, HIGH, share)), look, level);
			this.chain.push({ thing: part, share, below: 0 });
			return part;
		};
		put("Trolley", new Vector3(7, 2, 7), 0, { color: FINISHES.toolRed.color, material: Enum.Material.Metal });
		for (let i = 1; i <= LINKS; i++) put("ChainLink", new Vector3(0.6, 3.6, 0.6), i / (LINKS + 1));
		this.magnet = put("Magnet", new Vector3(6, 2, 6), 1);
		const rim = { color: FINISHES.neonTeal.color, material: Enum.Material.Neon };
		// The glow says whether it is holding on.
		const glow = box("MagnetGlow", new Vector3(6.4, 0.4, 6.4), this.world(this.spot(x, HIGH - 1, 1)), rim, level);
		this.chain.push({ thing: glow, share: 1, below: 1 });
	}

	/** Where part of the chain hangs when the magnet is at this x and height. */
	private spot(x: number, y: number, share: number, below = 0): Vector3 {
		return new Vector3(x, TROLLEY_Y + (y - TROLLEY_Y) * share - below, CRANE_Z);
	}

	private world(at: Vector3): Vector3 {
		return this.scene.place({ x: at.X, z: at.Z }, at.Y);
	}

	/** Where it is this very moment, in the yard's own studs. */
	private stop({ thing }: Hanging): Vector3 {
		this.scene.halt(thing);
		const at = thing.GetPivot().Position;
		const { originX, originZ } = this.scene.placement;
		return new Vector3(at.X - originX, at.Y, at.Z - originZ);
	}

	private pieces(): ReadonlyArray<Hanging> {
		return this.load !== undefined ? [...this.chain, this.load] : this.chain;
	}

	public x(): number {
		return this.scene.whereIs(this.magnet)?.x ?? this.magnet.Position.X - this.scene.placement.originX;
	}

	/** Straight to a new place, every piece arriving together. */
	public run(x: number, y: number, speed: number, done?: () => void): void {
		const from = this.stop(this.chain.find((each) => each.thing === this.magnet)!);
		const seconds = math.max(0.1, from.sub(this.spot(x, y, 1)).Magnitude / speed);
		for (const each of this.pieces()) {
			const at = this.stop(each);
			const to = this.spot(x, y, each.share, each.below);
			const gap = to.sub(at).Magnitude;
			const arrived = each.thing === this.magnet ? done : undefined;
			// Something that stays put still has to say when the time is up.
			if (gap < 0.05 && arrived === undefined) continue;
			this.scene.send(each.thing, [at, to], math.max(gap, 0.01) / seconds, { arrived });
		}
	}

	/** Swing to and fro where it hangs, and come to rest. */
	public sway(x: number, width: number): void {
		for (const each of this.pieces()) {
			if (each.share === 0) continue;
			this.stop(each);
			const path = swayPath(this.spot(x, HIGH, each.share, each.below), width, each.share);
			this.scene.send(each.thing, path, SWAY_SPEED * each.share * math.min(1, width / 4), {
				arrived: () => this.scene.halt(each.thing),
			});
		}
	}

	/** Over the pad and back again until somebody lets go. */
	public patrol(speed: number): void {
		for (const each of this.pieces()) {
			const { Y: y } = this.stop(each);
			const [far, near] = [new Vector3(SWING_FAR, y, CRANE_Z), new Vector3(SWING_NEAR, y, CRANE_Z)];
			this.scene.send(each.thing, [far, near], speed, { shuttle: true });
		}
	}

	public hold(load: Model): void {
		this.load = { thing: load, share: 1, below: BELOW };
	}

	/** Let the load fall onto something this high. */
	public release(x: number, floor: number, landed: () => void): void {
		const { load } = this;
		if (load === undefined) return;
		this.load = undefined;
		const at = this.stop(load);
		const to = new Vector3(x, floor + LOAD_HEIGHT / 2, CRANE_Z);
		this.scene.send(load.thing, [at, to], math.max(FALL_SPEED, lengthOf([at, to]) / 0.6), {
			arrived: () => {
				clearTrack(load.thing);
				landed();
			},
		});
	}

	/** Magnet height for a load whose underside is at `floor`. */
	public static over(floor: number): number {
		return floor + LOAD_HEIGHT + 1;
	}
}
