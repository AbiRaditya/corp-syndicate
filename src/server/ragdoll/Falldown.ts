/**
 * Lets a character go limp and stand up again.
 *
 * Adapted from rbxts-falldown 1.3.0 (commit 4acb0bf) by irishfix,
 * https://github.com/IrishFix/rbxts-falldown. Changed for this game: it loosens
 * the joints Roblox builds R15 characters with today, uses one shared collision
 * group, leaves the body with the server, always stands up at once, and throws
 * people with spin instead of pushing them over.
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
/** Once a body has come to rest it stays put until it is lifted or gets up. */
const LEAST_SECONDS = 1.2;
const MOST_SECONDS = 6;
const AT_REST = 0.7;
const RESTS_SECONDS = 0.35;
/** Beyond this many studs from where they were hit, they are slowed down hard. */
const FAR = 16;
/** Muscles let go almost at once. */
const SOFTEN_SECONDS = 0.07;
const FIRST_TORQUE = 260;
/** Roblox's sockets are stiff enough to hold an arm up. This share of it only stops the trembling. */
const FRICTION_SHARE = 0.03;
/** How much further than usual these can bend, in degrees. */
const LOOSER: Record<string, number> = { Head: 20, UpperTorso: 18, LeftUpperLeg: 28, RightUpperLeg: 28 };
/** A little slide and a little bounce. */
const TUMBLING = new PhysicalProperties(0.7, 0.4, 0.28);
/** Part of their weight is taken off at first, so there is time to see them fly. */
const FLOATS = 0.42;
const FLOAT_SECONDS = 0.9;
/** How much harder the part that was hit is thrown than the rest. */
const LEAD = 0.9;
/** Radians a second for every stud a second, and the most there can be. */
const SPIN = 0.34;
const MOST_SPIN = 10;
/** Nobody can see these flop, and every loose piece costs the server. */
const STIFF = new Set(["LeftHand", "RightHand", "LeftFoot", "RightFoot"]);
/** While this many are already tumbling, anyone else only bends where it shows most. */
const CROWD = 10;
const CROWD_BENDS = new Set([
	"LowerTorso",
	"UpperTorso",
	"LeftUpperArm",
	"RightUpperArm",
	"LeftUpperLeg",
	"RightUpperLeg",
]);
/** Arms and legs each go their own way. */
const FLAIL = 9;
const LOOK_DOWN = new Vector3(0, -50, 0);
const FLAT = new Vector3(1, 0, 1);

interface LoosePart {
	readonly part: BasePart;
	readonly collides: boolean;
	readonly group: string;
	readonly surface: PhysicalProperties | undefined;
}

interface Socket {
	readonly socket: BallSocketConstraint;
	readonly friction: number;
	readonly bend: number;
}

function partOf(character: Model, name: string): BasePart | undefined {
	const found = character.FindFirstChild(name);
	return found?.IsA("BasePart") ? found : undefined;
}

/** Every joint that has a ball socket to hold it together once it is switched off. */
function jointsOf(character: Model, crowded: boolean): Array<AnimationConstraint> {
	const joints = new Array<AnimationConstraint>();
	for (const each of character.GetDescendants()) {
		if (!each.IsA("AnimationConstraint") || !each.Enabled) continue;
		const { Name } = each.Parent!;
		if (crowded ? !CROWD_BENDS.has(Name) : STIFF.has(Name)) continue;
		if (each.Parent?.FindFirstChildWhichIsA("BallSocketConstraint") !== undefined) joints.push(each);
	}
	return joints;
}

class ActiveRagdoll {
	/** How many are still moving. */
	public static tumbling = 0;
	private moving = true;
	private readonly parts = new Array<LoosePart>();
	private readonly sockets = new Array<Socket>();
	private readonly settling: thread;
	private readonly softening: thread;
	private readonly from: Vector3;
	private lift: VectorForce | undefined;

	constructor(
		private readonly character: Model,
		private readonly humanoid: Humanoid,
		private readonly root: BasePart,
		private readonly joints: ReadonlyArray<AnimationConstraint>,
	) {
		ActiveRagdoll.tumbling += 1;
		this.from = root.Position;
		humanoid.PlatformStand = true;
		humanoid.ChangeState(Enum.HumanoidStateType.PlatformStanding);
		// Otherwise it keeps switching the limbs' collisions off, and legs sink into the floor.
		humanoid.EvaluateStateMachine = false;
		for (const part of character.GetChildren()) {
			if (!part.IsA("BasePart")) continue;
			const surface = part.CustomPhysicalProperties;
			this.parts.push({ part, collides: part.CanCollide, group: part.CollisionGroup, surface });
			part.CollisionGroup = FALLEN_GROUP;
			part.CustomPhysicalProperties = TUMBLING;
			part.CanCollide = part !== root;
		}
		for (const joint of joints) {
			joint.IsKinematic = false;
			joint.MaxForce = 0;
			joint.MaxTorque = FIRST_TORQUE;
			const socket = joint.Parent!.FindFirstChildWhichIsA("BallSocketConstraint")!;
			this.sockets.push({ socket, friction: socket.MaxFrictionTorque, bend: socket.UpperAngle });
			socket.MaxFrictionTorque *= FRICTION_SHARE;
			socket.UpperAngle += LOOSER[joint.Parent!.Name] ?? 0;
		}
		this.softening = task.delay(SOFTEN_SECONDS, () => {
			for (const joint of this.joints) joint.Enabled = false;
		});
		this.settling = task.spawn(() => this.settle());
	}

