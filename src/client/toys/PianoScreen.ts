/**
 * Eight keys along the bottom of the screen, only while somebody sits at the
 * piano. They sound the moment they are touched, and the server tells
 * everybody else. For whoever wants one, a light shows the way through a tune.
 */

import { bind, pauseInput } from "client/input";
import { playClip } from "client/toys/clips";
import { openScreen } from "client/ui/curtain";
import { BRASS, GAUGE, IVORY, NIGHT, PETROL } from "client/ui/family/theme";
import { Hud } from "client/ui/Hud";
import { capsule, CAPSULE, outline, plate, round, words } from "client/ui/plates";
import { Follower, KEY_NAMES, LESSON_TUNE, pitchOf } from "shared/family/home/piano";
import { KEYS, ToyAsk } from "shared/family/home/toyNews";

const Players = game.GetService("Players");
const TweenService = game.GetService("TweenService");
const UserInputService = game.GetService("UserInputService");
const Workspace = game.GetService("Workspace");
const NUMBERS = [
	Enum.KeyCode.One,
	Enum.KeyCode.Two,
	Enum.KeyCode.Three,
	Enum.KeyCode.Four,
	Enum.KeyCode.Five,
	Enum.KeyCode.Six,
	Enum.KeyCode.Seven,
	Enum.KeyCode.Eight,
];
const PRESSED = Color3.fromRGB(214, 200, 168);
/** How far a key goes down, and for how long. */
const DOWN = 0.07;
const DOWN_SECONDS = 0.15;
const RISES = new TweenInfo(0.22, Enum.EasingStyle.Quad, Enum.EasingDirection.Out);

interface Key {
	readonly button: TextButton;
	readonly mark: Frame;
}

export class PianoScreen {
	private readonly gui = new Instance("ScreenGui");
	private readonly context = new Instance("InputContext");
	private readonly keys: ReadonlyArray<Key>;
	private readonly tunePlate = plate(this.gui, "Tune", "Show me a tune", 17);
	private readonly upPlate = plate(this.gui, "Up", "Get up", 17);
	private readonly rail = capsule(this.gui, "Rail", false, 14);
	private readonly title = words(this.gui, "Title", 18, GAUGE, IVORY);
	private follower: Follower | undefined;
	private open = false;
	/** The real keys, and how high each of them lies. */
	private readonly levels = new Map<BasePart, CFrame>();

	constructor(
		private readonly hud: Hud,
		private readonly ask: (ask: ToyAsk) => void,
	) {
		const { context, gui } = this;
		context.Name = "PianoInput";
		context.Enabled = false;
		context.Parent = Players.LocalPlayer;
		gui.Name = "Piano";
		gui.ResetOnSpawn = false;
		gui.ScreenInsets = Enum.ScreenInsets.DeviceSafeInsets;
		gui.Enabled = false;
		this.keys = NUMBERS.map((key, index) => this.key(key, index));
		bind({ name: "PianoTune", key: Enum.KeyCode.T, button: this.tunePlate.button, context }, () => this.teach());
		bind({ name: "PianoUp", key: Enum.KeyCode.E, button: this.upPlate.button, context }, () =>
			this.ask({ kind: "up" }),
		);
		this.title.TextXAlignment = Enum.TextXAlignment.Center;
		gui.GetPropertyChangedSignal("AbsoluteSize").Connect(() => this.layout());
		UserInputService.GetPropertyChangedSignal("PreferredInput").Connect(() => this.layout());
		this.layout();
		gui.Parent = Players.LocalPlayer.WaitForChild("PlayerGui");
	}

	private key(key: Enum.KeyCode, index: number): Key {
		const button = new Instance("TextButton");
		button.Name = `Key${index + 1}`;
		button.AutoButtonColor = false;
		button.BackgroundColor3 = IVORY;
		button.BorderSizePixel = 0;
		button.FontFace = GAUGE;
		button.TextColor3 = PETROL;
		button.TextYAlignment = Enum.TextYAlignment.Bottom;
		button.Parent = this.gui;
		round(button, 5);
		outline(button, NIGHT, 2);
		const under = new Instance("UIPadding");
		under.PaddingBottom = new UDim(0, 8);
		under.Parent = button;
		// The next one: a brass dot as well as a brass key, for whoever does not see the difference.
		const mark = new Instance("Frame");
		mark.Name = "Next";
		mark.AnchorPoint = new Vector2(0.5, 0);
		mark.Position = new UDim2(0.5, 0, 0, 10);
		mark.Size = UDim2.fromOffset(16, 16);
		mark.BackgroundColor3 = PETROL;
		mark.BorderSizePixel = 0;
		mark.Visible = false;
		mark.Parent = button;
		round(mark, CAPSULE);
		bind({ name: button.Name, key, button, context: this.context }, () => this.press(index));
		return { button, mark };
	}

