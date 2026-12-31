/**
 * Stepping aside, worked out on the player's own screen and on the server from
 * the same button, so it starts at once and nobody can cheat with it. The rest
 * of a fight is decided by the server alone.
 */

import { STEP_COOLDOWN_SECONDS } from "shared/combat/melee";
import { STEP_SECONDS, STEP_STUDS } from "shared/config/balance";

const Players = game.GetService("Players");
const RunService = game.GetService("RunService");

/** The server says whether they are free to step, and how far their gear lets them. */
export const CAN_STEP = "CanStep";
export const STEP_REACH = "StepReach";
const HELD = "StepHeld";
const WANTED = "StepWanted";
const READY_AT = "StepReadyAt";
const ENDS_AT = "StepEndsAt";
const WAY = "StepWay";

/** One context under each player, made by the server, or their button would never reach it. */
export const FIGHT_CONTEXT = "FightInput";
export const STEP_ACTION = "StepAction";
/** Pressed this much too early, it still happens as soon as it can. */
const EARLY_SECONDS = 0.25;
const FLAT = new Vector3(1, 0, 1);

/** Server only. */
export function giveControls(player: Player): void {
	if (player.FindFirstChild(FIGHT_CONTEXT) !== undefined) return;
	const context = new Instance("InputContext");
	context.Name = FIGHT_CONTEXT;
	const action = new Instance("InputAction");
	action.Name = STEP_ACTION;
	action.Type = Enum.InputActionType.Bool;
	const key = new Instance("InputBinding");
	key.KeyCode = Enum.KeyCode.F;
	key.Parent = action;
	action.Parent = context;
	context.Parent = player;
}

function simulate(player: Player, stepped: (player: Player, way: Vector3) => void): void {
	const root = player.Character?.FindFirstChild("HumanoidRootPart") as BasePart | undefined;
	const humanoid = player.Character?.FindFirstChildOfClass("Humanoid");
	const action = player.FindFirstChild(FIGHT_CONTEXT)?.FindFirstChild(STEP_ACTION) as InputAction | undefined;
	if (root === undefined || humanoid === undefined || action === undefined) return;
	if (RunService.GetPredictionStatus(root) === Enum.PredictionStatus.None) return;
	const now = time();
	const held = (action.GetState() as unknown) === true;
	const pressed = held && root.GetAttribute(HELD) !== true;
	if (root.GetAttribute(HELD) !== held) root.SetAttribute(HELD, held);
	if (pressed) root.SetAttribute(WANTED, now + EARLY_SECONDS);
	const wanted = now <= ((root.GetAttribute(WANTED) as number | undefined) ?? -1);
	const readyAt = (root.GetAttribute(READY_AT) as number | undefined) ?? 0;
	if (wanted && root.GetAttribute(CAN_STEP) === true && now >= readyAt) {
		// With no direction pushed, back away from what is in front.
		const pushed = humanoid.MoveDirection.mul(FLAT);
		const way = pushed.Magnitude > 0.1 ? pushed.Unit : root.CFrame.LookVector.mul(FLAT).Unit.mul(-1);
		root.SetAttribute(WANTED, -1);
		root.SetAttribute(READY_AT, now + STEP_COOLDOWN_SECONDS);
		root.SetAttribute(ENDS_AT, now + STEP_SECONDS);
		root.SetAttribute(WAY, way);
		stepped(player, way);
	}
	const way = root.GetAttribute(WAY) as Vector3 | undefined;
	if (way === undefined || now >= ((root.GetAttribute(ENDS_AT) as number | undefined) ?? 0)) return;
	const reach = (root.GetAttribute(STEP_REACH) as number | undefined) ?? STEP_STUDS;
	const speed = way.mul(reach / STEP_SECONDS);
	root.AssemblyLinearVelocity = new Vector3(speed.X, root.AssemblyLinearVelocity.Y, speed.Z);
}

/** `stepped` runs inside the simulation, so it may only put work off until later. */
export function startSidestep(stepped: (player: Player, way: Vector3) => void): void {
	RunService.BindToSimulation(() => {
		for (const player of Players.GetPlayers()) simulate(player, stepped);
	}, Enum.StepFrequency.Hz60);
}
