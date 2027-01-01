/** The round buttons for a right thumb, and Roblox's own stick and jump button in the same brass. */

import { BRASS, GAUGE, IVORY, PETROL } from "client/ui/family/theme";
import { Stage } from "client/ui/field/Stage";
import { CAPSULE, outline, pad, Plate, plate, round, words } from "client/ui/plates";

const Players = game.GetService("Players");

type Spot = readonly [size: number, right: number, bottom: number];
/**
 * Each on a phone and on a tablet: size, and how far from the right and from the bottom. Roblox's jump button takes 25
 * to 95 by 20 to 90 on a phone, and 50 to 170 by 90 to 210 on anything larger. At least six pixels are left between
 * any two.
 */
const SPOTS = {
	Strike: [
		[80, 104, 14],
		[108, 184, 92],
	],
	Step: [
		[54, 84, 104],
		[76, 196, 212],
	],
	Guard: [
		[54, 20, 104],
		[76, 76, 228],
	],
	Run: [
		[54, 148, 104],
		[68, 290, 196],
	],
	Gun: [
		[48, 148, 166],
		[62, 236, 300],
	],
	Reload: [
		[48, 24, 166],
		[62, 78, 318],
	],
	Swap: [
		[48, 86, 166],
		[62, 156, 304],
	],
	// Where the guard is in a fight.
	Toss: [
		[54, 20, 104],
		[76, 76, 228],
	],
} satisfies Record<string, readonly [Spot, Spot]>;
export type Thumb = keyof typeof SPOTS;

export class Thumbs {
	private readonly plates = new Map<Thumb, Plate>();

	constructor(private readonly stage: Stage) {
		for (const [name] of pairs(SPOTS)) {
			const each = plate(stage.frame, name, name, 15);
			each.button.AnchorPoint = new Vector2(1, 1);
			each.button.Visible = false;
			pad(each.button, 2, 0);
			this.plates.set(name, each);
		}
		this.plates.get("Strike")!.setMain(true);
	}

	public plate(name: Thumb): Plate {
		return this.plates.get(name)!;
	}

	public button(name: Thumb): TextButton {
		return this.plate(name).button;
	}

	public layout(): void {
		const { small } = this.stage;
		for (const [name, { button }] of this.plates) {
			const [size, right, bottom] = SPOTS[name][small ? 0 : 1];
			button.Size = UDim2.fromOffset(size, size);
			button.Position = new UDim2(1, -right, 1, -bottom);
			button.TextSize = small ? (size < 50 ? 13 : size > 60 ? 20 : 15) : size < 65 ? 16 : size > 90 ? 26 : 19;
		}
	}
}

/** Painted over, because the control itself has to stay Roblox's own. */
function paint(button: GuiObject, word: string): void {
	if (button.FindFirstChild("Enamel") !== undefined) return;
	const face = new Instance("Frame");
	face.Name = "Enamel";
	face.Size = UDim2.fromScale(1, 1);
	face.BackgroundColor3 = PETROL;
	face.BackgroundTransparency = 0.06;
	face.BorderSizePixel = 0;
	round(face, CAPSULE);
	outline(face, BRASS, 2);
	const label = words(face, "Word", button.AbsoluteSize.X > 90 ? 24 : 18, GAUGE);
	label.Text = word;
	label.TextXAlignment = Enum.TextXAlignment.Center;
	label.Size = UDim2.fromScale(1, 1);
	face.Parent = button;
}

/** Roblox builds its touch controls by itself, and again after every death. */
export function dressTouchControls(): void {
	const screens = Players.LocalPlayer.WaitForChild("PlayerGui");
	const dress = (each: Instance) => {
		if (each.Name === "JumpButton" && each.IsA("ImageButton")) {
			each.ImageTransparency = 1;
			paint(each, "Jump");
			// It changes its picture while it is pressed.
			each.GetPropertyChangedSignal("ImageTransparency").Connect(() => {
				if (each.ImageTransparency !== 1) each.ImageTransparency = 1;
			});
		} else if (each.IsA("ImageLabel") && each.Name.find("^ThumbstickStart")[0] !== undefined) {
			each.ImageColor3 = BRASS;
		} else if (each.IsA("ImageLabel") && each.Name.find("^ThumbstickEnd")[0] !== undefined) {
			each.ImageColor3 = IVORY;
		}
	};
	const watch = (gui: Instance) => {
		if (gui.Name !== "TouchGui") return;
		for (const each of gui.GetDescendants()) dress(each);
		gui.DescendantAdded.Connect((each) => task.defer(dress, each));
	};
	for (const gui of screens.GetChildren()) watch(gui);
	screens.ChildAdded.Connect(watch);
}