	private layout(): void {
		const { X, Y } = this.gui.AbsoluteSize;
		const small = Y < 500;
		const touch = this.hud.isTouch();
		// The stick and the jump button keep their corners.
		const wide = math.clamp(math.floor((X - (touch ? 340 : 200)) / KEYS), 46, small ? 66 : 84);
		const tall = small ? 104 : 150;
		const left = -(wide * KEYS) / 2;
		const foot = small ? 8 : 24;
		this.keys.forEach(({ button }, index) => {
			button.Size = UDim2.fromOffset(wide - 4, tall);
			button.Position = new UDim2(0.5, left + index * wide + 2, 1, -tall - foot);
			button.TextSize = small ? 17 : 21;
			button.Text = touch ? KEY_NAMES[index] : `${index + 1}`;
		});
		const over = -tall - foot - 10;
		for (const [button, x, anchor] of [
			[this.tunePlate.button, left, 0],
			[this.upPlate.button, -left, 1],
		] as const) {
			button.AnchorPoint = new Vector2(anchor, 1);
			button.Size = UDim2.fromOffset(anchor === 0 ? 168 : 104, 44);
			button.Position = new UDim2(0.5, x, 1, over);
		}
		// The brass rail the keys lie in, with what is played written on it.
		const { rail } = this;
		rail.ZIndex = 0;
		rail.AnchorPoint = new Vector2(0.5, 1);
		rail.Position = new UDim2(0.5, 0, 1, foot > 12 ? -foot + 10 : 0);
		rail.Size = UDim2.fromOffset(wide * KEYS + 20, tall + (foot > 12 ? 20 : foot + 6));
		this.title.AnchorPoint = new Vector2(0.5, 1);
		this.title.Size = UDim2.fromOffset(220, 24);
		this.title.Position = new UDim2(0.5, 34, 1, over - 10);
		this.label();
	}

	private label(): void {
		const touch = this.hud.isTouch();
		const tune = this.follower !== undefined ? "Just let me play" : "Show me a tune";
		this.tunePlate.button.Text = touch ? tune : `T  ${tune}`;
		this.upPlate.button.Text = touch ? "Get up" : "E  Get up";
		this.title.Text = this.follower !== undefined ? LESSON_TUNE.name : "";
		const wanted = this.follower?.wanted();
		this.keys.forEach(({ button, mark }, index) => {
			mark.Visible = index === wanted;
			button.BackgroundColor3 = index === wanted ? BRASS : IVORY;
		});
	}

	private teach(): void {
		this.follower = this.follower === undefined ? new Follower(LESSON_TUNE) : undefined;
		this.label();
	}

	private press(index: number): void {
		if (!this.open) return;
		const { button } = this.keys[index];
		const at = this.keyPart(index)?.Position ?? Workspace.CurrentCamera!.Focus.Position;
		this.sound(index, at);
		this.ask({ kind: "key", key: index });
		if (this.follower?.press(index) === true) this.ask({ kind: "bravo" });
		this.label();
		const rests = button.BackgroundColor3;
		button.BackgroundColor3 = PRESSED;
		TweenService.Create(button, RISES, { BackgroundColor3: rests }).Play();
	}

	/** Of the nearest piano, if there are several. */
	private keyPart(index: number): BasePart | undefined {
		const eye = Workspace.CurrentCamera?.Focus.Position ?? Vector3.zero;
		let best: BasePart | undefined;
		for (const home of Workspace.GetChildren()) {
			const found = home.FindFirstChild("PianoKeys")?.FindFirstChild(`Key${index}`);
			if (found?.IsA("BasePart") !== true) continue;
			if (best === undefined || found.Position.sub(eye).Magnitude < best.Position.sub(eye).Magnitude)
				best = found;
		}
		return best;
	}

	/** Heard, and seen to go down. Also for what somebody else plays. */
	public sound(index: number, at: Vector3): void {
		playClip("note", at, pitchOf(index));
		const part = this.keyPart(index);
		if (part === undefined || part.Position.sub(at).Magnitude > 20) return;
		const level = this.levels.get(part) ?? part.CFrame;
		this.levels.set(part, level);
		part.CFrame = level.sub(new Vector3(0, DOWN, 0));
		task.delay(DOWN_SECONDS, () => (part.CFrame = level));
	}

	public show(open: boolean): void {
		if (open === this.open) return;
		this.open = open;
		this.follower = undefined;
		this.levels.clear();
		this.context.Enabled = open;
		pauseInput(open);
		this.hud.setShown(!open, "piano");
		openScreen(this.gui, open);
		this.layout();
	}
}
