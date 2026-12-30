/**
 * The wheel a Boss gives orders with. Five parts in fixed places, whoever it is
 * for in the middle, and under it whether to go now or wait for a signal. The
 * street goes on around it. What an order means is up to the OrderController.
 */

import { isScreenOpen, openScreen } from "client/ui/curtain";
import { capitals } from "client/ui/letters";
import { BODY, BRASS, CREAM, EDGE, FADED, FIGURES, HEADING, INK, isCompact, PINE } from "client/ui/family/theme";
import { outline, pad, panel, Plate, plate, round, words } from "client/ui/plates";
import { Command, COMMAND_NAMES, sectorAt, WHEEL } from "shared/crew/commands";

const Players = game.GetService("Players");
const UserInputService = game.GetService("UserInputService");

const ON_BRASS = Color3.fromRGB(34, 26, 14);
/** The middle, as a share of the whole. */
const MIDDLE = 0.4;
/** How far a mouse has to go for a flick, when it is nowhere near the wheel. */
const FLICK = 46;
const PART = 360 / WHEEL.size();
/** Degrees that one strip of the lit part covers. */
const STRIP = 1.5;

export interface WheelView {
	readonly name: string;
	/** Why a part is dim. Missing for those that can be used. */
	readonly problems: Partial<Record<Command, string>>;
	/** What the lit part would do: a heading, and one thing that matters about it. */
	readonly title: string;
	readonly line: string;
	readonly signal: boolean;
	/** Only some orders can wait. */
	readonly canWait: boolean;
}

/** A small drawing made of plain parts, so nothing has to be uploaded. */
function icon(parent: Instance, command: Command): Frame {
	const holder = new Instance("Frame");
	holder.Name = "Icon";
	holder.Size = UDim2.fromOffset(26, 26);
	holder.AnchorPoint = new Vector2(0.5, 1);
	holder.Position = new UDim2(0.5, 0, 0.5, 0);
	holder.BackgroundTransparency = 1;
	holder.Parent = parent;
	const piece = (x: number, y: number, wide: number, tall: number, solid = true, corner = 1) => {
		const part = new Instance("Frame");
		part.Name = "Ink";
		part.Position = UDim2.fromOffset(x, y);
		part.Size = UDim2.fromOffset(wide, tall);
		part.BackgroundColor3 = CREAM;
		part.BorderSizePixel = 0;
		part.BackgroundTransparency = solid ? 0 : 1;
		if (!solid) outline(part, CREAM, 2);
		round(part, corner);
		part.Parent = holder;
	};
	if (command === "hold") {
		piece(5, 2, 3, 23);
		piece(8, 3, 15, 10);
	} else if (command === "cover") {
		piece(4, 3, 18, 14, false, 3);
		piece(8, 17, 10, 6, false, 5);
	} else if (command === "collect") {
		piece(2, 9, 22, 14, false, 2);
		piece(9, 4, 8, 5, false, 2);
		piece(2, 15, 22, 2);
	} else if (command === "rescue") {
		piece(10, 3, 6, 20);
		piece(3, 10, 20, 6);
	} else {
		piece(9, 2, 8, 8, true, 4);
		piece(6, 12, 14, 11, true, 5);
		piece(1, 14, 3, 3);
		piece(22, 14, 3, 3);
	}
	return holder;
}

function tint(holder: Instance, color: Color3, faded: boolean): void {
	for (const part of holder.GetDescendants()) {
		if (part.IsA("UIStroke")) {
			part.Color = color;
			part.Transparency = faded ? 0.55 : 0;
		} else if (part.IsA("Frame") && part.FindFirstChildOfClass("UIStroke") === undefined) {
			part.BackgroundColor3 = color;
			part.BackgroundTransparency = faded ? 0.55 : 0;
		}
	}
}

export class CommandWheel {
	private readonly gui = new Instance("ScreenGui");
	/** A button, so a thumb on it does not turn the camera. */
	private readonly face = new Instance("TextButton");
	private readonly slice = new Instance("Frame");
	private readonly parts = new Map<
		Command,
		{ readonly icon: Frame; readonly label: TextLabel; readonly note: TextLabel }
	>();
	private readonly name: TextLabel;
	private readonly info = panel(this.gui, "Info");
	private readonly title = words(this.info, "Title", 14, FIGURES, BRASS);
	private readonly line = words(this.info, "Line", 17, BODY);
	private readonly modes = panel(this.gui, "Modes", false);
	private readonly now: Plate;
	private readonly later: Plate;
	private lit: Command | undefined;
	private openedAt: Vector2 | undefined;
	private thumb: InputObject | undefined;

