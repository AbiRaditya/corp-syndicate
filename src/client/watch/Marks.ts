/**
 * What floats over people on watch: a question while they wonder, which goes to the
 * edge of the screen when they are out of view, and stars for whoever is
 * asleep. Nothing at all while nobody wonders.
 */

import { isCalm } from "client/combat/comfort";
import { BRASS, IVORY, HEADING } from "client/ui/family/theme";
import { edged, words } from "client/ui/plates";
import { Doubt } from "client/watch/Doubt";
import { FighterView } from "client/world";

const Players = game.GetService("Players");
const Workspace = game.GetService("Workspace");

const FARTHEST = 75;
const STARS_FROM = 55;
/** Where the name is, over their head. */
const NAME = new Vector3(0, 1.9, 0);
/** Pixels over the name, and over the words when they say something. */
const OVER_NAME = 44;
const OVER_WORDS = 82;
const FOLLOWS = 12;
/** How much of the screen stays free around it, and how far out a question goes when they are out of view. */
const FREE = { side: 0.08, top: 0.12, bottom: 0.3 };
const ASIDE = new Vector2(0.33, 0.3);
const MIDDLE = new Vector2(0.5, 0.46);
const SMALLER = 0.8;
const SPEECH = "Speech";
/** Less than this is nothing to worry about. */
const LEAST = 0.05;
/** At each of these it jumps a little. */
const STEPS = [1 / 3, 2 / 3, 0.98];

interface Mark {
	readonly holder: Frame;
	readonly doubt: Doubt;
	readonly arrow: TextLabel;
	over: number;
	level: number;
	pops: number;
}

interface Stars {
	readonly gui: BillboardGui;
	readonly stars: ReadonlyArray<TextLabel>;
}

function headOf({ model }: FighterView): BasePart | undefined {
	const head = model?.FindFirstChild("Head");
	return head?.IsA("BasePart") === true ? head : undefined;
}

export class Marks {
	private readonly gui = new Instance("ScreenGui");
	private readonly marks = new Map<string, Mark>();
	private readonly stars = new Map<string, Stars>();
	private worried = new Array<FighterView>();

	constructor() {
		this.gui.Name = "WatchMarks";
		this.gui.ResetOnSpawn = false;
		this.gui.ScreenInsets = Enum.ScreenInsets.None;
		this.gui.DisplayOrder = -1;
		this.gui.Parent = Players.LocalPlayer.WaitForChild("PlayerGui");
	}

	public refresh(fighters: ReadonlyArray<FighterView>, quiet: boolean): void {
		const eye = Workspace.CurrentCamera?.CFrame.Position ?? Vector3.zero;
		const near = ({ root }: FighterView, reach: number) =>
			root !== undefined && root.Position.sub(eye).Magnitude < reach;
		this.worried = quiet
			? fighters.filter((each) => {
					const wonders = each.alert !== undefined && each.alert !== "asleep" && each.notice > LEAST;
					return wonders && !each.down && near(each, FARTHEST);
				})
			: [];
		for (const [id, { holder }] of this.marks) {
			if (this.worried.some((each) => each.id === id)) continue;
			holder.Destroy();
			this.marks.delete(id);
		}
		const asleep = fighters.filter((each) => each.alert === "asleep" && near(each, STARS_FROM));
		for (const [id, { gui }] of this.stars) {
			if (asleep.some((each) => each.id === id)) continue;
			gui.Destroy();
			this.stars.delete(id);
		}
		for (const each of asleep) if (!this.stars.has(each.id)) this.addStars(each);
	}

	/** Every frame, but only for those few who wonder or sleep. */
	public draw(dt: number): void {
		const camera = Workspace.CurrentCamera;
		if (camera === undefined) return;
		for (const view of this.worried) {
			const head = headOf(view);
			if (head !== undefined) this.drawDoubt(view, head, camera, dt);
		}
		const now = os.clock();
		for (const [, { stars }] of this.stars)
			stars.forEach((star, index) => {
				const turn = (isCalm() ? 0 : now * 2.1) + (index * math.pi * 2) / stars.size();
				const front = math.sin(turn) > 0;
				star.Position = new UDim2(0.5, math.cos(turn) * 26, 0.5, math.sin(turn) * 8);
				star.ZIndex = front ? 3 : 1;
				star.TextTransparency = front ? 0 : 0.35;
			});
	}

