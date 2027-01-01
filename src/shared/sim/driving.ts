/**
 * A car with pedals and a wheel. Like the sidestep it is worked out on the
 * driver's own screen and on the server from the same buttons, so it answers at
 * once. The car is worn by the Boss: where the Boss is, the car is.
 */

import {
	AIR_GRAVITY,
	bump,
	drive,
	Feel,
	FeelName,
	FEELS,
	flightPitch,
	headingOf,
	landing,
	Motion,
	Pedals,
	springs,
	wayOf,
	wrapAngle,
	yawTowards,
} from "shared/sim/carMotion";
import { shoved } from "shared/sim/shove";

const Players = game.GetService("Players");
const RunService = game.GetService("RunService");
const Workspace = game.GetService("Workspace");

/** Set by the server while somebody is at the wheel: the fastest it goes, in studs a second. */
export const DRIVE_TOP = "DriveTop";
/** Whose handling it has. Without one it drives like anything else on wheels. */
export const DRIVE_FEEL = "DriveFeel";
/** Which way it points, in radians, how fast, how far it slides and where the wheels point. Both screens keep these in step. */
export const DRIVE_YAW = "DriveYaw";
export const DRIVE_SPEED = "DriveSpeed";
export const DRIVE_SLIDE = "DriveSlide";
export const DRIVE_WHEEL = "DriveWheel";
/** What the pedals did a moment ago, as bits. */
export const DRIVE_FLAGS = "DriveFlags";
const BRAKING = 1;
const BACKING = 2;
export const PARKED = 4;
/** The gas was already down when they got in, so it does not count until it has been let go. */
export const STALE_GAS = 8;
/** Without an engine, which way the floor falls and how hard it pulls. */
export const DRIVE_SLOPE = "DriveSlope";
/** How far the suspension is pressed in, how fast that changes, and how fast it fell while in the air. */
export const DRIVE_SAG = "DriveSag";
export const DRIVE_PACE = "DrivePace";
export const DRIVE_FALL = "DriveFall";
/** A knock from another car, foretold by a moment: which way and how much, when, and the last one that was felt. */
export const DRIVE_KNOCK = "DriveKnock";
export const DRIVE_KNOCK_AT = "DriveKnockAt";
export const DRIVE_KNOCKED = "DriveKnocked";
/** Everything there is to wipe when somebody gets out. */
export const DRIVE_MARKS = [
	DRIVE_TOP,
	DRIVE_FEEL,
	DRIVE_YAW,
	DRIVE_SPEED,
	DRIVE_SLIDE,
	DRIVE_WHEEL,
	DRIVE_FLAGS,
	DRIVE_SLOPE,
	DRIVE_SAG,
	DRIVE_PACE,
	DRIVE_FALL,
	DRIVE_KNOCK,
	DRIVE_KNOCK_AT,
	DRIVE_KNOCKED,
];
/** Told by the server: it stands against something and can be put back. */
export const DRIVE_STUCK = "DriveStuck";
/** One context under each player, made by the server, or their pedals would never reach it. */
export const DRIVE_CONTEXT = "DriveInput";
export const PEDALS = {
	Gas: [Enum.KeyCode.W, Enum.KeyCode.Up],
	Brake: [Enum.KeyCode.S, Enum.KeyCode.Down],
	Hand: [Enum.KeyCode.Space],
	Horn: [Enum.KeyCode.H],
	Lights: [Enum.KeyCode.L],
	Recover: [Enum.KeyCode.R],
} satisfies Record<string, ReadonlyArray<Enum.KeyCode>>;
export type Pedal = keyof typeof PEDALS;

/** Server only. */
export function givePedals(player: Player): void {
	if (player.FindFirstChild(DRIVE_CONTEXT) !== undefined) return;
	const context = new Instance("InputContext");
	context.Name = DRIVE_CONTEXT;
	for (const [name, keys] of pairs(PEDALS)) {
		const action = new Instance("InputAction");
		action.Name = name;
		action.Type = Enum.InputActionType.Bool;
		for (const key of keys) {
			const binding = new Instance("InputBinding");
			binding.KeyCode = key;
			binding.Parent = action;
		}
		action.Parent = context;
	}
	context.Parent = player;
}

export function isHeld(player: Player, pedal: Pedal): boolean {
	const action = player.FindFirstChild(DRIVE_CONTEXT)?.FindFirstChild(pedal) as InputAction | undefined;
	return (action?.GetState() as unknown) === true;
}

