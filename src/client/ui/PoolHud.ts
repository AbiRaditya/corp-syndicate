/** What is on screen at the pool table: who has what, where the cue meets the white ball, how hard, and a way out. */

import { openScreen } from "client/ui/curtain";
import { BODY, BRASS, DIM, GAUGE, HEADING, IGNITION, IVORY, PETROL, STRONG } from "client/ui/family/theme";
import { capitals } from "client/ui/letters";
import { capsule, outline, pad, plate, rim, round, words } from "client/ui/plates";
import { EIGHT } from "shared/family/pool/physics";
import { groupOf, ownBalls, Turn } from "shared/family/pool/rules";
import { PoolView } from "shared/family/pool/view";

const GuiService = game.GetService("GuiService");
const Players = game.GetService("Players");
const UserInputService = game.GetService("UserInputService");
const WHITE = Color3.fromRGB(232, 226, 210);
/** By number, and again for the striped ones. */
const PAINT: ReadonlyArray<Color3> = [
	...[WHITE, Color3.fromRGB(230, 180, 52), Color3.fromRGB(52, 88, 180), Color3.fromRGB(198, 54, 48)],
	...[Color3.fromRGB(104, 68, 150), Color3.fromRGB(226, 112, 46), Color3.fromRGB(58, 168, 78)],
	...[Color3.fromRGB(132, 44, 44), Color3.fromRGB(92, 90, 98)],
];
const SEVEN = [0, 1, 2, 3, 4, 5, 6];

interface Dot {
	readonly ball: Frame;
	readonly stripes: ReadonlyArray<Frame>;
	readonly number: TextLabel;
}
interface Side {
	readonly frame: Frame;
	readonly name: TextLabel;
	readonly group: TextLabel;
	readonly dots: ReadonlyArray<Dot>;
	readonly stroke: UIStroke;
}

function block(parent: Instance, name: string, color: Color3): Frame {
	const frame = new Instance("Frame");
	frame.Name = name;
	frame.BackgroundColor3 = color;
	frame.BorderSizePixel = 0;
	frame.Parent = parent;
	return frame;
}

export class PoolHud {
	private readonly gui = new Instance("ScreenGui");
	private readonly talk = capsule(this.gui, "Talk");
	private readonly note = words(this.talk, "Note", 18, STRONG);
	private readonly plays = words(this.talk, "Plays", 15, BODY, DIM);
	private readonly mine = this.side("You", 0);
	private readonly theirs = this.side("Them", 1);
	private readonly otherPlate = plate(this.gui, "Other", "", 20);
	/** Pulled down to draw the cue back, and let go to shoot. */
	public readonly track = this.trackButton();
	private readonly fill = block(this.track, "Fill", BRASS);
	private readonly stick = block(this.track, "Stick", Color3.fromRGB(196, 156, 100));
	private readonly pull = words(this.track, "Pull", 13, GAUGE, IVORY);
	private readonly spin = words(this.gui, "Spin", 13, STRONG, IVORY);
	/** The white ball from behind, with a dot where the tip is going to be. */
	public readonly tip = this.ballButton("Tip", 58);
	private readonly tipDot = this.dotOn(this.tip);
	/** The same, large enough for a thumb. */
	public readonly pad = this.ballButton("TipLarge", 150);
	private readonly padDot = this.dotOn(this.pad);
	/** Wake them up, or play again. */
	public readonly other = this.otherPlate.button;
	public readonly leave = plate(this.gui, "Leave", "Leave", 15).button;
	public readonly turnCamera = plate(this.gui, "View", "View", 15).button;

	constructor() {
		this.gui.Name = "Pool";
		this.gui.ResetOnSpawn = false;
		this.gui.DisplayOrder = 4;
		this.gui.Enabled = false;
		this.talk.AnchorPoint = new Vector2(0.5, 1);
		for (const label of [this.note, this.plays]) {
			label.AnchorPoint = new Vector2(0.5, 0);
			label.TextXAlignment = Enum.TextXAlignment.Center;
			label.TextTruncate = Enum.TextTruncate.AtEnd;
		}
		this.otherPlate.setMain(true);
		this.fill.AnchorPoint = new Vector2(0.5, 0);
		this.fill.Position = UDim2.fromScale(0.5, 0);
		round(this.fill, 6);
		this.stick.AnchorPoint = new Vector2(0.5, 0);
		this.stick.ZIndex = 2;
		round(this.stick, 3);
		const butt = block(this.stick, "Butt", Color3.fromRGB(58, 32, 26));
		butt.Size = UDim2.fromScale(1, 0.4);
		butt.Position = UDim2.fromScale(0, 0.6);
		butt.ZIndex = 2;
		round(butt, 3);
		this.pull.Text = "Pull";
		this.spin.Text = "Spin";
		this.spin.TextXAlignment = Enum.TextXAlignment.Center;
		this.pull.TextXAlignment = Enum.TextXAlignment.Center;
		this.pull.Size = new UDim2(1, 0, 0, 30);
		this.pull.Position = new UDim2(0, 0, 1, -32);
		this.pull.TextStrokeTransparency = 0.4;
		this.pull.ZIndex = 3;
		this.pad.Visible = false;
		this.pad.ZIndex = 5;
		for (const each of this.pad.GetChildren()) if (each.IsA("GuiObject")) each.ZIndex = 6;
		this.padDot.ZIndex = 7;
		this.layout();
		this.gui.GetPropertyChangedSignal("AbsoluteSize").Connect(() => this.layout());
		GuiService.GetPropertyChangedSignal("TopbarInset").Connect(() => this.layout());
		this.gui.Parent = Players.LocalPlayer.WaitForChild("PlayerGui");
	}

