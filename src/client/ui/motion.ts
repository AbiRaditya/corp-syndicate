/** Things on paper move the way paper does: quickly, once, and not at all for anyone who asked for calm. */

import { isCalm } from "client/combat/comfort";

const RunService = game.GetService("RunService");
const TweenService = game.GetService("TweenService");

const DROP = new TweenInfo(0.16, Enum.EasingStyle.Quart, Enum.EasingDirection.Out);
const PENCIL_SECONDS = 0.18;
const PRESS = new TweenInfo(0.05, Enum.EasingStyle.Quad, Enum.EasingDirection.Out, 0, true);

/** Laid on the table: comes down a little way and lies still. */
export function lay(what: GuiObject, from = new Vector2(0, 16), turned = 0): void {
	if (isCalm()) return;
	const { Position: place, Rotation: turn } = what;
	what.Position = place.add(UDim2.fromOffset(from.X, from.Y));
	what.Rotation = turn + turned;
	TweenService.Create(what, DROP, { Position: place, Rotation: turn }).Play();
}

/** Turned over, around its middle. */
export function turnOver(what: GuiObject): void {
	if (isCalm()) return;
	const { Size: size } = what;
	what.Size = new UDim2(0, 0, size.Y.Scale, size.Y.Offset);
	TweenService.Create(what, DROP, { Size: size }).Play();
}

/** A stamp comes down, and up again. */
export function stamp(what: GuiObject): void {
	if (isCalm()) return;
	const scale = (what.FindFirstChild("Stamp") as UIScale | undefined) ?? new Instance("UIScale");
	scale.Name = "Stamp";
	scale.Parent = what;
	scale.Scale = 1;
	TweenService.Create(scale, PRESS, { Scale: 0.95 }).Play();
}

/** Draw a line point by point, as a hand would. Points are shares of whatever it lies on. Returns how to stop early. */
export function drawn(line: Path2D, points: ReadonlyArray<Vector2>): () => void {
	const all = points.map((point) => new Path2DControlPoint(UDim2.fromScale(point.X, point.Y)));
	if (isCalm()) {
		line.SetControlPoints(all);
		return () => {};
	}
	const began = os.clock();
	const step = RunService.RenderStepped.Connect(() => {
		const share = math.min(1, (os.clock() - began) / PENCIL_SECONDS);
		const shown = math.max(2, math.ceil(all.size() * share));
		line.SetControlPoints(all.filter((_, index) => index < shown));
		if (share >= 1) step.Disconnect();
	});
	return () => step.Disconnect();
}
