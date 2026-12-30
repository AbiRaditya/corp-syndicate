/** What is on screen at the pool table: the score, how hard you hit, and a way out. */

import { HEADING, BODY, BRASS, CORAL, CREAM, FADED, STRONG } from "client/ui/family/theme";
import { openScreen } from "client/ui/curtain";
import { pad, panel, plate, round, words } from "client/ui/plates";
import { PoolView } from "shared/family/pool/view";

const GuiService = game.GetService("GuiService");
const Players = game.GetService("Players");
const UserInputService = game.GetService("UserInputService");
const RED = Color3.fromRGB(196, 74, 62);
const GOLD = Color3.fromRGB(226, 176, 84);
const DARK = Color3.fromRGB(20, 18, 20);
const MOST = 4;

interface Side {
	readonly name: TextLabel;
	readonly dots: ReadonlyArray<Frame>;
	readonly frame: Frame;
	readonly stroke: UIStroke;
}

export class PoolHud {
	private readonly gui = new Instance("ScreenGui");
	private readonly score = panel(this.gui, "Score", false);
	/** What just happened, and who you are up against. */
	private readonly talk = panel(this.gui, "Talk", false);
	private readonly note = words(this.talk, "Note", 18, STRONG);
	private readonly plays = words(this.talk, "Plays", 15, BODY, FADED);
	private readonly mine = this.side("You", RED, 0);
	private readonly theirs = this.side("Them", GOLD, 1);
	private readonly shootPlate = plate(this.gui, "Shoot", "HOLD TO SHOOT", 20);
	private readonly otherPlate = plate(this.gui, "Other", "", 20);
	private readonly meter = panel(this.gui, "Power", false);
	private readonly fill = new Instance("Frame");
	/** Held down to hit harder, and let go to shoot. */
	public readonly shoot = this.shootPlate.button;
	/** Wake them up, or play again. */
	public readonly other = this.otherPlate.button;
	public readonly leave = plate(this.gui, "Leave", "LEAVE THE TABLE", 15).button;

	constructor() {
		this.gui.Name = "Pool";
		this.gui.ResetOnSpawn = false;
		this.gui.DisplayOrder = 4;
		this.gui.Enabled = false;
		this.score.AnchorPoint = new Vector2(0.5, 0);
		for (const label of [this.note, this.plays]) {
			label.AnchorPoint = new Vector2(0.5, 0);
			label.TextXAlignment = Enum.TextXAlignment.Center;
			label.TextTruncate = Enum.TextTruncate.AtEnd;
		}
		this.shootPlate.setMain(true);
		this.otherPlate.setMain(true);
		this.fill.Name = "Fill";
		this.fill.AnchorPoint = new Vector2(0, 1);
		this.fill.Position = UDim2.fromScale(0, 1);
		this.fill.BorderSizePixel = 0;
		this.fill.Parent = this.meter;
		round(this.fill, 4);
		this.layout();
		this.gui.GetPropertyChangedSignal("AbsoluteSize").Connect(() => this.layout());
		GuiService.GetPropertyChangedSignal("TopbarInset").Connect(() => this.layout());
		this.gui.Parent = Players.LocalPlayer.WaitForChild("PlayerGui");
	}

	private side(name: string, color: Color3, index: number): Side {
		const frame = new Instance("Frame");
		frame.Name = name;
		frame.Size = new UDim2(0.5, -8, 1, -8);
		frame.Position = new UDim2(index * 0.5, 4, 0, 4);
		frame.BackgroundColor3 = DARK;
		frame.BackgroundTransparency = 0.5;
		frame.BorderSizePixel = 0;
		frame.Parent = this.score;
		round(frame, 4);
		pad(frame, 8, 3);
		const stroke = new Instance("UIStroke");
		stroke.Color = BRASS;
		stroke.Thickness = 2;
		stroke.Parent = frame;
		const label = words(frame, "Name", 17, HEADING, CREAM);
		label.Size = new UDim2(1, -MOST * 17, 1, 0);
		label.TextTruncate = Enum.TextTruncate.AtEnd;
		label.Text = name;
		const dots = new Array<Frame>();
		for (let i = 0; i < MOST; i++) {
			const dot = new Instance("Frame");
			dot.Name = `Ball${i + 1}`;
			dot.AnchorPoint = new Vector2(1, 0.5);
			dot.Position = new UDim2(1, -(MOST - 1 - i) * 17, 0.5, 0);
			dot.Size = UDim2.fromOffset(13, 13);
			dot.BackgroundColor3 = i === MOST - 1 ? Color3.fromRGB(60, 56, 60) : color;
			dot.BorderSizePixel = 0;
			dot.Parent = frame;
			round(dot, new UDim(0.5, 0));
			dots.push(dot);
		}
		return { frame, name: label, dots, stroke };
	}

