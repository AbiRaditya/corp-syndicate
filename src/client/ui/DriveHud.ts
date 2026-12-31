/** What a driver sees: pedals for thumbs, how fast and which way, and a way out when the car is stuck. */

import { BRASS, FIGURES, HEADING, isCompact } from "client/ui/family/theme";
import { openScreen } from "client/ui/curtain";
import { outline, pad, panel, plate, Plate, round, words } from "client/ui/plates";
import { DRIVE_CONTEXT, Pedal } from "shared/sim/driving";

const GuiService = game.GetService("GuiService");
const Players = game.GetService("Players");
const UserInputService = game.GetService("UserInputService");

/** Size, from the right and from the bottom, on a phone and on a tablet. */
type Spot = readonly [number, number, number];
const SPOTS: ReadonlyArray<readonly [Pedal, string, Spot, Spot]> = [
	["Gas", "GAS", [86, 14, 12], [118, 40, 40]],
	["Brake", "BRAKE", [70, 108, 12], [96, 172, 40]],
	["Hand", "HAND\nBRAKE", [62, 74, 104], [82, 130, 172]],
	["Horn", "HORN", [46, 14, 112], [60, 40, 186]],
	["Lights", "LIGHTS", [46, 14, 164], [60, 40, 256]],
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
	private readonly gui = new Instance("ScreenGui");
	private readonly pedals = new Map<Pedal, Plate>();
	private readonly gauge = panel(this.gui, "Speed", false);
	private readonly speed: TextLabel;
	private readonly gear: TextLabel;
	private readonly recover: Plate;
	private rolls = false;

	constructor() {
		this.gui.Name = "DriveHud";
		this.gui.ResetOnSpawn = false;
		this.gui.ScreenInsets = Enum.ScreenInsets.DeviceSafeInsets;
		this.gui.Enabled = false;
		for (const [pedal, text] of SPOTS) {
			const each = plate(this.gui, pedal, text, 14);
			each.button.AnchorPoint = new Vector2(1, 1);
			round(each.button, new UDim(0.5, 0));
			each.setMain(pedal === "Gas");
			this.pedals.set(pedal, each);
		}
		this.recover = plate(this.gui, "Recover", "", 17);
		this.recover.setMain(true);
		const { button } = this.recover;
		button.AnchorPoint = new Vector2(0.5, 0.5);
		button.Position = UDim2.fromScale(0.5, 0.3);
		button.Size = UDim2.fromOffset(250, 50);
		button.Visible = false;
		round(button, 4);

		this.gauge.Size = UDim2.fromOffset(150, 44);
		outline(this.gauge);
		pad(this.gauge, 12, 0);
		this.speed = words(this.gauge, "Number", 30, HEADING);
		this.speed.Size = UDim2.fromScale(0.45, 1);
		this.gear = words(this.gauge, "Gear", 14, FIGURES, BRASS);
		this.gear.Position = UDim2.fromScale(0.45, 0);
		this.gear.Size = UDim2.fromScale(0.55, 1);
		this.gear.TextXAlignment = Enum.TextXAlignment.Right;

		this.layout();
		this.gui.GetPropertyChangedSignal("AbsoluteSize").Connect(() => this.layout());
		UserInputService.GetPropertyChangedSignal("PreferredInput").Connect(() => this.layout());
		this.gui.Parent = Players.LocalPlayer.WaitForChild("PlayerGui");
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

	private isTouch(): boolean {
		return UserInputService.PreferredInput === Enum.PreferredInput.Touch;
	}

	private layout(): void {
		const [small, touch] = [isCompact(this.gui.AbsoluteSize), this.isTouch()];
		for (const [pedal, , phone, tablet] of SPOTS) {
			const { button } = this.pedals.get(pedal)!;
			const [size, right, bottom] = small ? phone : tablet;
			button.Size = UDim2.fromOffset(size, size);
			button.Position = new UDim2(1, -right, 1, -bottom);
			button.TextSize = pedal === "Horn" || pedal === "Lights" ? (small ? 11 : 14) : small ? 15 : 19;
			button.Visible = touch && !(this.rolls && pedal === "Gas");
		}
		// Where the health bar is on foot, so it covers nothing new.
		this.gauge.AnchorPoint = small ? new Vector2(0, 0) : new Vector2(0.5, 1);
		this.gauge.Position = small
			? UDim2.fromOffset(GuiService.TopbarInset.Min.X + 8, 78)
			: new UDim2(0.5, 0, 1, -14);
		this.recover.button.Text = touch ? "HOLD TO RECOVER" : "HOLD R TO RECOVER";
	}

	/** Undefined when nobody drives. */
	public show(reading: Reading | undefined): void {
		openScreen(this.gui, reading !== undefined);
		if (reading === undefined) return;
		const { speed, backing, parked, rolls, stuck, gear } = reading;
		const forward = gear !== undefined ? `GEAR ${gear}` : "FORWARD";
		if (rolls !== this.rolls) {
			this.rolls = rolls;
			this.layout();
		}
		this.speed.Text = tostring(math.floor(math.abs(speed) + 0.5));
		this.gear.Text = parked ? "BRAKE ON" : backing || speed < -0.5 ? "REVERSE" : rolls ? "ROLLING" : forward;
		// Without an engine there is a winch for that.
		this.recover.button.Visible = stuck && !rolls;
	}
}
