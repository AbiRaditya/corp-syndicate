/** On a night, small and out of the way: what is in the car so far, and the tricks that came along. */

import { BRASS, GAUGE, IVORY } from "client/ui/family/theme";
import { isTouch, Stage } from "client/ui/field/Stage";
import { TRICK_SIGNS } from "client/ui/night/signs";
import { strike } from "client/ui/motion";
import { capsule, icon, words } from "client/ui/plates";
import { dollars } from "shared/family/familyRules";
import { Night } from "shared/night/night";
import { MOST_TRICKS } from "shared/night/tricks";

const LARGE = { tall: 36, letters: 18, sign: 22, gap: 9 };
const PHONE = { tall: 28, letters: 14, sign: 16, gap: 6 };

export class Cargo {
	public readonly frame: Frame;
	private readonly cash: TextLabel;
	private readonly crates: TextLabel;
	private readonly signs: ReadonlyArray<Frame>;
	private readonly tricks: ReadonlyArray<Frame>;
	private night: Night | undefined;
	private said = "";

	constructor(private readonly stage: Stage) {
		this.frame = capsule(stage.frame, "Cargo");
		this.frame.Visible = false;
		this.signs = [icon(this.frame, "car", 22), icon(this.frame, "crate", 22, BRASS)];
		this.cash = words(this.frame, "Cash", 18, GAUGE);
		this.crates = words(this.frame, "Crates", 18, GAUGE);
		const tricks = new Array<Frame>();
		for (let index = 0; index < MOST_TRICKS; index++) tricks.push(icon(this.frame, "tick", 22, IVORY));
		this.tricks = tricks;
	}

	/** Undefined while nobody is out. */
	public show(night: Night | undefined): void {
		this.night = night;
		this.frame.Visible = night !== undefined;
		if (night === undefined) return;
		const { car, tricks } = night;
		const said = `${car.cash} ${car.crates} ${tricks.join(" ")}`;
		if (said === this.said) return;
		const fresh = this.said !== "";
		this.said = said;
		this.layout();
		if (fresh) strike(this.frame, 1.15);
	}

	public size(): Vector2 {
		return new Vector2(this.frame.Size.X.Offset, this.frame.Size.Y.Offset);
	}

	public layout(): void {
		const { crates, cash, frame, night, signs, stage, tricks } = this;
		if (night === undefined) return;
		const { gap, letters, sign, tall } = stage.small ? PHONE : LARGE;
		let x = tall / 2;
		const put = (part: GuiObject, wide: number, high: number) => {
			part.Position = new UDim2(0, x, 0.5, -high / 2);
			part.Size = UDim2.fromOffset(wide, high);
			x += wide + gap;
		};
		const redraw = (part: Frame, name: Parameters<typeof icon>[1], color: Color3) => {
			part.ClearAllChildren();
			icon(part, name, sign, color);
			put(part, sign, sign);
		};
		const write = (label: TextLabel, text: string) => {
			label.Text = text;
			label.TextSize = letters;
			put(label, math.ceil(text.size() * letters * 0.58), letters + 4);
		};
		redraw(signs[0], "car", IVORY);
		write(cash, dollars(night.car.cash));
		redraw(signs[1], "crate", BRASS);
		write(crates, `${night.car.crates}`);
		tricks.forEach((part, index) => {
			const id = night.tricks[index] as (typeof night.tricks)[number] | undefined;
			part.Visible = id !== undefined;
			if (id !== undefined) redraw(part, TRICK_SIGNS[id], BRASS);
		});
		frame.Size = UDim2.fromOffset(x - gap + tall / 2, tall);
	}
}

export function cargoPlace(stage: Stage, under: number): UDim2 {
	// Beside the dial on a phone, and under the crew anywhere else.
	return stage.small ? UDim2.fromOffset(204, 72) : UDim2.fromOffset(24, under + (isTouch() ? 60 : 50));
}
