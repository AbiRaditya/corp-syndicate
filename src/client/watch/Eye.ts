/**
 * A painted eye that opens and fills as somebody gets surer: a slit at first,
 * then half open, and wide open with a red iris when they know. Strokes side by
 * side make the shape, so it is never about the color alone.
 */

import { BRASS, CREAM, HEADING, INK } from "client/ui/family/theme";
import { edged, round, words } from "client/ui/plates";
import { CURIOUS_AT, SEARCHING_AT } from "shared/watch/attention";
import { WatchState } from "shared/watch/events";

const STROKES = 15;
const WIDE = 46;
const TALL = 27;
const EDGE = 2.5;
const LEAST_OPEN = 0.16;
const IRIS = 16;
const SURE = Color3.fromRGB(226, 78, 58);
const WARY = Color3.fromRGB(236, 150, 70);
/** Over the eye, for whoever looks at nothing but the shape. */
const SIGNS: Record<WatchState, string> = { calm: "", curious: "?", searching: "?!", alarmed: "!", asleep: "" };

export class Eye {
	public readonly frame = new Instance("Frame");
	public readonly scale = new Instance("UIScale");
	private readonly backs = new Array<Frame>();
	private readonly whites = new Array<Frame>();
	private readonly iris = new Instance("Frame");
	private readonly pupil = new Instance("Frame");
	private readonly sign: TextLabel;
	private shown = -1;
	private state: WatchState | undefined;

	constructor(parent: Instance) {
		const { frame, iris, pupil, scale } = this;
		frame.Name = "Eye";
		frame.BackgroundTransparency = 1;
		frame.AnchorPoint = new Vector2(0.5, 0.5);
		frame.Position = UDim2.fromScale(0.5, 0.5);
		frame.Size = UDim2.fromOffset(WIDE, TALL);
		scale.Parent = frame;
		const across = WIDE / STROKES;
		for (const [list, color, order] of [
			[this.backs, INK, 1],
			[this.whites, CREAM, 2],
		] as const) {
			for (let i = 0; i < STROKES; i++) {
				const stroke = new Instance("Frame");
				stroke.AnchorPoint = new Vector2(0.5, 0.5);
				stroke.Position = new UDim2(0, (i + 0.5) * across, 0.5, 0);
				stroke.BackgroundColor3 = color;
				stroke.BorderSizePixel = 0;
				stroke.ZIndex = order;
				stroke.Parent = frame;
				list.push(stroke);
			}
		}
		for (const [part, color, order] of [
			[iris, INK, 3],
			[pupil, CREAM, 4],
		] as const) {
			part.AnchorPoint = new Vector2(0.5, 0.5);
			part.Position = UDim2.fromScale(0.5, 0.5);
			part.BackgroundColor3 = color;
			part.BorderSizePixel = 0;
			part.ZIndex = order;
			round(part, new UDim(0.5, 0));
			part.Parent = frame;
		}
		this.sign = words(frame, "Sign", 22, HEADING, BRASS);
		this.sign.AnchorPoint = new Vector2(0.5, 1);
		this.sign.Position = new UDim2(0.5, 0, 0, 2);
		this.sign.Size = UDim2.fromOffset(40, 24);
		this.sign.TextXAlignment = Enum.TextXAlignment.Center;
		edged(this.sign, 1.2);
		frame.Parent = parent;
	}

	/** Painted again only when something has changed. */
	public show(level: number, state: WatchState): void {
		if (state !== this.state) {
			this.state = state;
			this.sign.Text = SIGNS[state];
			this.sign.TextColor3 = state === "alarmed" ? SURE : BRASS;
			this.shown = -1;
		}
		if (math.abs(level - this.shown) < 0.01) return;
		this.shown = level;
		const color = level >= 1 ? SURE : level >= SEARCHING_AT ? WARY : BRASS;
		// It opens quickly at first: a third is half open already.
		const open = LEAST_OPEN + (1 - LEAST_OPEN) * math.min(1, level / SEARCHING_AT) ** 0.7;
		const across = WIDE / STROKES;
		for (let i = 0; i < STROKES; i++) {
			const off = ((i + 0.5) / STROKES) * 2 - 1;
			const height = (1 - off * off) * TALL * open;
			this.whites[i].Size = UDim2.fromOffset(across + 0.6, height);
			this.backs[i].Size = UDim2.fromOffset(
				across + (i === 0 || i === STROKES - 1 ? EDGE * 2 : 0.6),
				height + EDGE * 2,
			);
			this.whites[i].BackgroundColor3 = (i + 0.5) / STROKES <= level ? color : CREAM;
		}
		const size = math.min(IRIS, TALL * open * 0.92);
		this.iris.Size = UDim2.fromOffset(size, size);
		const point = level >= CURIOUS_AT ? size * 0.3 : 0;
		this.pupil.Size = UDim2.fromOffset(point, point);
	}

	/** Left and right, for somebody who is looking for you. */
	public lookAside(share: number): void {
		const at = UDim2.fromScale(0.5 + share * 0.16, 0.5);
		this.iris.Position = at;
		this.pupil.Position = at;
	}
}
