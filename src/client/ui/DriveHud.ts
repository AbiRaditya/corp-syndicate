/** What a driver sees: how fast and which way, pedals for thumbs, and a way out when the car is stuck. */

import { BRASS, GAUGE, IVORY, STRONG } from "client/ui/family/theme";
import { openScreen } from "client/ui/curtain";
import { isTouch, Stage } from "client/ui/field/Stage";
import { BESIDE_DIAL, besideHealth } from "client/ui/field/Vitals";
import { capsule, plate, Plate, words } from "client/ui/plates";
import { DRIVE_CONTEXT, Pedal } from "shared/sim/driving";

const Players = game.GetService("Players");

/** Size, from the right and from the bottom, on a phone and on a tablet. */
type Spot = readonly [number, number, number];
const SPOTS: ReadonlyArray<readonly [Pedal, string, Spot, Spot]> = [
	["Gas", "Gas", [84, 14, 12], [118, 40, 40]],
	["Brake", "Brake", [70, 108, 12], [96, 172, 40]],
	["Hand", "Hand\nbrake", [64, 76, 104], [82, 130, 172]],
	["Horn", "Horn", [48, 14, 106], [60, 40, 186]],
	["Lights", "Lights", [48, 14, 162], [60, 40, 256]],
];
export interface Reading {
	readonly speed: number;
	readonly backing: boolean;
	readonly parked: boolean;
	/** Without an engine there is no gas, and nothing to back up with. */
	readonly rolls: boolean;
	readonly stuck: boolean;
	/** Undefined for anything without gears. */
	readonly gear: number | undefined;
}

export class DriveHud {
	private readonly stage = new Stage("DriveHud", -1);
	private readonly pedals = new Map<Pedal, Plate>();
	/** Beside health, where the weapon is on foot. */
	private readonly plate = capsule(this.stage.frame, "Speed", false, 16);
	private readonly number = words(this.plate, "Number", 34, GAUGE, IVORY);
	private readonly line = words(this.plate, "Gear", 15, STRONG, BRASS);
	private readonly recover: Plate;
	private rolls = false;

	constructor() {
		const { stage } = this;
		stage.gui.Enabled = false;
		for (const [pedal, text] of SPOTS) {
			const each = plate(stage.frame, pedal, text, 14);
			each.button.AnchorPoint = new Vector2(1, 1);
			each.setMain(pedal === "Gas");
			this.pedals.set(pedal, each);
		}
		this.recover = plate(stage.frame, "Recover", "", 18);
		this.recover.setMain(true);
		const { button } = this.recover;
		button.AnchorPoint = new Vector2(0.5, 0.5);
		button.Position = UDim2.fromScale(0.5, 0.36);
		button.Size = UDim2.fromOffset(250, 50);
		button.Visible = false;
		stage.onLayout(() => this.layout());
		task.spawn(() => this.connect());
	}

	/** The server made the pedals. A thumb on the screen presses the same ones as the keys. */
	private connect(): void {
		const context = Players.LocalPlayer.WaitForChild(DRIVE_CONTEXT);
		const press = (pedal: Pedal, button: GuiButton) => {
			const binding = new Instance("InputBinding");
			binding.UIButton = button;
			binding.Parent = context.WaitForChild(pedal);
		};
		for (const [pedal, { button }] of this.pedals) press(pedal, button);
		press("Recover", this.recover.button);
	}

	private layout(): void {
		const { small } = this.stage;
		const touch = isTouch();
		for (const [pedal, , phone, tablet] of SPOTS) {
			const { button } = this.pedals.get(pedal)!;
			const [size, right, bottom] = small ? phone : tablet;
			button.Size = UDim2.fromOffset(size, size);
			button.Position = new UDim2(1, -right, 1, -bottom);
			button.TextSize = pedal === "Horn" || pedal === "Lights" ? (small ? 12 : 15) : small ? 15 : 20;
			button.Visible = touch && !(this.rolls && pedal === "Gas");
		}
		const { line, number, plate: holder } = this;
		const { at, size } = besideHealth(this.stage);
		holder.Position = at;
		holder.Size = size;
		const left = BESIDE_DIAL;
		number.TextXAlignment = Enum.TextXAlignment.Center;
		number.RichText = true;
		number.TextSize = small ? 32 : 54;
		number.Position = UDim2.fromOffset(left, 0);
		number.Size = new UDim2(1, -left, 1, 0);
		line.TextXAlignment = Enum.TextXAlignment.Center;
		line.TextSize = small ? 12 : 15;
		line.Position = new UDim2(0, left, 1, small ? -15 : -22);
		line.Size = new UDim2(1, -left, 0, small ? 13 : 18);
		this.recover.button.Text = touch ? "Hold to get free" : "Hold R to get free";
	}

	/** Undefined when nobody drives. */
	public show(reading: Reading | undefined): void {
		openScreen(this.stage.gui, reading !== undefined);
		if (reading === undefined) return;
		const { speed, backing, parked, rolls, stuck, gear } = reading;
		if (rolls !== this.rolls) {
			this.rolls = rolls;
			this.layout();
		}
		const { line, number } = this;
		number.Text = `${math.floor(math.abs(speed) + 0.5)}<font size="${this.stage.small ? 14 : 22}"> MPH</font>`;
		// Going forward is what cars do. Only what is different has to be said.
		const forward = gear !== undefined ? `Gear ${gear}` : "";
		line.Text = parked ? "Brake on" : backing || speed < -0.5 ? "Reverse" : rolls ? "Rolling" : forward;
		number.Position = UDim2.fromOffset(BESIDE_DIAL, line.Text !== "" ? (this.stage.small ? -5 : -8) : 0);
		// Without an engine there is a winch for that.
		this.recover.button.Visible = stuck && !rolls;
	}
}
