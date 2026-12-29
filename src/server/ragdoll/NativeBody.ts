/**
 * Moves a body with the joints Roblox builds R15 characters with. On their
 * feet a few of them give way for a moment. At zero they all let go, within
 * their usual limits, until the person sits up where they can be rescued.
 * Every setting is noted beforehand and put back afterwards.
 */

import { FALLEN_GROUP } from "server/world/CrewModels";
import { FightPose, Joint } from "shared/combat/poses";
import { BodyState, isTimeToSit, nextState, Reaction, SIT_UP_SECONDS } from "shared/combat/bodyRules";

const RunService = game.GetService("RunService");
const Workspace = game.GetService("Workspace");

const FLAT = new Vector3(1, 0, 1);
const AT_REST = 0.9;
/** A joint finds its pose again this quickly, before it is held to it exactly. */
const RETURN_SECONDS = 0.09;
const RETURN_TORQUE = 4000;
/** A pose is reached within this many steps, give or take this many radians. */
const MOST_POSING_STEPS = 5;
const NEAR_POSE = 0.05;
const STRONG_FORCE = 1e5;
/** Roblox's sockets are stiff enough to hold an arm up. This share of it only stops the trembling. */
const FRICTION_SHARE = 0.03;
/** Once they are down the neck is stiff again, and everything else has some weight to it. */
const GROUNDED_SHARE = 0.25;
const LANDED_SECONDS = 0.6;
/** What is left of any spinning after a second on the ground is next to nothing. */
const CALMS = 7;
const TUMBLING = new PhysicalProperties(0.7, 0.4, 0.28);
/** Part of their weight is taken off at first, so there is time to see them fly. */
const FLOATS = 0.4;
const FLOAT_SECONDS = 0.55;
/** How much harder the part that was hit is thrown than the rest. */
const LEAD = 0.8;
const SPIN = 0.46;
const MOST_SPIN = 10;
/** Arms and legs each go their own way. */
const FLAIL = 9;
/** They are left to fly this long, then nudged towards the place where they will sit. */
const FREE_SECONDS = 0.3;
const STEERS = 9;
/** Nobody can see these flop, and every loose piece costs the server. */
const STIFF = new Set(["LeftHand", "RightHand", "LeftFoot", "RightFoot"]);
/** While this many are already moving, anyone else only bends where it shows most. */
const CROWD = 10;
const CROWD_BENDS = new Set([
	"LowerTorso",
	"UpperTorso",
	"LeftUpperArm",
	"RightUpperArm",
	"LeftUpperLeg",
	"RightUpperLeg",
]);
/** More than this many at once are drawn on each screen instead. */
const MOST_REACTING = 14;

/** Each part, what it hangs from and the attachment both share. From the middle outwards. */
const LIMBS: ReadonlyArray<readonly [string, string, string]> = [
	["LowerTorso", "HumanoidRootPart", "RootRigAttachment"],
	["UpperTorso", "LowerTorso", "WaistRigAttachment"],
	["Head", "UpperTorso", "NeckRigAttachment"],
	["RightUpperArm", "UpperTorso", "RightShoulderRigAttachment"],
	["RightLowerArm", "RightUpperArm", "RightElbowRigAttachment"],
	["RightHand", "RightLowerArm", "RightWristRigAttachment"],
	["LeftUpperArm", "UpperTorso", "LeftShoulderRigAttachment"],
	["LeftLowerArm", "LeftUpperArm", "LeftElbowRigAttachment"],
	["LeftHand", "LeftLowerArm", "LeftWristRigAttachment"],
	["RightUpperLeg", "LowerTorso", "RightHipRigAttachment"],
	["RightLowerLeg", "RightUpperLeg", "RightKneeRigAttachment"],
	["RightFoot", "RightLowerLeg", "RightAnkleRigAttachment"],
	["LeftUpperLeg", "LowerTorso", "LeftHipRigAttachment"],
	["LeftLowerLeg", "LeftUpperLeg", "LeftKneeRigAttachment"],
	["LeftFoot", "LeftLowerLeg", "LeftAnkleRigAttachment"],
];
type Turn = readonly [number, number, number];
/** On the ground, legs out, bent over the place that hurts. Degrees, and a positive x swings a limb forward. */
const SITS: Partial<Record<string, Turn>> = {
	UpperTorso: [-29, 0, 6],
	Head: [-38, 0, 8],
	RightUpperArm: [38, 0, -24],
	RightLowerArm: [78, 0, -18],
	LeftUpperArm: [4, 0, -12],
	LeftLowerArm: [10, 0, 0],
	RightUpperLeg: [98, 0, 10],
	RightLowerLeg: [-34, 0, 0],
	LeftUpperLeg: [84, 0, -10],
	LeftLowerLeg: [-8, 0, 0],
};

