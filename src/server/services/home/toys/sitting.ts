/** Puts a Boss down on something, and lets them up again the moment they want to walk. */

import { Ground } from "server/services/home/ToyBox";
import { Body } from "server/services/FighterService";
import { Point } from "shared/carry/carryRules";

const STIRS = 0.15;
/** A jump, or anything else that made them stand up by itself. */
const SETTLES = 0.5;

export class Sitting {
	/** Whether they have let go of the stick since they sat down, and when that was. */
	private readonly still = new Map<string, boolean>();
	private readonly since = new Map<string, number>();

	constructor(private readonly ground: Ground) {}

	/** `over` is how high the middle of their body is. */
	public down(by: Body, at: Point, facing: number, over: number): void {
		const { fighters, make } = this.ground;
		const { id } = by.setup;
		fighters.root(id, true);
		by.root.AssemblyLinearVelocity = Vector3.zero;
		by.root.Anchored = true;
		const middle = make.at([at.x, over, at.z]);
		by.model.PivotTo(new CFrame(middle).mul(CFrame.Angles(0, math.rad(-facing), 0)));
		by.humanoid.Sit = true;
		this.still.set(id, false);
		this.since.set(id, os.clock());
	}

	public wantsUp({ humanoid, setup }: Body): boolean {
		const { id } = setup;
		const moves = humanoid.MoveDirection.Magnitude > STIRS;
		if (!moves) this.still.set(id, true);
		if (moves && this.still.get(id) === true) return true;
		const settled = os.clock() - (this.since.get(id) ?? 0) > SETTLES;
		return settled && (humanoid.Jump || !humanoid.Sit);
	}

	public up(by: Body, to: Point, facing: number): void {
		const { fighters, make } = this.ground;
		const { id } = by.setup;
		by.humanoid.Sit = false;
		by.root.Anchored = false;
		fighters.root(id, false);
		const angle = math.rad(facing);
		const spot = make.at([to.x, 0, to.z]);
		fighters.place(id, { x: spot.X, z: spot.Z }, 0, new Vector3(math.sin(angle), 0, -math.cos(angle)));
		this.still.delete(id);
		this.since.delete(id);
	}
}
