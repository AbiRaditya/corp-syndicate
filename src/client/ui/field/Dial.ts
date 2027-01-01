/** Half a dial: a scale that stands still, the part of it that is lit, and a pointer on a spring. */

import { isCalm } from "client/combat/comfort";
import { BRASS, EMBER, IVORY, NIGHT, PETROL, RIM, TRACK } from "client/ui/family/theme";
import { CAPSULE, outline, round } from "client/ui/plates";
import { Spring, swing } from "shared/ui/spring";

const MARKS = 11;
/** How far past the end of the scale the pointer may swing, as a share of it. */
const PAST = 0.03;
/** Hidden from the middle on, which cuts a ring in two along any line through its center. */
const HALF = new NumberSequence([
	new NumberSequenceKeypoint(0, 0),
	new NumberSequenceKeypoint(0.5, 0),
	new NumberSequenceKeypoint(0.501, 1),
	new NumberSequenceKeypoint(1, 1),
]);

/** Degrees from straight up, for a share of the scale. */
function turnFor(share: number): number {
	return share * 180 - 90;
}

export class Dial {
	/** As wide as the scale, and half as tall. */
	public readonly frame = new Instance("Frame");
	private readonly rings = new Instance("Frame");
	private readonly needle = new Instance("Frame");
	private readonly lit: { stroke: UIStroke; cut: UIGradient };
	private readonly spring: Spring = { at: 0, speed: 0 };
	private to = 0;
	private swings = true;

	/** `low` is the share of the scale that is trouble. */
	constructor(
		parent: Instance,
		private readonly across: number,
		private readonly thick: number,
		low: number,
	) {
		const { frame, needle, rings } = this;
		frame.Name = "Dial";
		frame.BackgroundTransparency = 1;
		frame.Size = UDim2.fromOffset(across, across / 2);
		frame.Parent = parent;
		rings.Name = "Rings";
		rings.BackgroundTransparency = 1;
		rings.Size = UDim2.fromScale(1, 1);
		rings.ClipsDescendants = true;
		rings.Parent = frame;
		this.ring(TRACK);
		this.ring(EMBER).cut.Rotation = turnFor(low);
		this.lit = this.ring(IVORY);
		for (let mark = 0; mark < MARKS; mark++) {
			const ends = mark === 0 || mark === MARKS - 1;
			if (!ends) this.spoke("Mark", turnFor(mark / (MARKS - 1)), 2, thick + 1, NIGHT, 0);
		}
		needle.Name = "Pointer";
		needle.BackgroundTransparency = 1;
		needle.AnchorPoint = new Vector2(0.5, 0.5);
		needle.Position = UDim2.fromScale(0.5, 1);
		needle.Size = UDim2.fromOffset(4, across + 6);
		needle.ZIndex = 4;
		const tip = new Instance("Frame");
		tip.BackgroundColor3 = IVORY;
		tip.BorderSizePixel = 0;
		tip.Size = new UDim2(1, 0, 0, thick + math.floor(across * 0.09));
		tip.ZIndex = 4;
		round(tip, 2);
		outline(tip, NIGHT, 1.5);
		tip.Parent = needle;
		needle.Parent = frame;
		this.turn(0);
	}

	private ring(color: Color3): { stroke: UIStroke; cut: UIGradient } {
		const { across, thick, rings } = this;
		const ring = new Instance("Frame");
		ring.Name = "Ring";
		ring.BackgroundTransparency = 1;
		ring.Position = UDim2.fromOffset(thick, thick);
		ring.Size = UDim2.fromOffset(across - thick * 2, across - thick * 2);
		round(ring, CAPSULE);
		const stroke = outline(ring, color, thick);
		const cut = new Instance("UIGradient");
		cut.Transparency = HALF;
		cut.Rotation = turnFor(1);
		cut.Parent = stroke;
		ring.Parent = rings;
		return { stroke, cut };
	}

	private spoke(name: string, turn: number, wide: number, tall: number, color: Color3, from: number): void {
		const holder = new Instance("Frame");
		holder.Name = name;
		holder.BackgroundTransparency = 1;
		holder.AnchorPoint = new Vector2(0.5, 0.5);
		holder.Position = UDim2.fromScale(0.5, 1);
		holder.Size = UDim2.fromOffset(wide, this.across);
		holder.Rotation = turn;
		holder.ZIndex = 3;
		const line = new Instance("Frame");
		line.BackgroundColor3 = color;
		line.BorderSizePixel = 0;
		line.Position = UDim2.fromOffset(0, from);
		line.Size = new UDim2(1, 0, 0, tall);
		line.ZIndex = 3;
		line.Parent = holder;
		holder.Parent = this.frame;
	}

	private turn(share: number): void {
		this.needle.Rotation = turnFor(math.clamp(share, -PAST, 1 + PAST));
	}

	/** The scale is right at once. Only the pointer takes its time. */
	public show(share: number, color: Color3): void {
		const to = math.clamp(share, 0, 1);
		this.lit.stroke.Color = color;
		if (to === this.to && !this.swings) return;
		this.to = to;
		this.lit.cut.Rotation = turnFor(to);
		this.swings = true;
	}

	/** Every frame. Does nothing while the pointer rests. */
	public step(dt: number): void {
		if (!this.swings) return;
		if (isCalm()) {
			this.spring.at = this.to;
			this.spring.speed = 0;
			this.swings = false;
		} else this.swings = swing(this.spring, this.to, dt);
		this.turn(this.spring.at);
	}
}

/** What a dial sits in: round at the top, and cut off flat below it. */
export function housing(parent: Instance, name: string, wide: number, tall: number): Frame {
	const frame = new Instance("Frame");
	frame.Name = name;
	frame.BackgroundColor3 = PETROL;
	frame.BackgroundTransparency = 0.06;
	frame.BorderSizePixel = 0;
	frame.Size = UDim2.fromOffset(wide, tall);
	const corner = new Instance("UICorner");
	corner.TopLeftRadius = new UDim(0, wide / 2);
	corner.TopRightRadius = new UDim(0, wide / 2);
	corner.BottomLeftRadius = new UDim(0, 14);
	corner.BottomRightRadius = new UDim(0, 14);
	corner.Parent = frame;
	outline(frame, BRASS, RIM);
	frame.Parent = parent;
	return frame;
}