	/** Wait until nothing moves any more, however long they tumble. */
	private settle(): void {
		const began = os.clock();
		let since = began;
		while (os.clock() - began < MOST_SECONDS) {
			task.wait(0.1);
			const now = os.clock();
			if (this.root.Position.sub(this.from).mul(FLAT).Magnitude > FAR) this.brake();
			if (this.parts.some(({ part }) => part.AssemblyLinearVelocity.Magnitude > AT_REST)) since = now;
			if (now - began > LEAST_SECONDS && now - since > RESTS_SECONDS) break;
		}
		for (const { part } of this.parts) part.Anchored = true;
		this.rest();
	}

	/** No longer one of those who move. */
	public rest(): void {
		if (!this.moving) return;
		this.moving = false;
		ActiveRagdoll.tumbling -= 1;
	}

	private brake(): void {
		for (const { part } of this.parts) {
			const { X, Y, Z } = part.AssemblyLinearVelocity;
			part.AssemblyLinearVelocity = new Vector3(X * 0.3, Y, Z * 0.3);
			part.AssemblyAngularVelocity = part.AssemblyAngularVelocity.mul(0.5);
		}
	}

	/** Thrown, spinning over the part that was hit, with arms and legs flying. */
	public AddVelocity(velocity: Vector3, lead?: BasePart): void {
		const { character, root } = this;
		const total = root.AssemblyLinearVelocity.add(velocity);
		const first = this.parts.find(({ part }) => part === lead)?.part ?? partOf(character, "UpperTorso");
		const flat = velocity.mul(FLAT);
		let spin = Vector3.zero;
		if (flat.Magnitude > 0.1) {
			// Hit high they go over backwards, and hit low their feet are swept away.
			const over = first !== undefined && first.Position.Y < root.Position.Y - 0.6 ? -1 : 1;
			const speed = math.min(MOST_SPIN, flat.Magnitude * SPIN);
			spin = Vector3.yAxis.Cross(flat.Unit).mul(speed * over);
			spin = spin.add(Vector3.yAxis.mul((math.random() - 0.5) * speed));
		}
		const wild = math.min(1, flat.Magnitude / 16) * FLAIL;
		for (const { part } of this.parts) {
			const turning = spin.Cross(part.Position.sub(root.Position));
			const limb = part.Name.find("Arm")[0] ?? part.Name.find("Leg")[0] ?? part.Name.find("Hand")[0];
			const own = limb !== undefined ? this.anyWay().mul(wild) : Vector3.zero;
			part.AssemblyLinearVelocity = total.add(turning).add(own);
			part.AssemblyAngularVelocity = limb !== undefined ? spin.add(this.anyWay().mul(wild)) : spin;
		}
		if (first !== undefined) first.AssemblyLinearVelocity = first.AssemblyLinearVelocity.add(flat.mul(LEAD));
		if (flat.Magnitude > 0.1) this.float();
	}

	private anyWay(): Vector3 {
		return new Vector3(math.random() - 0.5, math.random() - 0.5, math.random() - 0.5).mul(2);
	}

	/** Held up a little by the chest, so the rest of the body hangs and swings from it. */
	private float(): void {
		const chest = partOf(this.character, "UpperTorso");
		const at = chest?.FindFirstChild("NeckRigAttachment");
		if (chest === undefined || at === undefined || !at.IsA("Attachment") || this.lift !== undefined) return;
		let mass = 0;
		for (const { part } of this.parts) mass += part.GetMass();
		const lift = new Instance("VectorForce");
		lift.Attachment0 = at;
		lift.ApplyAtCenterOfMass = true;
		lift.RelativeTo = Enum.ActuatorRelativeTo.World;
		lift.Force = new Vector3(0, mass * Workspace.Gravity * FLOATS, 0);
		lift.Parent = chest;
		this.lift = lift;
		task.delay(FLOAT_SECONDS, () => lift.Destroy());
	}

	/** On their feet, on the ground below where they lay. */
	public Destroy(): void {
		this.rest();
		// Either may have finished by itself.
		for (const each of [this.settling, this.softening]) if (coroutine.status(each) !== "dead") task.cancel(each);
		this.lift?.Destroy();
		const at = this.standing();
		for (const joint of this.joints) {
			joint.IsKinematic = true;
			joint.Enabled = true;
		}
		for (const { socket, friction, bend } of this.sockets) {
			socket.MaxFrictionTorque = friction;
			socket.UpperAngle = bend;
		}
		for (const { part, collides, group, surface } of this.parts) {
			part.Anchored = false;
			part.CustomPhysicalProperties = surface;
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
		const joints = jointsOf(character, ActiveRagdoll.tumbling >= CROWD);
		if (humanoid === undefined || root === undefined || joints.size() === 0) return false;
		this.active.set(character, new ActiveRagdoll(character, humanoid, root, joints));
		character.Destroying.Once(() => {
			this.active.get(character)?.rest();
			this.active.delete(character);
		});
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
