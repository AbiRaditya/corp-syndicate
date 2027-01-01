/** Gets you down in time: one big plate that counts a low bridge in, and is the button as well. */

import { HEADING, INK, isCompact, RED, STRONG } from "client/ui/family/theme";
import { openScreen } from "client/ui/curtain";
import { edged, outline, round, words } from "client/ui/plates";
import { DUCK, TRAIN_CONTEXT } from "shared/train/marks";

const Players = game.GetService("Players");
const UserInputService = game.GetService("UserInputService");

const SAFE = Color3.fromRGB(44, 78, 54);

export class TrainHud {
	private readonly gui = new Instance("ScreenGui");
	private readonly button = new Instance("TextButton");
	private readonly word: TextLabel;
	private readonly key: TextLabel;
	private readonly arrows: ReadonlyArray<TextLabel>;
	private readonly fill = new Instance("Frame");
	private bound: Instance | undefined;

	constructor() {
		const { gui, button, fill } = this;
		gui.Name = "TrainHud";
		gui.ResetOnSpawn = false;
		gui.ScreenInsets = Enum.ScreenInsets.DeviceSafeInsets;
		gui.Enabled = false;
		button.Name = "Down";
		button.AnchorPoint = new Vector2(0.5, 0.5);
		button.AutoButtonColor = false;
		button.BackgroundColor3 = INK;
		button.BackgroundTransparency = 0.15;
		button.BorderSizePixel = 0;
		button.Text = "";
		button.Parent = gui;
		round(button, 10);
		outline(button).Transparency = 0.3;
		fill.Name = "Fill";
		fill.BorderSizePixel = 0;
		fill.BackgroundColor3 = RED;
		fill.Parent = button;
		round(fill, 10);
		this.word = words(button, "Word", 24, HEADING);
		this.word.Size = UDim2.fromScale(1, 0.62);
		this.word.Position = UDim2.fromScale(0, 0.06);
		this.word.TextXAlignment = Enum.TextXAlignment.Center;
		this.word.ZIndex = 3;
		edged(this.word);
		this.key = words(button, "Key", 14, STRONG);
		this.key.Size = UDim2.fromScale(1, 0.3);
		this.key.Position = UDim2.fromScale(0, 0.64);
		this.key.TextXAlignment = Enum.TextXAlignment.Center;
		this.key.ZIndex = 3;
		edged(this.key);
		this.arrows = [0.09, 0.91].map((x) => {
			const arrow = words(button, "Arrow", 24, HEADING);
			arrow.Text = "\u25BC";
			arrow.AnchorPoint = new Vector2(0.5, 0.5);
			arrow.Size = UDim2.fromOffset(28, 28);
			arrow.Position = UDim2.fromScale(x, 0.5);
			arrow.TextXAlignment = Enum.TextXAlignment.Center;
			arrow.ZIndex = 3;
			return arrow;
		});
		this.layout();
		gui.GetPropertyChangedSignal("AbsoluteSize").Connect(() => this.layout());
		gui.Parent = Players.LocalPlayer.WaitForChild("PlayerGui");
	}

	private layout(): void {
		const small = isCompact(this.gui.AbsoluteSize);
		this.button.Size = small ? UDim2.fromOffset(196, 62) : UDim2.fromOffset(280, 84);
		// Within reach of the right thumb, above the buttons for fighting.
		this.button.Position = small ? new UDim2(1, -150, 0.36, 0) : UDim2.fromScale(0.5, 0.24);
		this.word.TextSize = small ? 21 : 28;
	}

	/** The server made the action, and it may be a new one on every ride. */
	private bind(): void {
		const context = Players.LocalPlayer.FindFirstChild(TRAIN_CONTEXT);
		if (context === this.bound) return;
		this.bound = context;
		const action = context?.FindFirstChild(DUCK);
		if (action === undefined) return;
		const binding = new Instance("InputBinding");
		binding.UIButton = this.button;
		binding.Parent = action;
	}

	/** Seconds until the next low bridge, out of how many it is foretold. Undefined when there is none, or nobody up there. */
	public show(seconds: number | undefined, of: number, flat: boolean): void {
		openScreen(this.gui, seconds !== undefined);
		if (seconds === undefined) return;
		this.bind();
		const soon = seconds < 1.4;
		const share = math.clamp(1 - seconds / of, 0, 1);
		this.fill.Size = UDim2.fromScale(share, 1);
		this.fill.BackgroundColor3 = flat ? SAFE : RED;
		this.fill.BackgroundTransparency = soon || flat ? 0 : 0.35;
		const touch = UserInputService.PreferredInput === Enum.PreferredInput.Touch;
		this.word.Text = flat ? "Stay down!" : soon ? "GET DOWN!" : "Low bridge!";
		this.key.Text = flat ? "" : touch ? "Tap here" : "Ctrl";
		const jumps = soon && !flat ? math.abs(math.sin(os.clock() * 16)) * 0.16 : 0;
		for (const arrow of this.arrows) {
			arrow.Visible = !flat;
			arrow.Position = UDim2.fromScale(arrow.Position.X.Scale, 0.42 + jumps);
		}
	}
}