const STEP = 1 / 60;
const FLAT = new Vector3(1, 0, 1);
const REACHES = 9;
/** The middle of whoever drives, above the ground, and how far the wheels reach below that. */
const RIDE = 3;
const SPRING = 1;
const STIFF = 16;
/** Rising faster than this, it has left the ground. */
const TAKES_OFF = 14;
const STEEPEST = 0.7;
const TILTS = 14;
const TURN_MOST = 12;
/** From the middle to either pair of wheels, and how steep a step between them is still ground. */
const AXLE = 5.4;
const STEPS = 0.62;
const LOOKS_FROM = 2;
/** The nose comes round slowly in the air, and quickly on the ground. */
const AIR_TILTS = 6;

let filtered: Array<Instance> | undefined;
const below = new RaycastParams();
below.FilterType = Enum.RaycastFilterType.Exclude;

/** A thumb resting on the stick is not steering yet. */
const DEAD = 0.14;
/** An impact rocks it too, and pitches the nose. */
const ROCKS = 0.3;
const NODS = 0.06;
/** Gravity always pulls the body a little below where it belongs. Ground that is suddenly higher than this is a kerb. */
const KERB = 0.24;
/** The most of its speed it loses to one in a single step. */
const KERB_TAKES = 0.05;
/** A knock older than this is not felt any more. */
const KNOCK_KEEPS = 0.5;

/** Keys and the thumbstick both end up in Roblox's own move action. Only left and right matter here. */
function steering(player: Player): number {
	const contexts = player.FindFirstChild("InputContexts");
	const action = contexts?.FindFirstChild("CharacterContext")?.FindFirstChild("MoveAction");
	if (action === undefined || !action.IsA("InputAction")) return 0;
	const state = action.GetState();
	const across = typeIs(state, "Vector2") ? state.X : 0;
	const share = math.abs(across);
	return share < DEAD ? 0 : math.sign(across) * math.min(1, (share - DEAD) / (0.9 - DEAD));
}

function has(flags: number, flag: number): boolean {
	return bit32.btest(flags, flag);
}

/** What the front and the back wheels stand on: so the nose goes up a ramp first, and off it first. */
function slopeUnder(root: BasePart, middle: number): { readonly steep: number; readonly floor: number } {
	const look = root.CFrame.LookVector;
	const under = (way: number) => {
		const from = root.Position.add(look.mul(way * AXLE)).add(new Vector3(0, LOOKS_FROM, 0));
		const hit = Workspace.Raycast(from, new Vector3(0, -REACHES - LOOKS_FROM, 0), below);
		if (hit === undefined || hit.Normal.Y < STEEPEST) return undefined;
		return math.abs(hit.Position.Y - middle) < AXLE * STEPS ? hit.Position.Y : undefined;
	};
	const [front, back] = [under(1), under(-1)];
	if (front !== undefined && back !== undefined)
		return { steep: (front - back) / (2 * AXLE), floor: math.max(middle, (front + back) / 2) };
	// Its nose is out over the edge: it goes on the way it points.
	const flat = math.max(0.3, look.mul(FLAT).Magnitude);
	if (back !== undefined) return { steep: math.clamp(look.Y / flat, -0.6, 0.6), floor: middle };
	return { steep: front !== undefined ? (front - middle) / AXLE : 0, floor: middle };
}

/** What a car takes along from one step to the next. */
export interface Ride {
	readonly motion: Motion;
	readonly sag: number;
	readonly pace: number;
	/** How fast it has fallen since it left the ground. */
	readonly fall: number;
	/** How high the level ground was that all of it stood on, and for how many steps more that is taken for granted. */
	readonly level?: number;
	readonly trust?: number;
}

export interface RideTune {
	readonly top: number;
	readonly feel: Feel;
	/** Without an engine only the floor moves it: this much, along its nose. */
	readonly slope?: number;
	/** Looks less often what its front and back wheels stand on, as long as the road is level. For cars there are many of. */
	readonly trusts?: boolean;
}

/** On a level road the wheels look again after this many steps. */
const TRUSTS = 5;

/**
 * One step for anything on wheels, whoever presses the pedals. `own` is what the
 * wheels never stand on. The caller keeps what comes back for the next step.
 */
