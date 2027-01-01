/**
 * How sure somebody on watch is: a question mark with a dial of three strokes over it, which light one after the other,
 * and an exclamation mark when they know. The strokes and the sign say it, the color only says it louder.
 */

import { ALERT, BRASS, IVORY, NIGHT, PETROL } from "client/ui/family/theme";
import { icon, outline, round, showIcon } from "client/ui/plates";
import { WatchState } from "shared/watch/events";

const SIZE = 30;
const STROKES = 3;
/** Degrees between two strokes, and how far out they are. */
const APART = 38;
const OUT = 32;

export class Doubt {
	public readonly frame = new Instance("Frame");
	public readonly scale = new Instance("UIScale");
	private readonly strokes = new Array<Frame>();
	private readonly back: Frame;
	private readonly front: Frame;
	private lit = -1;
	private state: WatchState | undefined;

	constructor(parent: Instance) {
		const { frame, scale } = this;
		frame.Name = "Doubt";
		frame.AnchorPoint = new Vector2(0.5, 0.5);
		frame.Size = UDim2.fromOffset(SIZE, SIZE);
		frame.BackgroundTransparency = 1;
		scale.Parent = frame;
		for (let index = 0; index < STROKES; index++) {
			const turn = math.rad((index - 1) * APART);
			const stroke = new Instance("Frame");
			stroke.Name = `Stroke${index + 1}`;
			stroke.AnchorPoint = new Vector2(0.5, 0.5);
			stroke.Position = new UDim2(0.5, math.sin(turn) * OUT, 0.5, -math.cos(turn) * OUT);
			stroke.Rotation = math.deg(turn);
			stroke.BorderSizePixel = 0;
			round(stroke, 2);
			outline(stroke, NIGHT, 1.5);
			stroke.Parent = frame;
			this.strokes.push(stroke);
		}
		// Twice, a little larger and dark behind, so it can be read against any wall.
		this.back = icon(frame, "question", SIZE + 7, NIGHT, NIGHT);
		this.front = icon(frame, "question", SIZE, IVORY, NIGHT);
		for (const [part, order] of [
			[this.back, 1],
			[this.front, 2],
		] as const) {
			part.AnchorPoint = new Vector2(0.5, 0.5);
			part.Position = UDim2.fromScale(0.5, 0.5);
			part.ZIndex = order;
		}
		frame.Parent = parent;
	}

	/** Painted again only when a stroke lights or goes out. */
	public show(level: number, state: WatchState): void {
		const sure = state === "alarmed" || level >= 1;
		const lit = sure ? STROKES : math.clamp(math.floor(level * STROKES + 0.02), 0, STROKES);
		if (lit === this.lit && state === this.state) return;
		this.lit = lit;
		this.state = state;
		const name = sure ? "alarm" : "question";
		showIcon(this.back, name, NIGHT, NIGHT);
		this.front.SetAttribute("Sign", undefined);
		showIcon(this.front, name, sure ? ALERT : lit > 0 ? BRASS : IVORY, NIGHT);
		this.strokes.forEach((stroke, index) => {
			const on = index < lit;
			stroke.Size = on ? UDim2.fromOffset(8, 15) : UDim2.fromOffset(5, 10);
			stroke.BackgroundColor3 = on ? (lit === STROKES ? ALERT : BRASS) : PETROL;
		});
	}

	/** Left and right, for somebody who is looking for you. */
	public lookAside(share: number): void {
		for (const part of [this.back, this.front]) part.Rotation = share * 14;
	}
}
