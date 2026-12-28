/**
 * Lets a character go limp and stand up again.
 *
 * Adapted from rbxts-falldown 1.3.0 (commit 4acb0bf) by irishfix,
 * https://github.com/IrishFix/rbxts-falldown. Changed for this game: it loosens
 * the joints Roblox builds R15 characters with today, uses one shared collision
 * group, leaves the body with the server, and always stands up at once.
 *
 * MIT License
 *
 * Copyright (c) 2025 irishfix
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */

import { FALLEN_GROUP } from "server/world/CrewModels";

const Workspace = game.GetService("Workspace");
/** Long enough to come to rest. After that a body stays put until it is lifted or gets up. */
const SETTLE_SECONDS = 2;
/** Joints fight the fall for a moment, so people crumple instead of dropping like a puppet. */
const SOFTEN_SECONDS = 0.28;
const SOFTEN_STEPS = 7;
const FIRST_TORQUE = 900;
/** How much harder the part that was hit is thrown than the rest. */
const LEAD = 1.1;
const LOOK_DOWN = new Vector3(0, -50, 0);
const FLAT = new Vector3(1, 0, 1);

interface LoosePart {
	readonly part: BasePart;
	readonly collides: boolean;
	readonly group: string;
}

function partOf(character: Model, name: string): BasePart | undefined {
	const found = character.FindFirstChild(name);
	return found?.IsA("BasePart") ? found : undefined;
}

/** Every joint that has a ball socket to hold it together once it is switched off. */
function jointsOf(character: Model): Array<AnimationConstraint> {
	const joints = new Array<AnimationConstraint>();
	for (const each of character.GetDescendants()) {
		if (!each.IsA("AnimationConstraint") || !each.Enabled) continue;
		if (each.Parent?.FindFirstChildWhichIsA("BallSocketConstraint") !== undefined) joints.push(each);
	}
	return joints;
}

class ActiveRagdoll {
	private readonly parts = new Array<LoosePart>();
	private readonly settling: thread;
	private readonly softening: thread;

	constructor(
		private readonly character: Model,
		private readonly humanoid: Humanoid,
		private readonly root: BasePart,
		private readonly joints: ReadonlyArray<AnimationConstraint>,
	) {
		humanoid.PlatformStand = true;
		humanoid.ChangeState(Enum.HumanoidStateType.PlatformStanding);
		// Otherwise it keeps switching the limbs' collisions off, and legs sink into the floor.
		humanoid.EvaluateStateMachine = false;
		for (const part of character.GetChildren()) {
			if (!part.IsA("BasePart")) continue;
			this.parts.push({ part, collides: part.CanCollide, group: part.CollisionGroup });
			part.CollisionGroup = FALLEN_GROUP;
			part.CanCollide = part !== root;
		}
		for (const joint of joints) {
			joint.IsKinematic = false;
			joint.MaxForce = 0;
			joint.MaxTorque = FIRST_TORQUE;
		}
		this.softening = task.spawn(() => this.soften());
		this.settling = task.delay(SETTLE_SECONDS, () => {
			for (const { part } of this.parts) part.Anchored = true;
		});
	}

	/** Weaker and weaker, and then not at all. */
	private soften(): void {
		for (let i = 1; i <= SOFTEN_STEPS; i++) {
			task.wait(SOFTEN_SECONDS / SOFTEN_STEPS);
			for (const joint of this.joints) joint.MaxTorque = FIRST_TORQUE * (1 - i / SOFTEN_STEPS) ** 2;
		}
		for (const joint of this.joints) joint.Enabled = false;
	}

	/** The whole body moves off together, led by the part that was hit. */
	public AddVelocity(velocity: Vector3, lead?: BasePart): void {
		const total = this.root.AssemblyLinearVelocity.add(velocity);
		for (const { part } of this.parts) part.AssemblyLinearVelocity = total;
		const first = this.parts.find(({ part }) => part === lead)?.part ?? partOf(this.character, "UpperTorso");
		if (first !== undefined) first.AssemblyLinearVelocity = total.add(velocity.mul(LEAD));
	}

	/** On their feet, on the ground below where they lay. */
	public Destroy(): void {
		task.cancel(this.settling);
		task.cancel(this.softening);
		const at = this.standing();
		for (const joint of this.joints) {
			joint.IsKinematic = true;
			joint.Enabled = true;
		}
		for (const { part, collides, group } of this.parts) {
			part.Anchored = false;
			part.CanCollide = collides;
			part.CollisionGroup = group;
		}
		this.character.PivotTo(at);
		for (const { part } of this.parts) {
			part.AssemblyLinearVelocity = Vector3.zero;
			part.AssemblyAngularVelocity = Vector3.zero;
		}
		this.humanoid.PlatformStand = false;
		this.humanoid.EvaluateStateMachine = true;
		this.humanoid.ChangeState(Enum.HumanoidStateType.Running);
	}

	private standing(): CFrame {
		const { character, humanoid, root } = this;
		const torso = partOf(character, "UpperTorso") ?? root;
		const params = new RaycastParams();
		params.FilterDescendantsInstances = [character];
		params.FilterType = Enum.RaycastFilterType.Exclude;
		// What a fallen body rests on: not other people, and nothing you can walk through.
		params.CollisionGroup = FALLEN_GROUP;
		params.RespectCanCollide = true;
		const ground = Workspace.Raycast(torso.Position, LOOK_DOWN, params)?.Position ?? torso.Position;
		const center = ground.add(new Vector3(0, humanoid.HipHeight + root.Size.Y / 2, 0));
		return CFrame.lookAt(center, center.add(this.facing()));
	}

	/** Face down they rise towards their head, and on their back away from it. */
	private facing(): Vector3 {
		const { character, root } = this;
		const look = root.CFrame.LookVector;
		const [head, left, right] = ["Head", "LeftFoot", "RightFoot"].map((name) => partOf(character, name) ?? root);
		const feetToHead = head.Position.sub(left.Position.Lerp(right.Position, 0.5)).mul(FLAT);
		let facing = look.Y < 0 ? feetToHead : feetToHead.mul(-1);
		if (facing.Magnitude < 1e-3) facing = look.mul(FLAT);
		return facing.Magnitude < 1e-3 ? Vector3.zAxis : facing.Unit;
	}
}

export class Falldown {
	private static readonly active = new Map<Model, ActiveRagdoll>();

	/** False when this body has no joints that can be loosened. */
	public static RagdollCharacter(character: Model): boolean {
		if (this.active.has(character)) return true;
		const humanoid = character.FindFirstChildOfClass("Humanoid");
		const root = partOf(character, "HumanoidRootPart");
		const joints = jointsOf(character);
		if (humanoid === undefined || root === undefined || joints.size() === 0) return false;
		this.active.set(character, new ActiveRagdoll(character, humanoid, root, joints));
		character.Destroying.Once(() => this.active.delete(character));
		return true;
	}

	public static UnragdollCharacter(character: Model): void {
		const ragdoll = this.active.get(character);
		if (ragdoll === undefined) return;
		this.active.delete(character);
		ragdoll.Destroy();
	}

	public static IsCharacterRagdolled(character: Model): boolean {
		return this.active.has(character);
	}

	/** Push someone who is already limp. */
	public static AddVelocity(character: Model, velocity: Vector3, lead?: BasePart): void {
		this.active.get(character)?.AddVelocity(velocity, lead);
	}
}