export function stepCar(
	root: BasePart,
	own: Array<Instance>,
	ride: Ride,
	pedals: Pedals,
	{ top, feel, slope, trusts }: RideTune,
): Ride & { readonly impact: number; readonly grounded: boolean } {
	const before = ride.motion;
	const velocity = root.AssemblyLinearVelocity;
	const flat = velocity.mul(FLAT);
	const off = flat.Magnitude > 0.5 ? wrapAngle(yawTowards(flat) - before.yaw) : 0;
	const { motion, impact } = bump(before, flat.Magnitude, off);
	// Asking for it costs more than the ray itself.
	if (own !== filtered) below.FilterDescendantsInstances = own;
	filtered = own;
	const ground = Workspace.Raycast(root.Position, new Vector3(0, -REACHES, 0), below);
	const solid = ground !== undefined && ground.Normal.Y > STEEPEST;
	const near = solid && ground.Distance < RIDE + SPRING;
	// In the air it goes on the way it left, whatever the pedals do.
	const flying = !near && math.abs(velocity.Y) > 2 && slope === undefined;
	const after = flying
		? { ...motion, braking: pedals.brake }
		: drive(motion, pedals, { top, slope, climb: root.CFrame.LookVector.Y, feel }, STEP);
	let { speed } = after;
	const heading = headingOf(after.yaw);
	const way = wayOf(after).mul(after.speed);
	const right = heading.Cross(Vector3.yAxis);
	let up = velocity.Y;
	/** How steeply it stands, nose to tail and side to side. */
	let steep = math.tan(flightPitch(velocity.Y, after.speed));
	let across = 0;
	let floor = 0;
	let fell = ride.fall;
	let kick = math.min(8, impact * ROCKS);
	let { sag, pace } = ride;
	let grounded = false;
	let level: number | undefined;
	let trust = 0;
	if (solid) {
		const flat = trusts === true && ground.Normal.Y > 0.9999;
		const same = flat && ride.level !== undefined && math.abs(ground.Position.Y - ride.level) < 0.01;
		const known = same && (ride.trust ?? 0) > 0;
		const rise = known ? { steep: 0, floor: ground.Position.Y } : slopeUnder(root, ground.Position.Y);
		if (flat && math.abs(rise.steep) < 0.001) {
			level = ground.Position.Y;
			trust = known ? ride.trust! - 1 : TRUSTS;
		}
		const side = -right.Dot(ground.Normal) / ground.Normal.Y;
		const climb = rise.steep * way.Dot(heading) + side * way.Dot(right);
		if (near && up < climb + TAKES_OFF) {
			// Four wheels on the ground: keep it at the right height, and lie along the slope.
			grounded = true;
			steep = rise.steep;
			across = side;
			floor = rise.floor;
		}
	}
	const step = grounded ? RIDE - sag - (root.Position.Y - floor) - KERB : 0;
	// A kerb comes up under the wheels at once, a ramp does not.
	if (step > 0 && feel.bumps > 0) {
		kick += step * feel.bumps * STEP;
		speed = after.speed * (1 - math.min(KERB_TAKES, step * 0.25));
	}
	if (grounded) kick += landing(fell);
	fell = grounded ? 0 : math.max(fell, -velocity.Y);
	const body = springs({ sag, pace }, kick, STEP, feel);
	sag = body.sag;
	pace = body.pace;
	if (grounded) {
		const climb = steep * way.Dot(heading) + across * way.Dot(right);
		up = climb + math.clamp((RIDE - sag - (root.Position.Y - floor)) * STIFF, -20, 20);
	} else if (flying) up += (Workspace.Gravity - AIR_GRAVITY) * STEP;
	root.AssemblyLinearVelocity = new Vector3(way.X, up, way.Z);
	const along = heading.add(new Vector3(0, steep, 0)).Unit;
	const normal = right.add(new Vector3(0, across, 0)).Cross(along).Unit;
	const quick = math.clamp(after.speed / top, -1, 1);
	// The body leans out of a corner, and the nose dips under braking.
	const braking = grounded && (pedals.brake || pedals.hand) && quick > 0.08;
	const nose = braking ? -feel.dips : grounded && pedals.gas && quick > 0.02 && quick < 0.7 ? feel.squats : 0;
	const sway = CFrame.Angles(nose - sag * NODS, 0, grounded ? after.wheel * quick * feel.leans : 0);
	const wanted = CFrame.fromMatrix(new Vector3(), along.Cross(normal), normal, along.mul(-1)).mul(sway);
	const [axis, angle] = wanted.mul(root.CFrame.Rotation.Inverse()).ToAxisAngle();
	root.AssemblyAngularVelocity = axis.mul(math.clamp(angle * (grounded ? TILTS : AIR_TILTS), -TURN_MOST, TURN_MOST));
	return { motion: { ...after, speed }, sag, pace, fall: fell, level, trust, impact, grounded };
}

