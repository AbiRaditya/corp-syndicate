/** What lies over the picture of a cinematic: the bars, the dark, what is said, a title and the way out. */

import { TitleCard } from "client/cinematic/TitleCard";
import { BRASS, GAUGE, isCompact, STRONG } from "client/ui/family/theme";
import { capsule, pad, plate, words } from "client/ui/plates";
import { filled, OnScreen } from "shared/cinematic/timeline";

const Players = game.GetService("Players");
const TweenService = game.GetService("TweenService");
const UserInputService = game.GetService("UserInputService");

const BLACK = Color3.fromRGB(6, 9, 9);
/** The shape of a film. On a wide phone hardly anything is left to cover, so there is a least as well. */
const FILM = 2.39;
const [LEAST_BAR, MOST_BAR] = [0.05, 0.13];
const LEAVE_SECONDS = 0.45;
/** Above every other screen of the game. */
const PICTURE_ORDER = 20;
/** The button keeps the right corner to itself. */
const SKIP = { width: 96, height: 44, gap: 10 };

export interface Reading extends OnScreen {
	/** 0 is no bars and 1 is all of them. */
	readonly bars: number;
	readonly canSkip: boolean;
}

export class CinematicScreen {
	/** To the edges of the glass, notch and all. */
	private readonly picture = new Instance("ScreenGui");
	/** Clear of notches and round corners. */
	private readonly text = new Instance("ScreenGui");
	public readonly guis: ReadonlyArray<ScreenGui> = [this.picture, this.text];
	/** Catches thumbs and clicks, so nothing in the street is tapped by accident. */
	private readonly shield = new Instance("TextButton");
	private readonly dark = this.cover("Dark");
	private readonly above = this.cover("BarAbove");
	private readonly below = this.cover("BarBelow");
	private readonly speech = capsule(this.text, "Subtitle", false, 20);
	private readonly speaker = words(this.speech, "Speaker", 14, GAUGE, BRASS);
	private readonly line = words(this.speech, "Line", 17, STRONG);
	private readonly card = new TitleCard(this.text);
	public readonly skip = plate(this.text, "Skip", "", 16).button;
	private bar = 0;
	private leaving: Tween | undefined;

	constructor() {
		const { picture, text, shield, speech, speaker, line, skip } = this;
		picture.Name = "CinematicPicture";
		picture.ScreenInsets = Enum.ScreenInsets.None;
		picture.DisplayOrder = PICTURE_ORDER;
		text.Name = "CinematicText";
		text.ScreenInsets = Enum.ScreenInsets.DeviceSafeInsets;
		text.DisplayOrder = PICTURE_ORDER + 1;

		shield.Name = "Shield";
		shield.Text = "";
		shield.AutoButtonColor = false;
		shield.BackgroundTransparency = 1;
		shield.Size = UDim2.fromScale(1, 1);
		shield.Parent = picture;
		this.dark.Size = UDim2.fromScale(1, 1);
		this.below.AnchorPoint = new Vector2(0, 1);
		this.below.Position = UDim2.fromScale(0, 1);

		speech.AnchorPoint = new Vector2(0.5, 1);
		speech.AutomaticSize = Enum.AutomaticSize.Y;
		pad(speech, 14, 8);
		const rows = new Instance("UIListLayout");
		rows.SortOrder = Enum.SortOrder.LayoutOrder;
		rows.Parent = speech;
		[speaker, line].forEach((label, index) => {
			label.LayoutOrder = index;
			label.Size = UDim2.fromScale(1, 0);
			label.AutomaticSize = Enum.AutomaticSize.Y;
			label.TextWrapped = true;
			label.TextXAlignment = Enum.TextXAlignment.Center;
		});

		skip.AnchorPoint = new Vector2(1, 1);
		skip.Size = UDim2.fromOffset(SKIP.width, SKIP.height);

		for (const gui of this.guis) {
			gui.ResetOnSpawn = false;
			gui.ZIndexBehavior = Enum.ZIndexBehavior.Sibling;
			gui.Enabled = false;
			gui.Parent = Players.LocalPlayer.WaitForChild("PlayerGui");
		}
		this.layout();
		for (const gui of this.guis) gui.GetPropertyChangedSignal("AbsoluteSize").Connect(() => this.layout());
		UserInputService.GetPropertyChangedSignal("PreferredInput").Connect(() => this.layout());
	}

	private cover(name: string): Frame {
		const frame = new Instance("Frame");
		frame.Name = name;
		frame.BackgroundColor3 = BLACK;
		frame.BorderSizePixel = 0;
		frame.Parent = this.picture;
		return frame;
	}

	private layout(): void {
		const { X: wide, Y: tall } = this.picture.AbsoluteSize;
		if (tall < 1) return;
		this.bar = math.floor(math.clamp((tall - wide / FILM) / 2, tall * LEAST_BAR, tall * MOST_BAR));
		const small = isCompact(this.picture.AbsoluteSize);
		this.speaker.TextSize = small ? 14 : 18;
		this.line.TextSize = small ? 18 : 24;
		const beside = (SKIP.width + SKIP.gap * 2) * 2;
		this.speech.Size = UDim2.fromOffset(math.clamp(this.text.AbsoluteSize.X - beside, 220, small ? 520 : 760), 0);
		this.speech.Position = new UDim2(0.5, 0, 1, -this.bar - SKIP.gap);
		this.skip.Position = new UDim2(1, -SKIP.gap, 1, -SKIP.gap);
		this.skip.Text = UserInputService.PreferredInput === Enum.PreferredInput.Touch ? "Skip" : "X   Skip";
	}

	public begin(): void {
		this.leaving?.Cancel();
		this.leaving = undefined;
		this.shield.Visible = true;
		for (const gui of this.guis) gui.Enabled = true;
	}

	public show(reading: Reading, given: Readonly<Record<string, string>>): void {
		const { line, title, titleShows, dark, bars, canSkip } = reading;
		this.dark.BackgroundTransparency = 1 - dark;
		for (const cover of [this.above, this.below]) cover.Size = new UDim2(1, 0, 0, math.round(this.bar * bars));
		this.speech.Visible = line !== undefined;
		if (line !== undefined) {
			this.speaker.Visible = line.who !== undefined;
			this.speaker.Text = filled(line.who ?? "", given);
			this.line.Text = filled(line.text, given);
		}
		if (title === undefined) this.card.hide();
		else this.card.show(filled(title.text, given), filled(title.under ?? "", given), titleShows);
		this.skip.Visible = canSkip;
	}

	/** Back to the street: out of the dark, or at once when there is something they have to see. */
	public leave(softly: boolean): void {
		this.text.Enabled = false;
		this.shield.Visible = false;
		for (const cover of [this.above, this.below]) cover.Size = UDim2.fromScale(1, 0);
		this.picture.Enabled = softly;
		if (!softly) return;
		this.dark.BackgroundTransparency = 0;
		const clear = TweenService.Create(this.dark, new TweenInfo(LEAVE_SECONDS), { BackgroundTransparency: 1 });
		this.leaving = clear;
		clear.Completed.Connect(() => {
			if (this.leaving === clear) this.picture.Enabled = false;
		});
		clear.Play();
	}
}