	/** A part was chosen. */
	public onPick: (command: Command) => void = () => {};
	public onCancel: () => void = () => {};
	public onMode: (signal: boolean) => void = () => {};

	constructor() {
		const { gui, face, slice } = this;
		gui.Name = "CommandWheel";
		gui.ResetOnSpawn = false;
		gui.ScreenInsets = Enum.ScreenInsets.DeviceSafeInsets;
		gui.DisplayOrder = 4;
		gui.Enabled = false;

		face.Name = "Face";
		face.Text = "";
		face.AutoButtonColor = false;
		face.AnchorPoint = new Vector2(0.5, 0.5);
		face.BackgroundColor3 = PINE;
		face.BackgroundTransparency = 0.12;
		face.BorderSizePixel = 0;
		round(face, new UDim(0.5, 0));
		outline(face, BRASS, 2);
		face.Parent = gui;

		// The lit part: a fan of thin strips, because nothing round can be cut to a slice.
		slice.Name = "Lit";
		slice.Size = UDim2.fromScale(1, 1);
		slice.AnchorPoint = new Vector2(0.5, 0.5);
		slice.Position = UDim2.fromScale(0.5, 0.5);
		slice.BackgroundTransparency = 1;
		slice.Visible = false;
		for (let turn = -PART / 2 + STRIP / 2; turn < PART / 2; turn += STRIP) {
			const ray = new Instance("Frame");
			ray.Name = "Ray";
			ray.AnchorPoint = new Vector2(0.5, 0.5);
			ray.Position = UDim2.fromScale(0.5, 0.5);
			ray.Size = UDim2.fromScale(math.rad(STRIP) * 0.62, 1);
			ray.BackgroundTransparency = 1;
			ray.Rotation = turn;
			const strip = new Instance("Frame");
			strip.Size = UDim2.fromScale(1, (1 - MIDDLE) / 2 + 0.02);
			strip.BackgroundColor3 = BRASS;
			strip.BorderSizePixel = 0;
			strip.Parent = ray;
			ray.Parent = slice;
		}
		slice.Parent = face;

		WHEEL.forEach((command, index) => {
			const middle = index * PART;
			// The line on this part's right side, from the middle outwards.
			const spoke = new Instance("Frame");
			spoke.Name = "Spoke";
			spoke.AnchorPoint = new Vector2(0.5, 0.5);
			spoke.BackgroundTransparency = 1;
			spoke.Position = UDim2.fromScale(0.5, 0.5);
			spoke.Size = new UDim2(0, 2, 1, 0);
			spoke.Rotation = middle + PART / 2;
			const line = new Instance("Frame");
			line.Size = UDim2.fromScale(1, (1 - MIDDLE) / 2);
			line.BackgroundColor3 = EDGE;
			line.BorderSizePixel = 0;
			line.Parent = spoke;
			spoke.ZIndex = 3;
			line.ZIndex = 3;
			spoke.Parent = face;

			const spot = new Instance("Frame");
			spot.Name = COMMAND_NAMES[command];
			spot.AnchorPoint = new Vector2(0.5, 0.5);
			spot.BackgroundTransparency = 1;
			spot.Size = UDim2.fromOffset(110, 70);
			const out = 0.5 * ((1 + MIDDLE) / 2);
			const turn = math.rad(middle);
			spot.Position = UDim2.fromScale(0.5 + math.sin(turn) * out, 0.5 - math.cos(turn) * out);
			spot.ZIndex = 4;
			spot.Parent = face;
			const drawing = icon(spot, command);
			const label = words(spot, "Name", 18, HEADING);
			label.Text = capitals(COMMAND_NAMES[command]);
			label.TextXAlignment = Enum.TextXAlignment.Center;
			label.Size = new UDim2(1, 0, 0, 20);
			label.Position = new UDim2(0, 0, 0.5, 3);
			const note = words(spot, "Note", 12, FIGURES, FADED);
			note.TextXAlignment = Enum.TextXAlignment.Center;
			note.Size = new UDim2(1, 0, 0, 13);
			note.Position = new UDim2(0, 0, 0.5, 22);
			note.Text = command === "regroup" ? "ALL" : "";
			for (const part of spot.GetDescendants()) if (part.IsA("GuiObject")) part.ZIndex = 4;
			this.parts.set(command, { icon: drawing, label, note });
		});

		const hub = new Instance("Frame");
		hub.Name = "Middle";
		hub.AnchorPoint = new Vector2(0.5, 0.5);
		hub.Position = UDim2.fromScale(0.5, 0.5);
		hub.Size = UDim2.fromScale(MIDDLE, MIDDLE);
		hub.BackgroundColor3 = INK;
		hub.BorderSizePixel = 0;
		hub.ZIndex = 5;
		round(hub, new UDim(0.5, 0));
		outline(hub, BRASS);
		hub.Parent = face;
		this.name = words(hub, "Name", 20, HEADING);
		this.name.TextXAlignment = Enum.TextXAlignment.Center;
		this.name.Size = new UDim2(1, 0, 0, 24);
		this.name.Position = new UDim2(0, 0, 0.5, -20);
		this.name.ZIndex = 6;
		const cancel = words(hub, "Cancel", 13, FIGURES, FADED);
		cancel.TextXAlignment = Enum.TextXAlignment.Center;
		cancel.Text = "CANCEL";
		cancel.Size = new UDim2(1, 0, 0, 14);
		cancel.Position = new UDim2(0, 0, 0.5, 5);
		cancel.ZIndex = 6;

		this.title.Position = UDim2.fromOffset(14, 7);
		this.title.Size = new UDim2(1, -22, 0, 14);
		this.title.TextTruncate = Enum.TextTruncate.AtEnd;
		this.line.Position = UDim2.fromOffset(14, 24);
		this.line.Size = new UDim2(1, -22, 0, 0);
		this.line.AutomaticSize = Enum.AutomaticSize.Y;
		this.line.TextWrapped = true;
		this.line.TextYAlignment = Enum.TextYAlignment.Top;
		this.info.AutomaticSize = Enum.AutomaticSize.Y;
		pad(this.line, 0, 0).PaddingBottom = new UDim(0, 8);

		pad(this.modes, 4, 4);
		this.now = plate(this.modes, "Now", "NOW", 18);
		this.later = plate(this.modes, "OnSignal", "ON SIGNAL", 18);
		for (const { button } of [this.now, this.later]) round(button, 3);
		this.later.button.Position = UDim2.fromScale(0.5, 0);
		for (const { button } of [this.now, this.later]) button.Size = UDim2.fromScale(0.5, 1);
		this.now.button.Activated.Connect(() => this.onMode(false));
		this.later.button.Activated.Connect(() => this.onMode(true));

		face.InputBegan.Connect((input) => {
			if (input.UserInputType === Enum.UserInputType.MouseButton1) {
				// A click on the wheel stays here and never reaches the attack button.
				this.follow();
				this.release();
			}
			if (input.UserInputType !== Enum.UserInputType.Touch) return;
			this.thumb = input;
			this.point(new Vector2(input.Position.X, input.Position.Y));
		});
		UserInputService.InputChanged.Connect((input) => {
			if (!this.isOpen()) return;
			// The same thumb that opened it may slide straight on to a part.
			if (this.thumb === undefined && input.UserInputType === Enum.UserInputType.Touch && this.isOver(input))
				this.thumb = input;
			if (input === this.thumb) this.point(new Vector2(input.Position.X, input.Position.Y));
			else if (input.UserInputType === Enum.UserInputType.MouseMovement) this.follow();
		});
		UserInputService.InputEnded.Connect((input) => {
			if (!this.isOpen() || input !== this.thumb) return;
			this.thumb = undefined;
			this.point(new Vector2(input.Position.X, input.Position.Y));
			this.release();
		});
		gui.GetPropertyChangedSignal("AbsoluteSize").Connect(() => this.layout());
		gui.Parent = Players.LocalPlayer.WaitForChild("PlayerGui");
		this.layout();
	}

