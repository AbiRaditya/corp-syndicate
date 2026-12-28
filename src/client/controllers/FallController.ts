/**
 * Someone who has gone limp is moved by the server alone. This screen stops
 * guessing ahead for them, or it would keep correcting itself and they would jerk.
 */

import { FighterView } from "client/world";

const Players = game.GetService("Players");
const RunService = game.GetService("RunService");
const Workspace = game.GetService("Workspace");

function predict(model: Model, mode: Enum.PredictionMode): void {
	for (const each of model.GetDescendants()) {
		if (each.IsA("BasePart") || each.IsA("Humanoid")) RunService.SetPredictionMode(each, mode);
	}
}

/**
 * The camera normally looks at a point above the body, which is under the floor
 * once the body lies on its side. So it follows the body itself until they are up.
 */
function follow(model: Model, limp: boolean): void {
	const camera = Workspace.CurrentCamera;
	if (camera === undefined || model !== Players.LocalPlayer.Character) return;
	const [humanoid, root] = [model.FindFirstChildOfClass("Humanoid"), model.FindFirstChild("HumanoidRootPart")];
	const from = limp ? humanoid : root;
	const to = limp ? root : humanoid;
	// Whatever else the camera is looking at is left alone.
	if (camera.CameraSubject === from && to !== undefined) camera.CameraSubject = to as Humanoid | BasePart;
}

export class FallController {
	private readonly limp = new Set<Model>();
	private readonly watched = new Set<Model>();

	public refresh(fighters: ReadonlyArray<FighterView>): void {
		const now = new Set<Model>();
		const present = new Set<Model>();
		for (const { model, down, carried } of fighters) {
			if (model === undefined) continue;
			present.add(model);
			this.watch(model);
			if (down && !carried) now.add(model);
		}
		for (const model of now) this.start(model);
		for (const model of this.limp) if (!now.has(model)) this.stop(model);
		for (const model of this.watched) if (!present.has(model)) this.watched.delete(model);
	}

	/** The next refresh is a moment away, and that is long enough to see them jump. */
	private watch(model: Model): void {
		const humanoid = model.FindFirstChildOfClass("Humanoid");
		if (humanoid === undefined || this.watched.has(model)) return;
		this.watched.add(model);
		humanoid.GetPropertyChangedSignal("PlatformStand").Connect(() => {
			if (humanoid.PlatformStand) this.start(model);
		});
	}

	private start(model: Model): void {
		if (this.limp.has(model)) return;
		this.limp.add(model);
		predict(model, Enum.PredictionMode.Off);
		follow(model, true);
	}

	private stop(model: Model): void {
		this.limp.delete(model);
		predict(model, Enum.PredictionMode.Automatic);
		follow(model, false);
	}
}