/** What comes later than the hips when they sit up, as a share of the whole. */
const LATER: Partial<Record<string, number>> = {
	UpperTorso: 0.18,
	Head: 0.45,
	RightUpperArm: 0.3,
	RightLowerArm: 0.35,
	LeftUpperArm: 0.1,
};
const OVER_ONE_HIP = 0.3;

function ease(share: number): number {
	const t = math.clamp(share, 0, 1);
	return t * t * (3 - 2 * t);
}

interface JointWas {
	readonly joint: AnimationConstraint;
	readonly kinematic: boolean;
	readonly force: number;
	readonly torque: number;
}

interface SocketWas {
	readonly socket: BallSocketConstraint;
	readonly friction: number;
}

interface PartWas {
	readonly part: BasePart;
	readonly collides: boolean;
	readonly group: string;
	readonly surface: PhysicalProperties | undefined;
}

interface Link {
	readonly part: BasePart;
	readonly holder: BasePart;
	readonly outer: CFrame;
	readonly inner: CFrame;
	readonly wanted: CFrame;
}

function partOf(model: Model, name: string): BasePart | undefined {
	const found = model.FindFirstChild(name);
	return found?.IsA("BasePart") ? found : undefined;
}

export class NativeBody {
	private static readonly bodies = new Map<Model, NativeBody>();
	private static moving = 0;
	private static reacting = 0;
	private static readonly posing = new Set<NativeBody>();
	private static listening = false;

	private state: BodyState = "animated";
	private readonly joints = new Array<JointWas>();
	private readonly sockets = new Array<SocketWas>();
	private readonly parts = new Array<PartWas>();
	/** How the joints that give way are held in a fight. Each screen draws the same pose. */
	private readonly posed = new Map<AnimationConstraint, CFrame>();
	private lift: VectorForce | undefined;
	private work: thread | undefined;
	/** Counted among those who cost the server something now. */
	private counted: "moving" | "reacting" | undefined;
	private restAt: Vector3 | undefined;

	private constructor(
		private readonly model: Model,
		private readonly humanoid: Humanoid,
		private readonly root: BasePart,
	) {}

	// ── From outside ───────────────────────────────────────────────────────

	private static of(model: Model): NativeBody | undefined {
		const known = this.bodies.get(model);
		if (known !== undefined) return known;
		const humanoid = model.FindFirstChildOfClass("Humanoid");
		const root = partOf(model, "HumanoidRootPart");
		if (humanoid === undefined || root === undefined || !this.isNative(model)) return undefined;
		if (!this.listening) {
			this.listening = true;
			// Anywhere else, Roblox's own animation is laid over this again.
			RunService.BindToSimulation(() => {
				for (const each of this.posing) for (const [joint, turn] of each.posed) joint.Transform = turn;
			}, Enum.StepFrequency.Hz60);
		}
		const body = new NativeBody(model, humanoid, root);
		this.bodies.set(model, body);
		model.Destroying.Once(() => {
			body.stopWork();
			this.bodies.delete(model);
		});
		return body;
	}

	/** Built with joints that can let go, and sockets to hold them together when they do. */
	public static isNative(model: Model): boolean {
		const waist = partOf(model, "UpperTorso");
		const joint = waist?.FindFirstChildWhichIsA("AnimationConstraint");
		return joint !== undefined && waist?.FindFirstChildWhichIsA("BallSocketConstraint") !== undefined;
	}

	/** A few joints give way. Returns false when it has to be drawn on each screen instead. */
	public static react(model: Model, reaction: Reaction, way: Vector3, side: number, pose?: FightPose): boolean {
		const body = this.of(model);
		if (body === undefined || body.lies() || this.reacting >= MOST_REACTING) return false;
		body.giveWay(reaction, way, side, pose);
		return true;
	}

