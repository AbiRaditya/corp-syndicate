/** The magnet crane. It lifts a wreck from wherever that lies, and somebody has to decide where it goes. */

import { Scene } from "server/jobs/scene";
import { mover } from "server/places/movers";
import { drawCar } from "server/world/Dressing";
import { box } from "server/world/JobProps";
import { asideOf } from "shared/chase/boxes";
import { High } from "shared/places/place";
import { CRANE, CRANE_TOP } from "shared/places/towyard";
import { TOW_MOVERS } from "shared/places/towyardModels";
import { FighterAttribute } from "shared/tags";
import { Spot } from "shared/world/districtLayout";

const Workspace = game.GetService("Workspace");

const M = Enum.Material;
const IRON = Color3.fromRGB(58, 60, 66);
const HAZARD = Color3.fromRGB(224, 166, 44);
const WRECK = Color3.fromRGB(120, 76, 52);
/** How high the magnet hangs when nobody needs it, and how high it carries something. */
const RESTS = 36;
const CARRIES = 27;
const SPEED = 20;
/** On a car's roof. */
export const ROOF = 5;
/** How far the floor of a wreck is below the magnet's hook. */
const UNDER = 10;
const LETS_GO_ABOVE = 9;
/** The arm is as long as it has to be for the furthest spot in the yard. The cable runs along it. */
const ARM = 46;
/** As drawn: this long, and with its tip this much higher than its foot. */
const DRAWN = 20;
/** Half a person, and a little air. */
const SHOULDERS = 1.6;
/** From their middle to the floor. */
const STANDS = 3.2;
/** The cab stands this far up its legs. */
const CAB = CRANE_TOP - 30;

/** Where a wreck goes: onto the ground or what is `y` high there, put down gently or let go of. */
export interface Landing extends High {
	readonly softly: boolean;
}

export class Magnet {
	private readonly head: Model;
	private readonly cab: Model | undefined;
	private readonly arm: PVInstance;
	private readonly cable: Part;
	private readonly wreck: Model;
	private reached: Vector3 | undefined;
	private busy = false;
	public lifted = false;

	constructor(
		private readonly scene: Scene,
		level: Instance,
		/** Where the wreck lies, and the way it points. */
		private readonly over: High,
		way: Spot,
		arm = ARM,
	) {
		const foot = new CFrame(scene.place(CRANE));
		const iron = { color: IRON, material: M.Metal };
		this.cab = mover(TOW_MOVERS, "tow/crane", foot.mul(new CFrame(0, CAB, 0)), level);
		if (this.cab === undefined) {
			const high = CRANE_TOP - 8;
			const yellow = { color: HAZARD, material: M.Metal, solid: true };
			box("CraneTower", new Vector3(3, high, 3), scene.place(CRANE, 8 + high / 2), yellow, level);
		}
		const tip = foot.mul(new CFrame(0, CRANE_TOP, 0));
		this.arm =
			mover(TOW_MOVERS, "tow/boom", tip, level, new Vector3(1, 1, arm / DRAWN)) ??
			box(
				"CraneBoom",
				new Vector3(1.6, 1.6, arm),
				tip.mul(new CFrame(0, 0, -arm / 2)),
				{ color: HAZARD, material: M.Metal },
				level,
			);
		// Turned about the tower, wherever its middle is.
		if (this.arm.IsA("BasePart")) this.arm.PivotOffset = new CFrame(0, 0, arm / 2);
		this.cable = box("CraneCable", Vector3.one, scene.place(CRANE, CRANE_TOP), iron, level);
		const rest = new CFrame(scene.place({ x: CRANE.x + 17.7, z: CRANE.z + 9.4 }, RESTS));
		this.head = mover(TOW_MOVERS, "tow/magnet", rest, level) ?? this.plainHead(rest, level);
		const at = scene.place(over, over.y);
		const lies = CFrame.lookAt(at, at.add(new Vector3(way.x, 0, way.z))).mul(CFrame.Angles(0, 0.35, 0.05));
		this.wreck = mover(TOW_MOVERS, "tow/wreck", lies, level) ?? drawCar(lies, WRECK);
		this.wreck.Name = "Wreck";
		this.wreck.WorldPivot = new CFrame(at);
		this.wreck.Parent = level;
		this.reach();
	}

