/** The name of a job, as loud as anything gets here: a sun in a dial, rays, and slanted letters right across the picture. */

import { BRASS, IGNITION, isCompact, IVORY, MINT, NIGHT, PETROL, SHOUT, STRONG } from "client/ui/family/theme";
import { capitals } from "client/ui/letters";
import { move, strike } from "client/ui/motion";
import { capsule, CAPSULE, edged, fins, measured, outline, round, words } from "client/ui/plates";

const TextService = game.GetService("TextService");

const LEAN = -7;
/** How deep the letters are cut, and in how many steps. */
const DEPTH = 3;
const RAYS = [-74, -62, -50, -38, 38, 50, 62, 74];
const MARKS = 13;
/** Letters this tall, as a share of the screen, unless the name is too long for that. */
const TALL = 0.44;
const WIDE = 0.86;

export class TitleCard {
	private readonly card = new Instance("CanvasGroup");
	private readonly sky = new Instance("Frame");
	private readonly sun = new Instance("Frame");
	private readonly slant = new Instance("Frame");
	private readonly letters: ReadonlyArray<TextLabel>;
	private readonly place: Frame;
	private readonly where: TextLabel;
	private said = "";

	constructor(private readonly gui: ScreenGui) {
		const { card, sky, slant, sun } = this;
		card.Name = "TitleCard";
		card.BackgroundTransparency = 1;
		card.Size = UDim2.fromScale(1, 1);
		card.Visible = false;
		card.ZIndex = 5;
		sky.Name = "Sky";
		sky.BackgroundColor3 = PETROL;
		sky.BorderSizePixel = 0;
		sky.Size = UDim2.fromScale(1, 1);
		const falls = new Instance("UIGradient");
		falls.Rotation = 90;
		falls.Transparency = new NumberSequence([
			new NumberSequenceKeypoint(0, 0.04),
			new NumberSequenceKeypoint(0.5, 0.12),
			new NumberSequenceKeypoint(0.78, 0.7),
			new NumberSequenceKeypoint(1, 1),
		]);
		falls.Parent = sky;
		sky.Parent = card;
		this.buildSun(sun);
		sun.Parent = card;
		slant.Name = "Slant";
		slant.BackgroundTransparency = 1;
		slant.AnchorPoint = new Vector2(0.5, 0.5);
		slant.Rotation = LEAN;
		slant.ZIndex = 3;
		slant.Parent = card;
		const letters = new Array<TextLabel>();
		for (let step = DEPTH; step >= 0; step--) {
			const label = words(slant, step === 0 ? "Title" : `Depth${step}`, 80, SHOUT, step === 0 ? IVORY : IGNITION);
			label.TextXAlignment = Enum.TextXAlignment.Center;
			label.Size = UDim2.fromScale(1, 1);
			label.ZIndex = 10 - step;
			if (step === DEPTH || step === 0) edged(label, step === 0 ? 1.4 : 3.2);
			letters.push(label);
		}
		this.letters = letters;
		this.place = capsule(slant, "Place");
		this.place.AnchorPoint = new Vector2(0.5, 0);
		this.place.ZIndex = 11;
		fins(this.place, "left", 90);
		fins(this.place, "right", 90);
		this.where = words(this.place, "Where", 24, STRONG);
		this.where.TextXAlignment = Enum.TextXAlignment.Center;
		card.Parent = gui;
	}