	public isOpen(): boolean {
		return isScreenOpen(this.gui);
	}

	/** A click there changes the mode, and chooses nothing. */
	public isOverModes(): boolean {
		const { AbsolutePosition: corner, AbsoluteSize: size } = this.modes;
		const at = this.mouse().sub(corner);
		return at.X >= 0 && at.Y >= 0 && at.X <= size.X && at.Y <= size.Y;
	}

	public current(): Command | undefined {
		return this.lit;
	}

	public open(): void {
		this.lit = undefined;
		this.thumb = undefined;
		this.openedAt = this.isTouch() ? undefined : this.mouse();
		this.layout();
		openScreen(this.gui, true);
	}

	public close(): void {
		openScreen(this.gui, false);
		this.lit = undefined;
		this.thumb = undefined;
	}

	/** What is lit now is what was meant. Nothing lit means never mind. */
	public release(): void {
		if (this.lit !== undefined) this.onPick(this.lit);
		else this.onCancel();
	}

	public show(view: WheelView): void {
		const { lit } = this;
		this.name.Text = capitals(view.name);
		this.title.Text = capitals(view.title);
		this.line.Text = view.line;
		for (const [command, { icon: drawing, label, note }] of this.parts) {
			const off = view.problems[command] !== undefined;
			const on = command === lit && !off;
			const color = on ? ON_BRASS : CREAM;
			label.TextColor3 = color;
			label.TextTransparency = off ? 0.55 : 0;
			note.TextColor3 = on ? ON_BRASS : FADED;
			tint(drawing, color, off);
		}
		const usable = lit !== undefined && view.problems[lit] === undefined;
		this.slice.Visible = usable;
		if (usable) this.slice.Rotation = WHEEL.indexOf(lit) * PART;
		this.now.setMain(!view.signal);
		this.later.setMain(view.signal);
		this.later.button.TextTransparency = view.canWait ? 0 : 0.5;
	}