	private drawDoubt(view: FighterView, head: BasePart, camera: Camera, dt: number): void {
		const mark = this.marks.get(view.id) ?? this.addMark(view.id);
		const share = 1 - math.exp(-FOLLOWS * dt);
		const before = mark.level;
		mark.level += (view.notice - mark.level) * share;
		for (const step of STEPS) if (before < step && mark.level >= step) mark.pops = 1;
		mark.pops = math.max(0, mark.pops - dt * 4);
		mark.doubt.show(mark.level, view.alert!);
		mark.doubt.lookAside(view.alert === "searching" ? math.sin(os.clock() * 4) : 0);
		const wanted = head.FindFirstChild(SPEECH) !== undefined ? OVER_WORDS : OVER_NAME;
		mark.over += (wanted - mark.over) * share;

		const { X: wide, Y: tall } = camera.ViewportSize;
		const [at] = camera.WorldToViewportPoint(head.Position.add(NAME));
		const [x, y] = [at.X, at.Y - mark.over];
		const inside = x > wide * FREE.side && x < wide * (1 - FREE.side);
		const shown = at.Z > 0 && inside && y > 0 && y < tall * (1 - FREE.bottom / 2);
		mark.arrow.Visible = !shown;
		const size = (shown ? 1 : SMALLER) * (isCalm() ? 1 : 1 + mark.pops * 0.4);
		mark.doubt.scale.Scale = size;
		if (shown) {
			mark.holder.Position = UDim2.fromOffset(x, math.max(y, tall * FREE.top));
			return;
		}
		// Around the middle, on the side they are on, and clear of both thumbs.
		const { X, Z } = camera.CFrame.PointToObjectSpace(head.Position);
		const turn = math.atan2(X, -Z);
		const way = new Vector2(math.sin(turn), -math.cos(turn));
		const down = math.clamp(MIDDLE.Y + way.Y * ASIDE.Y, FREE.top, 1 - FREE.bottom);
		mark.holder.Position = UDim2.fromScale(MIDDLE.X + way.X * ASIDE.X, down);
		mark.arrow.Position = UDim2.fromOffset(way.X * 46, way.Y * 46);
		mark.arrow.Rotation = math.deg(turn);
	}

	private addMark(id: string): Mark {
		const holder = new Instance("Frame");
		holder.Name = "Wonders";
		holder.BackgroundTransparency = 1;
		holder.Size = UDim2.fromOffset(0, 0);
		holder.Parent = this.gui;
		const arrow = words(holder, "Arrow", 20, HEADING, IVORY);
		arrow.AnchorPoint = new Vector2(0.5, 0.5);
		arrow.Size = UDim2.fromOffset(24, 24);
		arrow.TextXAlignment = Enum.TextXAlignment.Center;
		arrow.Text = "▲";
		edged(arrow);
		const mark: Mark = { holder, doubt: new Doubt(holder), arrow, over: OVER_NAME, level: 0, pops: 0 };
		this.marks.set(id, mark);
		return mark;
	}

	private addStars(view: FighterView): void {
		const head = headOf(view);
		if (head === undefined) return;
		const gui = new Instance("BillboardGui");
		gui.Name = "Asleep";
		gui.Size = UDim2.fromOffset(110, 60);
		gui.StudsOffsetWorldSpace = new Vector3(0, 1.1, 0);
		gui.LightInfluence = 0;
		gui.MaxDistance = FARTHEST;
		gui.Adornee = head;
		gui.ResetOnSpawn = false;
		gui.Parent = Players.LocalPlayer.FindFirstChild("PlayerGui");
		const stars = ["★", "z", "★", "Z"].map((text) => {
			const star = words(gui, "Star", text === "★" ? 17 : 19, HEADING, text === "★" ? BRASS : IVORY);
			star.AnchorPoint = new Vector2(0.5, 0.5);
			star.Size = UDim2.fromOffset(24, 24);
			star.TextXAlignment = Enum.TextXAlignment.Center;
			star.Text = text;
			edged(star);
			return star;
		});
		this.stars.set(view.id, { gui, stars });
	}
}