	private buildSun(sun: Frame): void {
		sun.Name = "Sun";
		sun.BackgroundTransparency = 1;
		sun.AnchorPoint = new Vector2(0.5, 0.5);
		sun.Position = UDim2.fromScale(0.5, 0.56);
		sun.Size = UDim2.fromScale(0.94, 0.94);
		sun.ZIndex = 2;
		const shape = new Instance("UIAspectRatioConstraint");
		shape.Parent = sun;
		const spoke = (turn: number, from: number, long: number, wide: number, color: Color3) => {
			const holder = new Instance("Frame");
			holder.BackgroundTransparency = 1;
			holder.AnchorPoint = new Vector2(0.5, 0.5);
			holder.Position = UDim2.fromScale(0.5, 0.5);
			holder.Size = new UDim2(0, wide, 1, 0);
			holder.Rotation = turn;
			const line = new Instance("Frame");
			line.BackgroundColor3 = color;
			line.BorderSizePixel = 0;
			line.Position = UDim2.fromScale(0, from);
			line.Size = UDim2.fromScale(1, long);
			line.Parent = holder;
			holder.Parent = sun;
		};
		for (const turn of RAYS) spoke(turn, -0.5, 0.52, 3, BRASS);
		const disc = (size: number, color: Color3, edge: Color3, thick: number, solid: boolean) => {
			const ring = new Instance("Frame");
			ring.AnchorPoint = new Vector2(0.5, 0.5);
			ring.Position = UDim2.fromScale(0.5, 0.5);
			ring.Size = UDim2.fromScale(size, size);
			ring.BackgroundColor3 = color;
			ring.BackgroundTransparency = solid ? 0 : 1;
			ring.BorderSizePixel = 0;
			round(ring, CAPSULE);
			outline(ring, edge, thick);
			ring.Parent = sun;
		};
		disc(0.98, PETROL, BRASS, 3, true);
		disc(0.84, NIGHT, MINT, 20, true);
		for (let mark = 0; mark < MARKS; mark++) spoke(-90 + mark * 15, 0.01, mark % 3 === 0 ? 0.13 : 0.1, 4, PETROL);
		disc(0.7, IGNITION, BRASS, 3, true);
	}

	/** `shows` is 0 before and after, and 1 while it can be read. */
	public show(title: string, under: string, shows: number): void {
		const { card } = this;
		const said = `${title}|${under}`;
		if (!card.Visible || said !== this.said) {
			this.said = said;
			card.Visible = true;
			this.layout(title, under);
			this.enter();
		}
		// It lands at once. Only its way out is soft.
		card.GroupTransparency = 1 - math.clamp(shows * 1.6, 0, 1);
	}

	public hide(): void {
		this.card.Visible = false;
		this.said = "";
	}

	private layout(title: string, under: string): void {
		const { X: wide, Y: tall } = this.gui.AbsoluteSize;
		const small = isCompact(this.gui.AbsoluteSize);
		const text = capitals(title);
		const asked = new Instance("GetTextBoundsParams");
		asked.Text = text;
		asked.Font = SHOUT;
		asked.Size = 100;
		asked.Width = 100000;
		const [known, bounds] = pcall(() => TextService.GetTextBoundsAsync(asked));
		const across = known ? bounds.X : text.size() * 52;
		const size = math.floor(math.min(tall * TALL, ((wide * WIDE) / math.max(1, across)) * 100));
		const { place, slant, where } = this;
		slant.Size = UDim2.fromOffset(wide, size);
		slant.Position = UDim2.fromScale(0.5, 0.5);
		const step = math.max(2, math.floor(size / 26));
		this.letters.forEach((label, index) => {
			const deep = DEPTH - index;
			label.Text = text;
			label.TextSize = size;
			label.Position = UDim2.fromOffset(deep * step, deep * step);
		});
		where.Text = capitals(under);
		where.TextSize = small ? 17 : 28;
		place.Visible = under !== "";
		const { X, Y } = measured(where, 900);
		where.Size = UDim2.fromScale(1, 1);
		place.Size = UDim2.fromOffset(X + (small ? 40 : 64), Y + (small ? 10 : 16));
		place.Position = new UDim2(0.5, 0, 1, step * DEPTH + (small ? 2 : 8));
	}

	private enter(): void {
		const { slant, sun } = this;
		strike(sun, 0.55);
		slant.Position = UDim2.fromScale(-0.2, 0.56);
		move(slant, "hit", { Position: UDim2.fromScale(0.5, 0.5) });
	}
}