	private isOver(input: InputObject): boolean {
		const { AbsolutePosition: corner, AbsoluteSize: size } = this.face;
		const away = new Vector2(input.Position.X, input.Position.Y).sub(corner.add(size.div(2)));
		return away.Magnitude < size.X / 2;
	}

	private isTouch(): boolean {
		return UserInputService.PreferredInput === Enum.PreferredInput.Touch;
	}

	private mouse(): Vector2 {
		const at = UserInputService.GetMouseLocation();
		const [inset] = game.GetService("GuiService").GetGuiInset();
		return at.sub(inset);
	}

	/** A mouse points at the wheel, or flicks towards a part from wherever it was. */
	private follow(): void {
		if (this.isTouch()) return;
		const at = this.mouse();
		const { AbsolutePosition: corner, AbsoluteSize: size } = this.face;
		const away = at.sub(corner.add(size.div(2)));
		if (away.Magnitude <= size.X * 0.56) {
			this.point(at);
			return;
		}
		const flick = this.openedAt !== undefined ? at.sub(this.openedAt) : Vector2.zero;
		this.lit = sectorAt(flick.X, flick.Y, FLICK);
	}

	private point(at: Vector2): void {
		const { AbsolutePosition: corner, AbsoluteSize: size } = this.face;
		const away = at.sub(corner.add(size.div(2)));
		// Letting go outside means never mind.
		this.lit = away.Magnitude > size.X * 0.62 ? undefined : sectorAt(away.X, away.Y, (size.X * MIDDLE) / 2);
	}

	private layout(): void {
		const screen = this.gui.AbsoluteSize;
		if (screen.Y < 10) return;
		const [small, touch] = [isCompact(screen), this.isTouch()];
		const wide = small ? math.min(292, screen.Y - 92) : math.min(400, screen.Y * 0.56);
		const right = small ? 14 : touch ? 60 : 70;
		this.face.Size = UDim2.fromOffset(wide, wide);
		this.face.Position = small
			? new UDim2(1, -right - wide / 2, 0, wide / 2 + 10)
			: new UDim2(1, -right - wide / 2, 0.5, -20);
		const tall = small ? 50 : 56;
		this.modes.Size = UDim2.fromOffset(wide, tall);
		this.modes.AnchorPoint = new Vector2(0.5, 0);
		this.modes.Position = this.face.Position.add(UDim2.fromOffset(0, wide / 2 + (small ? 10 : 18)));
		// Always beside the wheel. On a phone it stays clear of both thumbs.
		const room = small ? math.min(330, screen.X - wide - right - 230) : math.min(460, screen.X - wide - right - 40);
		this.info.AnchorPoint = new Vector2(1, 1);
		this.info.Size = UDim2.fromOffset(math.max(200, room), 48);
		this.info.Position = new UDim2(1, -right - wide - 18, 1, small ? -10 : -84);
		const share = wide / 292;
		for (const [, { label }] of this.parts) label.TextSize = math.clamp(math.floor(17 * share), 15, 22);
		this.name.TextSize = math.clamp(math.floor(19 * share), 17, 25);
	}
}