	/** Everything lets go. They end up sitting at `restAt`, on the ground. */
	public static fall(model: Model, restAt: Vector3): boolean {
		const body = this.of(model);
		if (body === undefined) return false;
		if (!body.lies()) body.letGo(restAt);
		return true;
	}

	public static throw(model: Model, velocity: Vector3, strength: number, lead?: BasePart): void {
		const body = this.bodies.get(model);
		if (body?.state === "passive") body.fling(velocity, strength, lead);
	}

	/** Sitting on the ground straight away, as when somebody puts them down. */
	public static seat(model: Model, at: Vector3): boolean {
		const body = this.of(model);
		if (body === undefined) return false;
		if (body.state !== "seated") body.seatNow(at);
		return true;
	}

	/** Every joint, part and setting as it was. Safe to call at any time, and more than once. */
	public static release(model: Model): void {
		this.bodies.get(model)?.restore();
	}

	public static isDown(model: Model): boolean {
		return this.bodies.get(model)?.lies() === true;
	}

	public static stateOf(model: Model): BodyState {
		return this.bodies.get(model)?.state ?? "animated";
	}

	private lies(): boolean {
		return this.state === "passive" || this.state === "seated";
	}

	// ── Keeping count ──────────────────────────────────────────────────────

	private count(as: "moving" | "reacting" | undefined): void {
		if (this.counted === as) return;
		if (this.counted === "moving") NativeBody.moving -= 1;
		else if (this.counted === "reacting") NativeBody.reacting -= 1;
		if (as === "moving") NativeBody.moving += 1;
		else if (as === "reacting") NativeBody.reacting += 1;
		this.counted = as;
	}

	private stopWork(): void {
		const { work } = this;
		this.work = undefined;
		if (work !== undefined && work !== coroutine.running() && coroutine.status(work) !== "dead") task.cancel(work);
		this.lift?.Destroy();
		this.lift = undefined;
		this.count(undefined);
	}

	private note(joint: AnimationConstraint): void {
		if (this.joints.some((each) => each.joint === joint)) return;
		const { IsKinematic, MaxForce, MaxTorque } = joint;
		this.joints.push({ joint, kinematic: IsKinematic, force: MaxForce, torque: MaxTorque });
	}

	private loosen(joint: AnimationConstraint, force: number, torque: number): void {
		this.note(joint);
		joint.MaxForce = force;
		joint.MaxTorque = torque;
		joint.IsKinematic = false;
	}

	private tightenJoints(): void {
		for (const { joint, kinematic, force, torque } of this.joints) {
			joint.IsKinematic = kinematic;
			joint.MaxForce = force;
			joint.MaxTorque = torque;
		}
		this.joints.clear();
		this.posed.clear();
		NativeBody.posing.delete(this);
	}

	// ── On their feet ──────────────────────────────────────────────────────

	private giveWay(reaction: Reaction, way: Vector3, side: number, pose?: FightPose): void {
		// The newest hit is the one people look at.
		this.stopWork();
		this.tightenJoints();
		this.state = nextState(this.state, reaction.state);
		const chest = partOf(this.model, "UpperTorso");
		if (chest === undefined) return;
		for (const each of this.model.GetDescendants()) {
			if (!each.IsA("AnimationConstraint")) continue;
			if (reaction.joints.every((name) => name !== each.Name)) continue;
			this.note(each);
			const held = pose?.[each.Name as Joint];
			if (held === undefined) continue;
			const [x, y, z] = held;
			this.posed.set(each, CFrame.Angles(math.rad(x), math.rad(y), math.rad(z)));
		}
		this.count("reacting");
		NativeBody.posing.add(this);
		this.work = task.spawn(() => {
			// First the pose everybody sees them in. They give way from there, not towards it.
			for (let i = 0; i < MOST_POSING_STEPS && !this.isPosed(); i++) RunService.Heartbeat.Wait();
			for (const { joint } of this.joints) this.loosen(joint, STRONG_FORCE, reaction.torque);
			this.shove(reaction, chest, way, side);
			task.wait(math.max(0, reaction.seconds - RETURN_SECONDS));
			for (const { joint } of this.joints) joint.MaxTorque = RETURN_TORQUE;
			task.wait(RETURN_SECONDS);
			this.tightenJoints();
			this.state = nextState(this.state, "over");
			this.work = undefined;
			this.count(undefined);
		});
	}

