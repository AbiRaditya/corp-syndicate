/**
 * Someone who has gone limp is moved by the server alone. This screen stops
 * guessing ahead for them, or it would keep correcting itself and they would jerk.
 */

import { FighterView } from "client/world";

const RunService = game.GetService("RunService");

function predict(model: Model, mode: Enum.PredictionMode): void {
	for (const each of model.GetDescendants()) {
		if (each.IsA("BasePart") || each.IsA("Humanoid")) RunService.SetPredictionMode(each, mode);
	}
}

export class FallController {
	private readonly limp = new Set<Model>();

	public refresh(fighters: ReadonlyArray<FighterView>): void {
		const now = new Set<Model>();
		for (const { model, down, carried } of fighters) {
			if (model === undefined || !down || carried) continue;
			now.add(model);
			if (!this.limp.has(model)) predict(model, Enum.PredictionMode.Off);
		}
		for (const model of this.limp) if (!now.has(model)) predict(model, Enum.PredictionMode.Automatic);
		this.limp.clear();
		for (const model of now) this.limp.add(model);
	}
}
