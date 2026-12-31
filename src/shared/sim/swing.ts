/**
 * A swing that has begun keeps its course. Roblox turns a body towards wherever
 * its player walks, and decides so again in every step, so this has to be put
 * right in every step as well, on their own screen and on the server alike.
 */

import { turnTowards } from "shared/combat/melee";

const Players = game.GetService("Players");
const RunService = game.GetService("RunService");

/** Which way the swing goes, for as long as it lasts. Set by the server. */
export const SWING_WAY = "SwingWay";
/** Roblox's own controls come at 2000. */
const AFTER_CONTROLS = 2100;

function headingOf(way: Vector3): number {
	return math.deg(math.atan2(-way.X, -way.Z));
}

function hold(player: Player): void {
	const root = player.Character?.FindFirstChild("HumanoidRootPart") as BasePart | undefined;
	const humanoid = player.Character?.FindFirstChildOfClass("Humanoid");
	const way = root?.GetAttribute(SWING_WAY) as Vector3 | undefined;
	if (root === undefined || humanoid === undefined || way === undefined) return;
	if (RunService.GetPredictionStatus(root) === Enum.PredictionStatus.None) return;
	humanoid.AutoRotate = false;
	const heading = turnTowards(headingOf(root.CFrame.LookVector), headingOf(way));
	root.CFrame = new CFrame(root.Position).mul(CFrame.Angles(0, math.rad(heading), 0));
	root.AssemblyAngularVelocity = Vector3.zero;
}

export function startSwings(): void {
	RunService.BindToSimulation(
		() => {
			for (const player of Players.GetPlayers()) hold(player);
		},
		Enum.StepFrequency.Hz60,
		AFTER_CONTROLS,
	);
}