	/** Whether every joint about to give way is where its pose wants it. */
	private isPosed(): boolean {
		for (const [joint, turn] of this.posed) {
			const { Attachment0: outer, Attachment1: inner } = joint;
			if (outer === undefined || inner === undefined) continue;
			const [, angle] = outer.WorldCFrame.mul(turn).ToObjectSpace(inner.WorldCFrame).ToAxisAngle();
			if (math.abs(angle) > NEAR_POSE) return false;
		}
		return true;
	}

	private shove(reaction: Reaction, chest: BasePart, way: Vector3, side: number): void {
		if (reaction.on === "forearms") {
			for (const name of ["RightLowerArm", "LeftLowerArm"]) {
				const arm = partOf(this.model, name);
				arm?.ApplyImpulse(way.mul(reaction.push * arm.GetMass()));
			}
			return;
		}
		const across = Vector3.yAxis.Cross(way).mul(side * 0.8);
		const at = chest.Position.add(new Vector3(0, 0.5, 0)).add(across);
		chest.ApplyImpulseAtPosition(way.mul(reaction.push * chest.GetMass()), at);
	}

	// ── At zero ────────────────────────────────────────────────────────────

	private limp(): void {
		const { humanoid, model, root } = this;
		humanoid.PlatformStand = true;
		humanoid.ChangeState(Enum.HumanoidStateType.PlatformStanding);
		// Otherwise it keeps switching the limbs' collisions off, and legs sink into the floor.
		humanoid.EvaluateStateMachine = false;
		for (const part of model.GetChildren()) {
			if (!part.IsA("BasePart")) continue;
			const { CanCollide, CollisionGroup, CustomPhysicalProperties } = part;
			this.parts.push({ part, collides: CanCollide, group: CollisionGroup, surface: CustomPhysicalProperties });
			part.CollisionGroup = FALLEN_GROUP;
			part.CustomPhysicalProperties = TUMBLING;
			part.CanCollide = part !== root;
		}
	}

	private letGo(restAt: Vector3): void {
		this.stopWork();
		this.tightenJoints();
		const crowded = NativeBody.moving >= CROWD;
		this.state = nextState(this.state, "zero");
		this.restAt = restAt;
		this.count("moving");
		this.limp();
		for (const each of this.model.GetDescendants()) {
			if (!each.IsA("AnimationConstraint") || each.Parent === undefined) continue;
			const { Name } = each.Parent;
			const socket = each.Parent.FindFirstChildWhichIsA("BallSocketConstraint");
			if (socket === undefined || (crowded ? !CROWD_BENDS.has(Name) : STIFF.has(Name))) continue;
			this.loosen(each, 0, 0);
			this.sockets.push({ socket, friction: socket.MaxFrictionTorque });
			socket.MaxFrictionTorque *= FRICTION_SHARE;
		}
		this.work = task.spawn(() => this.settle());
	}

