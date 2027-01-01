/** The glass everything in the field is mounted on. Large screens get larger instruments, phones keep their own pixels. */

import { isCompact } from "client/ui/family/theme";

const GuiService = game.GetService("GuiService");
const Players = game.GetService("Players");
const UserInputService = game.GetService("UserInputService");

/** Smaller than the one the pages are made for: what hangs in the field has to be read while running. */
const DESIGN = new Vector2(1120, 630);
const LEAST = 0.82;
const MOST = 1.8;

export function isTouch(): boolean {
	return UserInputService.PreferredInput === Enum.PreferredInput.Touch;
}

export class Stage {
	public readonly gui = new Instance("ScreenGui");
	/** Everything hangs in here, in units that are the same on every large screen. */
	public readonly frame = new Instance("Frame");
	private readonly scale = new Instance("UIScale");
	public zoom = 1;
	public small = false;
	public size = DESIGN;

	constructor(name: string, order = 0) {
		const { gui, frame, scale } = this;
		gui.Name = name;
		gui.ResetOnSpawn = false;
		gui.DisplayOrder = order;
		gui.ScreenInsets = Enum.ScreenInsets.DeviceSafeInsets;
		gui.ZIndexBehavior = Enum.ZIndexBehavior.Sibling;
		frame.Name = "Stage";
		frame.BackgroundTransparency = 1;
		frame.Parent = gui;
		scale.Parent = frame;
		gui.Parent = Players.LocalPlayer.WaitForChild("PlayerGui");
		this.measure();
	}

	/** Called at once, and whenever the screen, the way to play or Roblox's own buttons change. */
	public onLayout(layout: () => void): void {
		const again = () => {
			this.measure();
			layout();
		};
		this.gui.GetPropertyChangedSignal("AbsoluteSize").Connect(again);
		UserInputService.GetPropertyChangedSignal("PreferredInput").Connect(again);
		GuiService.GetPropertyChangedSignal("TopbarInset").Connect(again);
		again();
	}

	/** Where Roblox's own buttons end, from the left. */
	public menuEnd(): number {
		return GuiService.TopbarInset.Min.X / this.zoom;
	}

	/** A point of the picture, as a place on this glass. */
	public fromView(x: number, y: number): Vector2 {
		const [inset] = GuiService.GetGuiInset();
		const { X, Y } = this.gui.AbsolutePosition;
		return new Vector2(x - inset.X - X, y - inset.Y - Y).div(this.zoom);
	}

	private measure(): void {
		const pixels = this.gui.AbsoluteSize;
		if (pixels.Y < 10) return;
		this.small = isCompact(pixels);
		this.zoom = this.small ? 1 : math.clamp(math.min(pixels.X / DESIGN.X, pixels.Y / DESIGN.Y), LEAST, MOST);
		this.size = pixels.div(this.zoom);
		this.scale.Scale = this.zoom;
		this.frame.Size = UDim2.fromOffset(this.size.X, this.size.Y);
	}
}