	private trackButton(): TextButton {
		const button = new Instance("TextButton");
		button.Name = "Power";
		button.Text = "";
		button.AutoButtonColor = false;
		button.BackgroundColor3 = PETROL;
		button.BorderSizePixel = 0;
		button.ClipsDescendants = true;
		button.Parent = this.gui;
		rim(button, 16, false);
		return button;
	}

	private ballButton(name: string, size: number): TextButton {
		const button = new Instance("TextButton");
		button.Name = name;
		button.Text = "";
		button.AutoButtonColor = false;
		button.BackgroundColor3 = WHITE;
		button.BorderSizePixel = 0;
		button.Size = UDim2.fromOffset(size, size);
		button.Parent = this.gui;
		round(button, new UDim(0.5, 0));
		outline(button, PETROL, 3);
		for (const across of [true, false]) {
			const line = block(button, "Cross", Color3.fromRGB(176, 168, 150));
			line.AnchorPoint = new Vector2(0.5, 0.5);
			line.Position = UDim2.fromScale(0.5, 0.5);
			line.Size = across ? new UDim2(0.6, 0, 0, 1) : new UDim2(0, 1, 0.6, 0);
		}
		return button;
	}

	private dotOn(button: TextButton): Frame {
		const dot = block(button, "Dot", Color3.fromRGB(190, 48, 42));
		dot.AnchorPoint = new Vector2(0.5, 0.5);
		dot.Size = UDim2.fromScale(0.2, 0.2);
		round(dot, new UDim(0.5, 0));
		return dot;
	}

	/** One in each corner, so faces and what people say stay free in the middle. */
	private side(name: string, index: number): Side {
		const frame = capsule(this.gui, name, false, 20);
		frame.AnchorPoint = new Vector2(index, 0);
		pad(frame, 16, 7);
		const stroke = outline(frame, IVORY, 4);
		const label = words(frame, "Name", 18, HEADING, IVORY);
		label.Size = new UDim2(0.5, 0, 0, 20);
		label.TextTruncate = Enum.TextTruncate.AtEnd;
		const group = words(frame, "Group", 15, STRONG, BRASS);
		group.Size = new UDim2(0.5, 0, 0, 20);
		group.Position = UDim2.fromScale(0.5, 0);
		group.TextXAlignment = Enum.TextXAlignment.Right;
		const dots = [...SEVEN, 7].map((i): Dot => {
			const ball = block(frame, `Ball${i + 1}`, WHITE);
			ball.AnchorPoint = new Vector2(0.5, 1);
			ball.Position = new UDim2((i + 0.5) / 8, 0, 1, 0);
			round(ball, new UDim(0.5, 0));
			// A striped one is white above and below.
			const stripes = [0, 1].map((edge) => {
				const white = block(ball, "White", WHITE);
				white.Size = new UDim2(0.62, 0, 0.2, 0);
				white.Position = UDim2.fromScale(0.19, edge * 0.8);
				return white;
			});
			const number = words(ball, "Number", 12, STRONG, WHITE);
			number.Size = UDim2.fromScale(1, 1);
			number.TextXAlignment = Enum.TextXAlignment.Center;
			number.ZIndex = 3;
			return { ball, stripes, number };
		});
		return { frame, name: label, group, dots, stroke };
	}