	private plainHead(at: CFrame, level: Instance): Model {
		const head = new Instance("Model");
		head.Name = "Magnet";
		const flat = at.mul(new CFrame(0, -3.8, 0)).mul(CFrame.Angles(0, 0, math.pi / 2));
		const disc = box("CraneMagnet", new Vector3(1.6, 6, 6), flat, { color: IRON, material: M.Metal }, head);
		disc.Shape = Enum.PartType.Cylinder;
		head.WorldPivot = at;
		head.Parent = level;
		return head;
	}

	public isBusy(): boolean {
		return this.busy;
	}

	/** Cab, arm and cable follow the magnet, wherever that is. */
	public reach(): void {
		const head = this.head.GetPivot().Position;
		if (this.reached !== undefined && head.sub(this.reached).Magnitude < 0.02) return;
		this.reached = head;
		const foot = this.scene.place(CRANE);
		const turned = CFrame.lookAt(foot, new Vector3(head.X, foot.Y, head.Z));
		this.cab?.PivotTo(turned.mul(new CFrame(0, CAB, 0)));
		this.arm.PivotTo(turned.mul(new CFrame(0, CRANE_TOP, 0)));
		const hangs = CRANE_TOP - 1;
		this.cable.Size = new Vector3(0.3, math.max(0.1, hangs - head.Y), 0.3);
		this.cable.Position = new Vector3(head.X, (hangs + head.Y) / 2, head.Z);
	}

	/** Over there, down, up again with the wreck, and off to where it goes. */
	public lift({ softly, x, y = 0, z }: Landing, grabbed: () => void, landed: () => void): void {
		if (this.busy || this.lifted) return;
		this.busy = true;
		const { scene, over, head, wreck } = this;
		const { originX, originZ } = scene.placement;
		const here = head.GetPivot().Position.sub(new Vector3(originX, 0, originZ));
		const to = { x, z };
		const high = (spot: Spot) => new Vector3(spot.x, CARRIES, spot.z);
		const grips = new Vector3(over.x, (over.y ?? 0) + UNDER, over.z);
		// Let go from high up, it comes down all by itself.
		const down = softly ? y + UNDER + 0.1 : ROOF + UNDER + LETS_GO_ABOVE;
		scene.send(head, [here, high(over), grips], SPEED, {
			arrived: () => {
				this.lifted = true;
				grabbed();
				const way = [grips, high(over), high(to), new Vector3(to.x, down, to.z)];
				const below = way.map((point) => point.sub(new Vector3(0, UNDER, 0)));
				scene.send(head, way, SPEED);
				scene.send(wreck, below, SPEED, {
					arrived: () => {
						if (softly) {
							this.rest(landed);
							return;
						}
						const from = below[below.size() - 1];
						scene.send(wreck, [from, new Vector3(to.x, y, to.z)], 42, {
							arrived: () => this.rest(landed),
						});
					},
				});
			},
		});
	}

	private rest(landed: () => void): void {
		this.busy = false;
		this.makeRoom();
		for (const part of this.wreck.GetDescendants()) if (part.IsA("BasePart")) part.CanCollide = true;
		landed();
	}

	/** Whoever stands or lies where it comes down is beside it, before it is solid. */
	private makeRoom(): void {
		const { fighters } = this.scene.on;
		const [middle, size] = this.wreck.GetBoundingBox();
		const { X, Y, Z } = middle.Position;
		const [halfX, halfY, halfZ] = [size.X / 2, size.Y / 2, size.Z / 2];
		const under = { x0: X - halfX, x1: X + halfX, z0: Z - halfZ, z1: Z + halfZ };
		const params = new OverlapParams();
		params.FilterType = Enum.RaycastFilterType.Exclude;
		params.FilterDescendantsInstances = [this.wreck, ...fighters.models()];
		const isFree = ({ x, z }: Spot) =>
			Workspace.GetPartBoundsInBox(new CFrame(x, STANDS, z), new Vector3(2, 4.4, 2), params).every(
				(part) => !part.CanCollide,
			);
		for (const body of fighters.all()) {
			const at = body.root.Position;
			if (math.abs(at.X - X) > halfX + 1 || math.abs(at.Z - Z) > halfZ + 1) continue;
			// Somebody who is on top of it already may stay there.
			if (
				math.abs(at.Y - Y) > halfY + STANDS - 0.5 ||
				body.record.GetAttribute(FighterAttribute.Carried) === true
			)
				continue;
			const beside = asideOf(under, fighters.pointOf(body), SHOULDERS).find(isFree);
			// With no room anywhere they end up on its roof, and not in its seats.
			if (beside !== undefined) fighters.place(body.setup.id, beside);
			else fighters.place(body.setup.id, fighters.pointOf(body), Y + halfY);
		}
	}
}
