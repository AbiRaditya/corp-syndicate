/** The one thing that can be done here: a small sign beside what it is about, or a button for the right thumb. */

import { isCalm } from "client/combat/comfort";
import { BRASS, GAUGE, NIGHT, STRONG } from "client/ui/family/theme";
import { isTouch, Stage } from "client/ui/field/Stage";
import { strike } from "client/ui/motion";
import { CAPSULE, keyCap, measured, outline, plate, round, words } from "client/ui/plates";

const Workspace = game.GetService("Workspace");

const TALL = 42;
/** Whoever is being faced stays in sight: nothing comes closer to the middle than this. */
const CLEAR = { x: 96, top: 0.34, bottom: 0.68 };
const SIDE = 0.14;
/** Regroup and what is in the car hang on the left. */
const LEFT = 0.2;
/** Without anything to point at, it stands beside the Boss. */
const BESIDE = new Vector2(0.5, 0.64);
const FOLLOWS = 16;
/** Words up to this long fit on a round button. */
const ROUND = 9;

export class Action {
	private readonly plate;
	public readonly button: TextButton;
	private readonly key: TextLabel;
	private readonly word: TextLabel;
	private readonly tip = new Instance("Frame");
	private readonly work = new Instance("Frame");
	private readonly done = new Instance("Frame");
	private at: Vector3 | undefined;
	private spot: Vector2 | undefined;
	private said = "";
	/** How far the crew's cards reach into the picture, from the top left corner. */
	private crew = Vector2.zero;
	/** Hangs on the left as well, and gets wider with every trick. */
	private beside: GuiObject | undefined;

	constructor(private readonly stage: Stage) {
		this.plate = plate(stage.frame, "Context", "", 16);
		const { button } = this.plate;
		this.button = button;
		button.Visible = false;
		this.key = keyCap(button, "E", 17);
		this.key.AnchorPoint = new Vector2(0, 0.5);
		this.key.Position = new UDim2(0, 4, 0.5, 0);
		this.word = words(button, "Words", 19, STRONG);
		// A small brass corner towards what it is about.
		this.tip.Name = "Tip";
		this.tip.AnchorPoint = new Vector2(0.5, 0.5);
		this.tip.Size = UDim2.fromOffset(11, 11);
		this.tip.Rotation = 45;
		this.tip.BackgroundColor3 = BRASS;
		this.tip.BorderSizePixel = 0;
		this.tip.ZIndex = -1;
		this.tip.Parent = button;
		const { done, work } = this;
		work.Name = "Work";
		work.BackgroundColor3 = NIGHT;
		work.BorderSizePixel = 0;
		work.AnchorPoint = new Vector2(0.5, 0);
		work.Visible = false;
		round(work, CAPSULE);
		outline(work, BRASS, 1.5);
		done.BackgroundColor3 = BRASS;
		done.BorderSizePixel = 0;
		round(done, CAPSULE);
		done.Parent = work;
		work.Parent = stage.frame;
	}

	public say(text: string, hold: boolean): void {
		const said = text === "" ? "" : hold ? `Hold: ${text}` : text;
		if (said === this.said) return;
		this.said = said;
		this.layout();
		if (said !== "") strike(this.button, 1.15);
	}

	/** What it is about, if anybody knows. */
	public setPlace(at: Vector3 | undefined): void {
		this.at = at;
	}

	/** The crew's cards end here. It stays under them, where it can be read. */
	public keepUnder(crew: Vector2): void {
		this.crew = crew;
	}

	/** And it is never behind this. */
	public keepBeside(what: GuiObject): void {
		this.beside = what;
	}

	/** How far along it is, 0 to 1, or undefined when nothing is being done. */
	public setProgress(share: number | undefined): void {
		this.work.Visible = share !== undefined;
		this.done.Size = UDim2.fromScale(share ?? 0, 1);
	}

	public layout(): void {
		const { button, key, said, stage, tip, word, work } = this;
		const touch = isTouch();
		const { small } = stage;
		key.Visible = !touch;
		word.Visible = !touch;
		tip.Visible = !touch;
		button.Text = touch ? said : "";
		word.Text = said;
		this.plate.setMain(false);
		if (touch) {
			const size = small ? 64 : 84;
			const long = said.size() > ROUND;
			button.FontFace = GAUGE;
			button.TextSize = small ? 17 : 22;
			button.AnchorPoint = new Vector2(1, 1);
			// Left of Strike, where the thumb rolls to.
			button.Size = UDim2.fromOffset(long ? size * 2 : size, long ? size - 10 : size);
			button.Position = small ? new UDim2(1, -193, 1, -22) : new UDim2(1, -304, 1, -92);
			// The thumb hides the button itself, so this is in the middle of the screen.
			work.Size = UDim2.fromOffset(150, 10);
			work.Position = UDim2.fromScale(0.5, 0.6);
			return;
		}
		const wide = measured(word, 420, stage.zoom).X;
		button.AnchorPoint = new Vector2(0, 0.5);
		button.Size = UDim2.fromOffset(wide + 60, TALL);
		word.Position = UDim2.fromOffset(36, 0);
		word.Size = new UDim2(0, wide, 1, 0);
		tip.Position = new UDim2(0.5, 0, 1, 1);
		work.Size = UDim2.fromOffset(wide + 40, 9);
	}

	/** Every frame while there is something to do. Only a mouse player has it out there. */
	public step(dt: number): void {
		const { at, button, stage, work } = this;
		const camera = Workspace.CurrentCamera;
		if (!button.Visible || isTouch() || camera === undefined) {
			this.spot = undefined;
			return;
		}
		const { X: wide, Y: tall } = stage.size;
		const { Size: size } = button;
		const half = size.X.Offset / 2;
		let x = wide * BESIDE.X + CLEAR.x;
		let y = tall * BESIDE.Y;
		const [seen] = at !== undefined ? camera.WorldToViewportPoint(at) : [undefined];
		if (seen !== undefined && seen.Z > 0) {
			const on = stage.fromView(seen.X, seen.Y);
			x = on.X - half;
			y = on.Y - TALL;
			const middle = wide / 2;
			const covers = x < middle + CLEAR.x && x + half * 2 > middle - CLEAR.x;
			if (covers) x = on.X < middle ? middle - CLEAR.x - half * 2 : middle + CLEAR.x;
		}
		x = math.clamp(x, wide * LEFT, wide * (1 - SIDE) - half * 2);
		const under = x < this.crew.X ? this.crew.Y + TALL / 2 + 8 : 0;
		y = math.clamp(y, math.max(tall * CLEAR.top, under), tall * CLEAR.bottom);
		const { beside } = this;
		if (beside?.Visible === true) {
			const { Position: place, Size: taken } = beside;
			const middle = place.Y.Offset + taken.Y.Offset / 2;
			if (math.abs(y - middle) < (taken.Y.Offset + TALL) / 2 + 6)
				x = math.max(x, place.X.Offset + taken.X.Offset + 10);
		}
		const to = new Vector2(x, y);
		const share = this.spot === undefined || isCalm() ? 1 : 1 - math.exp(-FOLLOWS * dt);
		this.spot = this.spot === undefined ? to : this.spot.Lerp(to, share);
		button.Position = UDim2.fromOffset(this.spot.X, this.spot.Y);
		if (work.Visible) work.Position = UDim2.fromOffset(this.spot.X + half, this.spot.Y + TALL / 2 + 9);
	}
}