	/** Thrown, spinning over the part that was hit, with arms and legs flying. */
	private fling(velocity: Vector3, strength: number, lead?: BasePart): void {
		const { model, root } = this;
		const total = root.AssemblyLinearVelocity.add(velocity);
		const first = this.parts.find(({ part }) => part === lead)?.part ?? partOf(model, "UpperTorso");
		const flat = velocity.mul(FLAT);
		let spin = Vector3.zero;
		if (flat.Magnitude > 0.1) {
			// Hit high they go over backwards, and hit low their feet are swept away.
			const over = first !== undefined && first.Position.Y < root.Position.Y - 0.6 ? -1 : 1;
			const speed = math.min(MOST_SPIN, strength * SPIN);
			spin = Vector3.yAxis.Cross(flat.Unit).mul(speed * over);
			spin = spin.add(Vector3.yAxis.mul((math.random() - 0.5) * speed));
		}
		const wild = math.min(1, strength / 16) * FLAIL;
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
		const chest = partOf(this.model, "UpperTorso");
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

	/** Fly, land, slide towards the place that was picked for them, and sit up there. */
	private settle(): void {
		const { root } = this;
		const began = os.clock();
		const rest = this.restAt ?? root.Position;

		while (true) {
			const step = task.wait(0.05);
			const seconds = os.clock() - began;
			const atRest = this.parts.every(({ part }) => part.AssemblyLinearVelocity.Magnitude < AT_REST);
			if (isTimeToSit(seconds, atRest)) break;
			if (seconds < FREE_SECONDS) continue;
			if (seconds >= LANDED_SECONDS) this.calmDown(step);
			const wanted = rest
				.sub(root.Position)
				.mul(FLAT)
				.mul(STEERS * 0.5);
			const now = root.AssemblyLinearVelocity.mul(FLAT);
			const change = wanted.sub(now).mul(math.min(1, STEERS * step));
			for (const { part } of this.parts) part.AssemblyLinearVelocity = part.AssemblyLinearVelocity.add(change);
		}
		this.sitUp(rest);
	}

	/** The ground takes the spin out of them. Without this a head goes on nodding by itself. */
	private calmDown(step: number): void {
		for (const { socket, friction } of this.sockets) {
			socket.MaxFrictionTorque = socket.Parent?.Name === "Head" ? friction : friction * GROUNDED_SHARE;
		}
		const left = math.exp(-CALMS * step);
		for (const { part } of this.parts) part.AssemblyAngularVelocity = part.AssemblyAngularVelocity.mul(left);
	}

	// ── Sitting up ─────────────────────────────────────────────────────────

	private links(): Array<Link> {
		const out = new Array<Link>();
		for (const [name, holderName, joint] of LIMBS) {
			const [part, holder] = [partOf(this.model, name), partOf(this.model, holderName)];
			const [inner, outer] = [part?.FindFirstChild(joint), holder?.FindFirstChild(joint)];
			if (part === undefined || holder === undefined) continue;
			if (!inner?.IsA("Attachment") || !outer?.IsA("Attachment")) continue;
			const [x, y, z] = SITS[name] ?? [0, 0, 0];
			const wanted = CFrame.Angles(math.rad(x), math.rad(y), math.rad(z));
			out.push({ part, holder, outer: outer.CFrame, inner: inner.CFrame.Inverse(), wanted });
		}
		return out;
	}

	/** Where every part goes when the middle is here and each joint has turned this far. */
	private chain(
		links: ReadonlyArray<Link>,
		middle: CFrame,
		turnOf: (link: Link, index: number) => CFrame,
	): Map<BasePart, CFrame> {
		const at = new Map<BasePart, CFrame>([[this.root, middle]]);
		links.forEach((link, index) => {
			const holder = at.get(link.holder);
			if (holder !== undefined)
				at.set(link.part, holder.mul(link.outer).mul(turnOf(link, index)).mul(link.inner));
		});
		return at;
	}

	/** On the ground at this spot, facing the way they already lie. */
	private seatFrame(links: ReadonlyArray<Link>, rest: Vector3): CFrame {
		const params = new RaycastParams();
		params.FilterDescendantsInstances = [this.model];
		params.FilterType = Enum.RaycastFilterType.Exclude;
		params.CollisionGroup = FALLEN_GROUP;
		params.RespectCanCollide = true;
		const from = new Vector3(rest.X, rest.Y + 1, rest.Z);
		const ground = Workspace.Raycast(from, new Vector3(0, -50, 0), params)?.Position.Y ?? rest.Y - 3;
		let lowest = 0;
		for (const [part, at] of this.chain(links, new CFrame(), ({ wanted }) => wanted)) {
			const { X, Y, Z } = part.Size.div(2);
			const down = math.abs(at.RightVector.Y) * X + math.abs(at.UpVector.Y) * Y + math.abs(at.LookVector.Y) * Z;
			if (part !== this.root) lowest = math.min(lowest, at.Position.Y - down);
		}
		const middle = new Vector3(rest.X, ground - lowest, rest.Z);
		return CFrame.lookAt(middle, middle.add(this.facing()));
	}

	/** Face down they come up towards their head, and on their back away from it. */
	private facing(): Vector3 {
		const { model, root } = this;
		const look = root.CFrame.LookVector;
		if (math.abs(look.Y) < 0.5 && root.CFrame.UpVector.Y > 0.5) return look.mul(FLAT).Unit;
		const [head, left, right] = ["Head", "LeftFoot", "RightFoot"].map((name) => partOf(model, name) ?? root);
		const feetToHead = head.Position.sub(left.Position.Lerp(right.Position, 0.5)).mul(FLAT);
		let facing = look.Y < 0 ? feetToHead : feetToHead.mul(-1);
		if (facing.Magnitude < 1e-3) facing = look.mul(FLAT);
		return facing.Magnitude < 1e-3 ? Vector3.zAxis : facing.Unit;
	}

	/** From however they lie to sitting: over one hip, an arm to push off, and the head last. No limb ever comes loose. */
	private sitUp(rest: Vector3): void {
		const links = this.links();
		const { root } = this;
		const from = root.CFrame;
		const turns = links.map(({ part, holder, outer, inner }) => {
			const turn = holder.CFrame.mul(outer).ToObjectSpace(part.CFrame.mul(inner.Inverse()));
			return turn.sub(turn.Position);
		});
		const to = this.seatFrame(links, rest);
		for (const { part } of this.parts) part.Anchored = true;
		this.lift?.Destroy();
		const began = os.clock();
		const lasts = SIT_UP_SECONDS * (0.85 + math.random() * 0.35);
		const hip = OVER_ONE_HIP * (math.random() < 0.5 ? 1 : -1);
		const waits = links.map(({ part }) => LATER[part.Name] ?? 0);
		let share = 0;
		while (share < 1) {
			RunService.Heartbeat.Wait();
			share = math.min(1, (os.clock() - began) / lasts);
			const middle = from.Lerp(to, ease(share)).mul(CFrame.Angles(0, 0, math.sin(share * math.pi) * hip));
			const turnOf = ({ wanted }: Link, i: number) =>
				turns[i].Lerp(wanted, ease((share - waits[i]) / (1 - waits[i])));
			this.put(this.chain(links, middle, turnOf));
		}
		this.state = nextState(this.state, "settled");
		this.work = undefined;
		this.count(undefined);
	}

	private put(at: Map<BasePart, CFrame>): void {
		const parts = new Array<BasePart>();
		const frames = new Array<CFrame>();
		for (const [part, frame] of at) {
			parts.push(part);
			frames.push(frame);
		}
		Workspace.BulkMoveTo(parts, frames, Enum.BulkMoveMode.FireCFrameChanged);
	}

	private seatNow(at: Vector3): void {
		this.restore();
		this.state = "seated";
		this.restAt = at;
		this.limp();
		const links = this.links();
		for (const { part } of this.parts) part.Anchored = true;
		this.put(this.chain(links, this.seatFrame(links, at), ({ wanted }) => wanted));
	}

	// ── Up again ───────────────────────────────────────────────────────────

	private restore(): void {
		this.stopWork();
		const wasDown = this.lies();
		this.state = "animated";
		const stands = wasDown ? this.standing() : undefined;
		this.tightenJoints();
		for (const { socket, friction } of this.sockets) socket.MaxFrictionTorque = friction;
		this.sockets.clear();
		const parts = [...this.parts];
		this.parts.clear();
		for (const { part, collides, group, surface } of parts) {
			part.Anchored = false;
			part.CustomPhysicalProperties = surface;
			part.CanCollide = collides;
			part.CollisionGroup = group;
		}
		if (stands === undefined) return;
		// Every limb in its place first, so no joint has to pull one back.
		this.put(this.chain(this.links(), stands, () => new CFrame()));
		for (const { part } of parts) {
			part.AssemblyLinearVelocity = Vector3.zero;
			part.AssemblyAngularVelocity = Vector3.zero;
		}
		this.restAt = undefined;
		this.humanoid.PlatformStand = false;
		this.humanoid.EvaluateStateMachine = true;
		this.humanoid.ChangeState(Enum.HumanoidStateType.Running);
	}

	/** On their feet, on the ground below where they are now. */
	private standing(): CFrame {
		const { humanoid, model, root } = this;
		const torso = partOf(model, "LowerTorso") ?? root;
		const params = new RaycastParams();
		params.FilterDescendantsInstances = [model];
		params.FilterType = Enum.RaycastFilterType.Exclude;
		params.CollisionGroup = FALLEN_GROUP;
		params.RespectCanCollide = true;
		const from = torso.Position.add(new Vector3(0, 0.5, 0));
		const ground = Workspace.Raycast(from, new Vector3(0, -50, 0), params)?.Position ?? torso.Position;
		const middle = ground.add(new Vector3(0, humanoid.HipHeight + root.Size.Y / 2, 0));
		return CFrame.lookAt(middle, middle.add(this.facing()));
	}
}
