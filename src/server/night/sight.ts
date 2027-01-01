/** The patrol plan: every few seconds you know where everybody walks, whatever is in between. Until it gets loud. */

import { Watch } from "server/watch/Watch";

const SHOWS = 4;
const AGAIN = 9;
const INK = Color3.fromRGB(246, 191, 85);

export class PatrolPlan {
	private readonly marks = new Map<Model, Highlight>();
	private from = os.clock() + 1;

	constructor(private readonly watch: Watch) {}

	public step(): void {
		const since = os.clock() - this.from;
		if (since < 0) return;
		const shows = since % AGAIN < SHOWS && !this.watch.isLoud();
		for (const guard of this.watch.guards) {
			const model = guard.body()?.model;
			if (model === undefined) continue;
			let mark = this.marks.get(model);
			if (mark === undefined) {
				mark = new Instance("Highlight");
				mark.Name = "PatrolPlan";
				mark.FillColor = INK;
				mark.OutlineColor = INK;
				mark.FillTransparency = 0.65;
				mark.DepthMode = Enum.HighlightDepthMode.AlwaysOnTop;
				mark.Parent = model;
				this.marks.set(model, mark);
			}
			const sees = shows && guard.isAwake();
			if (mark.Enabled !== sees) mark.Enabled = sees;
		}
	}
}