	private layout(): void {
		const { X, Y } = this.gui.AbsoluteSize;
		const small = Y < 500;
		const wide = math.min(small ? 194 : 270, X * 0.36);
		const dot = math.floor((wide - 32) / 8) - 2;
		for (const [side, edge] of [
			[this.mine, 0],
			[this.theirs, 1],
		] as const) {
			side.frame.Size = UDim2.fromOffset(wide, dot + 38);
			side.frame.Position = new UDim2(edge, edge === 0 ? 16 : -16, 0, small ? 4 : 12);
			for (const { ball, number } of side.dots) {
				ball.Size = UDim2.fromOffset(dot, dot);
				number.TextSize = math.floor(dot * 0.62);
			}
		}
		this.talk.Size = UDim2.fromOffset(math.min(small ? 400 : 600, X - (small ? 330 : 420)), small ? 42 : 54);
		this.talk.Position = new UDim2(0.5, 0, 1, small ? -8 : -16);
		this.note.Size = new UDim2(1, -16, 0.5, 0);
		this.note.Position = new UDim2(0.5, 0, 0, 2);
		this.plays.Size = new UDim2(1, -16, 0.5, -4);
		this.plays.Position = new UDim2(0.5, 0, 0.5, 0);
		this.note.TextSize = small ? 14 : 18;
		this.plays.TextSize = small ? 12 : 15;
		const tall = math.min(small ? 200 : 330, Y - 130);
		this.track.AnchorPoint = new Vector2(1, 0.5);
		this.track.Size = UDim2.fromOffset(small ? 54 : 60, tall);
		// Under the other one's corner, and above the bottom.
		this.track.Position = new UDim2(1, -16, 0.5, small ? 26 : 16);
		this.tip.AnchorPoint = new Vector2(1, 1);
		this.tip.Position = new UDim2(1, small ? -84 : -92, 1, -16);
		this.spin.AnchorPoint = new Vector2(1, 1);
		this.spin.Size = UDim2.fromOffset(58, 16);
		this.spin.Position = new UDim2(1, small ? -84 : -92, 1, -76);
		this.spin.TextStrokeTransparency = 0.4;
		this.pad.AnchorPoint = new Vector2(1, 1);
		this.pad.Position = new UDim2(1, small ? -84 : -92, 1, -16);
		this.other.AnchorPoint = new Vector2(1, 1);
		this.other.Size = UDim2.fromOffset(small ? 170 : 210, small ? 60 : 70);
		this.other.Position = new UDim2(1, -16, 1, -16);
		this.leave.AnchorPoint = new Vector2(0, 1);
		this.leave.Size = UDim2.fromOffset(small ? 92 : 120, 48);
		this.leave.Position = new UDim2(0, 16, 1, -16);
		this.turnCamera.AnchorPoint = new Vector2(0, 1);
		this.turnCamera.Size = this.leave.Size;
		this.turnCamera.Position = new UDim2(0, 16, 1, -72);
	}

	public isTouch(): boolean {
		return UserInputService.PreferredInput === Enum.PreferredInput.Touch;
	}

	/** `hint` is what the player can do now, when nothing has just happened. */
	public show({ asleep, frame, name, note, phase, plays }: PoolView, hint: string): void {
		openScreen(this.gui, true);
		this.count(this.mine, "You", 0, frame, phase === "yours");
		this.count(this.theirs, name, 1, frame, phase === "theirs");
		this.note.Text = phase === "yours" && note === "" ? hint : note;
		this.plays.Text = phase === "yours" && note !== "" ? hint : `${name}: ${plays}`;
		const mine = phase === "yours";
		for (const each of [this.track, this.tip, this.spin]) each.Visible = mine;
		if (!mine) this.pad.Visible = false;
		this.other.Visible = asleep || phase === "over";
		this.other.Text = asleep ? "Wake them up" : "Play again";
	}

	private count(
		{ dots, group, name, stroke }: Side,
		who: string,
		turn: Turn,
		frame: PoolView["frame"],
		on: boolean,
	): void {
		name.Text = capitals(who);
		stroke.Enabled = on;
		const has = frame.groups?.[turn];
		// Nobody has pocketed anything yet, and that decides it.
		group.Text = has ?? "any ball";
		const left = has !== undefined ? ownBalls(frame, turn).map(({ id }) => id) : [];
		const first = has === "stripes" ? EIGHT + 1 : 1;
		dots.forEach(({ ball, number, stripes }, index) => {
			const id = index === 7 ? EIGHT : first + index;
			const there = index === 7 ? frame.balls.some((each) => each.id === EIGHT) : left.includes(id);
			ball.Visible = has !== undefined;
			ball.BackgroundColor3 = PAINT[id > EIGHT ? id - EIGHT : id];
			// What is gone leaves only an empty place.
			ball.BackgroundTransparency = there ? 0 : 1;
			number.Text = there ? `${id}` : "";
			number.TextColor3 = id === 1 || id === EIGHT + 1 ? PETROL : WHITE;
			for (const each of stripes) {
				each.Visible = groupOf(id) === "stripes";
				each.BackgroundTransparency = there ? 0 : 1;
			}
		});
	}

	public setPower(share: number): void {
		this.fill.Size = UDim2.fromScale(1, share);
		this.fill.BackgroundColor3 = BRASS.Lerp(IGNITION, share);
		this.fill.BackgroundTransparency = 0.35;
		this.stick.Size = new UDim2(0, 9, 0.86, 0);
		this.stick.Position = UDim2.fromScale(0.5, 0.04 + share * 0.9);
		const pulls = share > 0.02;
		this.pull.Text = pulls ? `${math.round(share * 100)}` : "Pull";
		this.pull.TextSize = pulls ? 24 : 14;
	}

	/** From -1 to 1, right and up. */
	public setTip(side: number, top: number): void {
		const at = UDim2.fromScale(0.5 + side * 0.32, 0.5 - top * 0.32);
		this.tipDot.Position = at;
		this.padDot.Position = at;
	}

	public hide(): void {
		openScreen(this.gui, false);
	}
}