/** A knock that is due: both screens feel it in the very same step. */
function knocked(root: BasePart, motion: Motion): Motion {
	const due = root.GetAttribute(DRIVE_KNOCK_AT) as number | undefined;
	if (due === undefined || time() < due || root.GetAttribute(DRIVE_KNOCKED) === due) return motion;
	root.SetAttribute(DRIVE_KNOCKED, due);
	// Told much too late it would only be confusing.
	if (time() > due + KNOCK_KEEPS) return motion;
	const knock = (root.GetAttribute(DRIVE_KNOCK) as Vector3 | undefined) ?? Vector3.zero;
	return shoved(motion, { side: knock.X, takes: knock.Y });
}

function simulate(player: Player): void {
	const character = player.Character;
	const root = character?.FindFirstChild("HumanoidRootPart") as BasePart | undefined;
	const top = root?.GetAttribute(DRIVE_TOP) as number | undefined;
	if (character === undefined || root === undefined || top === undefined) return;
	if (root.Anchored || RunService.GetPredictionStatus(root) === Enum.PredictionStatus.None) return;
	const number = (name: string) => root.GetAttribute(name) as number | undefined;
	const [, facing] = root.CFrame.ToOrientation();
	const flags = number(DRIVE_FLAGS) ?? 0;
	const before: Motion = {
		yaw: number(DRIVE_YAW) ?? facing,
		speed: number(DRIVE_SPEED) ?? 0,
		slide: number(DRIVE_SLIDE) ?? 0,
		wheel: number(DRIVE_WHEEL) ?? 0,
		braking: has(flags, BRAKING),
		backing: has(flags, BACKING),
		parked: has(flags, PARKED),
	};
	const gas = isHeld(player, "Gas");
	const stale = has(flags, STALE_GAS) && gas;
	const pedals: Pedals = {
		steer: steering(player),
		gas: gas && !stale,
		brake: isHeld(player, "Brake"),
		hand: isHeld(player, "Hand"),
	};
	const feel = FEELS[(root.GetAttribute(DRIVE_FEEL) as FeelName | undefined) ?? "plain"];
	const falls = root.GetAttribute(DRIVE_SLOPE) as Vector3 | undefined;
	const slope = falls !== undefined ? math.max(0, falls.Dot(headingOf(before.yaw))) : undefined;
	const ride: Ride = {
		motion: knocked(root, before),
		sag: number(DRIVE_SAG) ?? 0,
		pace: number(DRIVE_PACE) ?? 0,
		fall: number(DRIVE_FALL) ?? 0,
	};
	const { motion, sag, pace, fall } = stepCar(root, [character], ride, pedals, { top, feel, slope });
	root.SetAttribute(DRIVE_YAW, motion.yaw);
	root.SetAttribute(DRIVE_SPEED, motion.speed);
	root.SetAttribute(DRIVE_SLIDE, motion.slide);
	root.SetAttribute(DRIVE_WHEEL, motion.wheel);
	const bits =
		(motion.braking ? BRAKING : 0) +
		(motion.backing ? BACKING : 0) +
		(motion.parked ? PARKED : 0) +
		(stale ? STALE_GAS : 0);
	if (bits !== flags) root.SetAttribute(DRIVE_FLAGS, bits);
	if (number(DRIVE_FALL) !== fall) root.SetAttribute(DRIVE_FALL, fall);
	if (number(DRIVE_SAG) !== sag) root.SetAttribute(DRIVE_SAG, sag);
	if (number(DRIVE_PACE) !== pace) root.SetAttribute(DRIVE_PACE, pace);
}

/** Runs on both sides. Someone on foot is left alone. */
export function startDriving(): void {
	RunService.BindToSimulation(() => {
		for (const player of Players.GetPlayers()) simulate(player);
	}, Enum.StepFrequency.Hz60);
}
