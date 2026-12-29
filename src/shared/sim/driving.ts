/**
 * A car that goes where the stick points. Like the sidestep it is worked out on
 * the driver's own screen and on the server from the same stick, so it answers
 * at once. The car is worn by the Boss: where the Boss is, the car is.
 */

import { drive, headingOf, LAUNCH_SPEED, Motion } from "shared/sim/carMotion";

const Players = game.GetService("Players");
const RunService = game.GetService("RunService");
const Workspace = game.GetService("Workspace");

/** Set by the server while somebody is at the wheel: the fastest it goes, in studs a second. */
export const DRIVE_TOP = "DriveTop";
/** Which way it points, in radians, and how fast. Both screens keep these in step. */
export const DRIVE_YAW = "DriveYaw";
export const DRIVE_SPEED = "DriveSpeed";
/** On a strip of ground: how hard it throws a car up that is quick enough. */
export const LAUNCH = "Launch";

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

/** How far the stick is pushed. The humanoid only knows which way, so ask Roblox's own move action. */
function pushed(player: Player): number {
	const contexts = player.FindFirstChild("InputContexts");
	const action = contexts?.FindFirstChild("CharacterContext")?.FindFirstChild("MoveAction");
	if (action === undefined || !action.IsA("InputAction")) return 1;
	const state = action.GetState();
	const share = typeIs(state, "Vector2") ? state.Magnitude : 0;
	return share > 0.05 ? math.clamp(share, 0.2, 1) : 1;
}

function simulate(player: Player): void {
	const character = player.Character;
	const root = character?.FindFirstChild("HumanoidRootPart") as BasePart | undefined;
	const humanoid = character?.FindFirstChildOfClass("Humanoid");
	const top = root?.GetAttribute(DRIVE_TOP) as number | undefined;
	if (character === undefined || root === undefined || humanoid === undefined || top === undefined) return;
	if (root.Anchored || RunService.GetPredictionStatus(root) === Enum.PredictionStatus.None) return;
	const [, facing] = root.CFrame.ToOrientation();
	const before: Motion = {
		yaw: (root.GetAttribute(DRIVE_YAW) as number | undefined) ?? facing,
		speed: (root.GetAttribute(DRIVE_SPEED) as number | undefined) ?? 0,
	};
	const velocity = root.AssemblyLinearVelocity;
	const really = velocity.mul(FLAT).Dot(headingOf(before.yaw));
	let { speed } = before;
	if (math.abs(speed) > 5 && really / speed < BLOCKED) speed = math.max(really / speed, 0) * speed;
	const after = drive({ yaw: before.yaw, speed }, humanoid.MoveDirection.mul(FLAT).mul(pushed(player)), top, STEP);
	root.SetAttribute(DRIVE_YAW, after.yaw);
	root.SetAttribute(DRIVE_SPEED, after.speed);
	const heading = headingOf(after.yaw);
	const way = heading.mul(after.speed);
	below.FilterDescendantsInstances = [character];
	const ground = Workspace.Raycast(root.Position, new Vector3(0, -FEELS, 0), below);
	let up = velocity.Y;
	let normal = Vector3.yAxis;
	if (ground !== undefined && ground.Normal.Y > STEEPEST) {
		const slope = -(way.X * ground.Normal.X + way.Z * ground.Normal.Z) / ground.Normal.Y;
		const launch = ground.Instance.GetAttribute(LAUNCH) as number | undefined;
		if (launch !== undefined && after.speed >= LAUNCH_SPEED) up = math.max(up, launch);
		else if (ground.Distance < RIDE + SPRING && up < slope + TAKES_OFF) {
			// Four wheels on the ground: keep it at the right height, and lie along the slope.
			up = slope + math.clamp((RIDE - ground.Distance) * STIFF, -20, 20);
			normal = ground.Normal;
		}
	}
	root.AssemblyLinearVelocity = new Vector3(way.X, up, way.Z);
	const along = heading.sub(normal.mul(heading.Dot(normal))).Unit;
	const wanted = CFrame.fromMatrix(new Vector3(), along.Cross(normal), normal, along.mul(-1));
	const [axis, angle] = wanted.mul(root.CFrame.Rotation.Inverse()).ToAxisAngle();
	root.AssemblyAngularVelocity = axis.mul(math.clamp(angle * TILTS, -TURN_MOST, TURN_MOST));
}

/** Runs on both sides. Someone on foot is left alone. */
export function startDriving(): void {
	RunService.BindToSimulation(() => {
		for (const player of Players.GetPlayers()) simulate(player);
	}, Enum.StepFrequency.Hz60);
}