	private layout(): void {
		const { X, Y } = this.gui.AbsoluteSize;
		const small = Y < 500;
		const wide = math.min(small ? 340 : 440, X - 200);
		const top = small ? 4 : 14;
		this.score.Size = UDim2.fromOffset(wide, small ? 36 : 42);
		this.score.Position = new UDim2(0.5, 0, 0, top);
		// Low and in the middle, on the wood of the table, where nobody's face is.
		this.talk.AnchorPoint = new Vector2(0.5, 1);
		this.talk.Size = UDim2.fromOffset(math.min(small ? 380 : 560, X - (small ? 370 : 440)), small ? 44 : 54);
		this.talk.Position = new UDim2(0.5, 0, 1, -16);
		this.note.Size = new UDim2(1, -16, 0.5, 0);
		this.note.Position = new UDim2(0.5, 0, 0, 2);
		this.plays.Size = new UDim2(1, -16, 0.5, -4);
		this.plays.Position = new UDim2(0.5, 0, 0.5, 0);
		this.note.TextSize = small ? 15 : 18;
		this.plays.TextSize = small ? 12 : 15;
		// Where the right thumb already is.
		for (const each of [this.shoot, this.other]) {
			each.AnchorPoint = new Vector2(1, 1);
			each.Size = UDim2.fromOffset(small ? 170 : 210, small ? 64 : 70);
			each.Position = new UDim2(1, -16, 1, -16);
		}
		this.meter.AnchorPoint = new Vector2(1, 1);
		this.meter.Size = UDim2.fromOffset(20, small ? 130 : 200);
		this.meter.Position = new UDim2(1, -20, 1, small ? -90 : -98);
		this.leave.AnchorPoint = new Vector2(0, 1);
		this.leave.Size = UDim2.fromOffset(small ? 140 : 170, 48);
		this.leave.Position = new UDim2(0, 16, 1, -16);
	}

	public isTouch(): boolean {
		return UserInputService.PreferredInput === Enum.PreferredInput.Touch;
	}

	public show(view: PoolView): void {
		const { asleep, left, name, note, phase, plays } = view;
		const [mine, theirs] = left;
		openScreen(this.gui, true);
		this.count(this.mine, "YOU", mine, phase === "yours");
		this.count(this.theirs, name.upper(), theirs, phase === "theirs");
		const hint = this.isTouch()
			? "Drag to aim. Hold the button to shoot."
			: "Point to aim. Hold the mouse button to shoot.";
		this.note.Text = note !== "" ? note : phase === "yours" ? hint : "";
		this.plays.Text = `${name}: ${plays}`;
		this.shoot.Visible = phase === "yours";
		this.meter.Visible = phase === "yours";
		this.other.Visible = asleep || phase === "over";
		this.other.Text = asleep ? "WAKE THEM UP" : "PLAY AGAIN";
	}

	private count({ dots, name, stroke }: Side, who: string, left: number, on: boolean): void {
		name.Text = who;
		stroke.Enabled = on;
		// The black one goes last, so it is the last to disappear.
		dots.forEach((dot, index) => {
			dot.BackgroundTransparency = index >= MOST - left ? 0 : 0.85;
		});
	}

	public setPower(share: number): void {
		this.fill.Size = UDim2.fromScale(1, share);
		this.fill.BackgroundColor3 = BRASS.Lerp(CORAL, share);
	}

	public hide(): void {
		openScreen(this.gui, false);
	}
}
