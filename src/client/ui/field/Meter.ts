/** A capsule that is as full as somebody is well. The same over their head, in the corner and on a page. */

import { IGNITION, MINT, NIGHT } from "client/ui/family/theme";
import { CAPSULE, outline, round } from "client/ui/plates";
import { move } from "client/ui/motion";

/** With less than this it is orange, and the number beside it says so, too. */
export const LOW = 0.3;

export class Meter {
	public readonly frame = new Instance("Frame");
	private readonly fill = new Instance("Frame");
	private share = -1;

	constructor(parent: Instance, name: string, edge: Color3, thickness = 1.5) {
		const { fill, frame } = this;
		frame.Name = name;
		frame.BackgroundColor3 = NIGHT;
		frame.BorderSizePixel = 0;
		round(frame, CAPSULE);
		outline(frame, edge, thickness);
		fill.Name = "Full";
		fill.BorderSizePixel = 0;
		fill.Position = UDim2.fromOffset(1, 1);
		round(fill, CAPSULE);
		fill.Parent = frame;
		frame.Parent = parent;
	}

	public show(share: number, color = MINT): void {
		this.fill.BackgroundColor3 = share <= LOW ? IGNITION : color;
		if (share === this.share) return;
		this.share = share;
		this.fill.Visible = share > 0;
		move(this.fill, "fill", { Size: new UDim2(math.clamp(share, 0, 1), -2, 1, -2) });
	}
}
