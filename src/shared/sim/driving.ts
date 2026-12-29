/**
 * A car with pedals and a wheel. Like the sidestep it is worked out on the
 * driver's own screen and on the server from the same buttons, so it answers at
 * once. The car is worn by the Boss: where the Boss is, the car is.
 */

import { drive, headingOf, LAUNCH_SPEED, Motion, Pedals, wayOf } from "shared/sim/carMotion";

const Players = game.GetService("Players");
const RunService = game.GetService("RunService");
const Workspace = game.GetService("Workspace");

/** Set by the server while somebody is at the wheel: the fastest it goes, in studs a second. */
export const DRIVE_TOP = "DriveTop";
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
/** Everything there is to wipe when somebody gets out. */
export const DRIVE_MARKS = [DRIVE_TOP, DRIVE_YAW, DRIVE_SPEED, DRIVE_SLIDE, DRIVE_WHEEL, DRIVE_FLAGS, DRIVE_SLOPE];
/** Told by the server: it stands against something and can be put back. */
export const DRIVE_STUCK = "DriveStuck";
/** On a strip of ground: how hard it throws a car up that is quick enough. */
export const LAUNCH = "Launch";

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
/** Below this share of the wanted speed, something is in the way. */
const BLOCKED = 0.55;
const FEELS = 9;
/** The middle of whoever drives, above the ground, and how far the wheels reach below that. */
const RIDE = 3;
const SPRING = 1;
const STIFF = 16;
/** Rising faster than this, it has left the ground. */
const TAKES_OFF = 14;
const STEEPEST = 0.7;
const TILTS = 14;
const TURN_MOST = 12;

const below = new RaycastParams();
below.FilterType = Enum.RaycastFilterType.Exclude;

/** A thumb resting on the stick is not steering yet. */
const DEAD = 0.14;
const LEANS = 0.05;
const DIPS = 0.035;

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
	const velocity = root.AssemblyLinearVelocity;
	const really = velocity.mul(FLAT).Dot(wayOf(before));
	let { speed } = before;
	if (math.abs(speed) > 5 && really / speed < BLOCKED) speed = math.max(really / speed, 0) * speed;
	const falls = root.GetAttribute(DRIVE_SLOPE) as Vector3 | undefined;
	const slope = falls !== undefined ? math.max(0, falls.Dot(headingOf(before.yaw))) : undefined;
	const after = drive({ ...before, speed }, pedals, { top, slope }, STEP);
	root.SetAttribute(DRIVE_YAW, after.yaw);
	root.SetAttribute(DRIVE_SPEED, after.speed);
	root.SetAttribute(DRIVE_SLIDE, after.slide);
	root.SetAttribute(DRIVE_WHEEL, after.wheel);
	const bits =
		(after.braking ? BRAKING : 0) +
		(after.backing ? BACKING : 0) +
		(after.parked ? PARKED : 0) +
		(stale ? STALE_GAS : 0);
	if (bits !== flags) root.SetAttribute(DRIVE_FLAGS, bits);
	const heading = headingOf(after.yaw);
	const way = wayOf(after).mul(after.speed);
	below.FilterDescendantsInstances = [character];
	const ground = Workspace.Raycast(root.Position, new Vector3(0, -FEELS, 0), below);
	let up = velocity.Y;
	let normal = Vector3.yAxis;
	if (ground !== undefined && ground.Normal.Y > STEEPEST) {
		const climb = -(way.X * ground.Normal.X + way.Z * ground.Normal.Z) / ground.Normal.Y;
		const launch = ground.Instance.GetAttribute(LAUNCH) as number | undefined;
		if (launch !== undefined && after.speed >= LAUNCH_SPEED) up = math.max(up, launch);
		else if (ground.Distance < RIDE + SPRING && up < climb + TAKES_OFF) {
			// Four wheels on the ground: keep it at the right height, and lie along the slope.
			up = climb + math.clamp((RIDE - ground.Distance) * STIFF, -20, 20);
			normal = ground.Normal;
		}
	}
	root.AssemblyLinearVelocity = new Vector3(way.X, up, way.Z);
	const along = heading.sub(normal.mul(heading.Dot(normal))).Unit;
	const quick = math.clamp(after.speed / top, -1, 1);
	// The body leans out of a corner, and the nose dips under braking.
	const sway = CFrame.Angles(pedals.brake && quick > 0.1 ? -DIPS : 0, 0, after.wheel * quick * LEANS);
	const wanted = CFrame.fromMatrix(new Vector3(), along.Cross(normal), normal, along.mul(-1)).mul(sway);
	const [axis, angle] = wanted.mul(root.CFrame.Rotation.Inverse()).ToAxisAngle();
	root.AssemblyAngularVelocity = axis.mul(math.clamp(angle * TILTS, -TURN_MOST, TURN_MOST));
}

/** Runs on both sides. Someone on foot is left alone. */
export function startDriving(): void {
	RunService.BindToSimulation(() => {
		for (const player of Players.GetPlayers()) simulate(player);
	}, Enum.StepFrequency.Hz60);
}
