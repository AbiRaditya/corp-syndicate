/** The moments that should be felt: one word across the picture on a slanted band, and one line about it. */

import { BRASS, IGNITION, isCompact, IVORY, NIGHT, PETROL, SHOUT, STRONG } from "client/ui/family/theme";
import { capitals } from "client/ui/letters";
import { move } from "client/ui/motion";
import { edged, outline, words } from "client/ui/plates";

const LEAN = -5;
const SECONDS = 1.5;
/** Above the middle, so nobody's hands or face are behind it. */
const HEIGHT = 0.24;

export class Shout {
	private readonly holder = new Instance("Frame");
	private readonly band = new Instance("Frame");
	private readonly under = new Instance("Frame");
	private readonly word: TextLabel;
	private readonly because: TextLabel;
	private said = 0;

	constructor(private readonly gui: ScreenGui) {
		const { band, holder, under } = this;
		holder.Name = "Shout";
		holder.BackgroundTransparency = 1;
		holder.AnchorPoint = new Vector2(0.5, 0.5);
		holder.Position = UDim2.fromScale(0.5, HEIGHT);
		holder.Rotation = LEAN;
		holder.Visible = false;
		for (const [part, color, order] of [
			[under, BRASS, 1],
			[band, IGNITION, 2],
		] as const) {
			part.AnchorPoint = new Vector2(0.5, 0.5);
			part.Position = UDim2.fromScale(0.5, 0.5);
			part.BackgroundColor3 = color;
			part.BorderSizePixel = 0;
			part.ZIndex = order;
			part.Parent = holder;
		}
		outline(under, NIGHT, 2);
		this.word = words(band, "Word", 60, SHOUT, IVORY);
		this.word.Size = UDim2.fromScale(1, 1);
		this.word.ZIndex = 3;
		this.word.TextXAlignment = Enum.TextXAlignment.Center;
		edged(this.word, 1.6);
		this.because = words(holder, "Why", 20, STRONG, IVORY);
		this.because.AnchorPoint = new Vector2(0.5, 0);
		this.because.Position = new UDim2(0.5, 0, 1, 8);
		this.because.AutomaticSize = Enum.AutomaticSize.X;
		this.because.BackgroundTransparency = 0;
		this.because.BackgroundColor3 = PETROL;
		this.because.BorderSizePixel = 0;
		this.because.ZIndex = 2;
		const room = new Instance("UIPadding");
		room.PaddingLeft = new UDim(0, 14);
		room.PaddingRight = new UDim(0, 14);
		room.Parent = this.because;
		holder.Parent = gui;
	}

	public say(word: string, because: string): void {
		const { band, holder, under } = this;
		const small = isCompact(this.gui.AbsoluteSize);
		const size = small ? 46 : 74;
		const tall = math.floor(size * 1.12);
		const wide = math.max(size * 4.4, word.size() * size * 0.62 + 60);
		this.word.Text = capitals(word);
		this.word.TextSize = size;
		this.because.Text = because;
		this.because.Visible = because !== "";
		this.because.TextSize = small ? 15 : 20;
		this.because.Size = UDim2.fromOffset(0, small ? 24 : 32);
		holder.Size = UDim2.fromOffset(wide, tall);
		// Two bands from two sides, a moment apart.
		under.Size = UDim2.fromOffset(0, tall + 10);
		band.Size = UDim2.fromOffset(0, tall);
		under.Position = new UDim2(0.5, 8, 0.5, 5);
		holder.Visible = true;
		const mine = ++this.said;
		move(under, "hit", { Size: UDim2.fromOffset(wide + 46, tall + 10) });
		task.delay(0.04, () => mine === this.said && move(band, "hit", { Size: UDim2.fromOffset(wide, tall) }));
		task.delay(SECONDS, () => {
			if (mine !== this.said) return;
			move(band, "switch", { Size: UDim2.fromOffset(0, tall) });
			move(under, "switch", { Size: UDim2.fromOffset(0, tall + 10) });
			this.because.Visible = false;
			task.delay(0.13, () => {
				if (mine === this.said) holder.Visible = false;
			});
		});
	}
}
