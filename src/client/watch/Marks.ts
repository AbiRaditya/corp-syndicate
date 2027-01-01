/**
 * What floats over people on watch: an eye while they wonder, at the edge of
 * the screen for whoever is out of view, and stars for whoever is asleep.
 * Nothing at all while nobody wonders.
 */

import { isCalm } from "client/combat/comfort";
import { Eye } from "client/watch/Eye";
import { BRASS, CREAM, HEADING, INK } from "client/ui/family/theme";
import { edged, words } from "client/ui/plates";
import { FighterView } from "client/world";

const Players = game.GetService("Players");
const UserInputService = game.GetService("UserInputService");
const Workspace = game.GetService("Workspace");

const FARTHEST = 75;
const STARS_FROM = 55;
/** Over the name, and over the words when they say something. */
const OVER_NAME = 34;
const OVER_WORDS = 78;
const FOLLOWS = 12;
const EDGE_SCALE = 0.8;
const SPEECH = "Speech";

interface Above {
	readonly gui: BillboardGui;
	readonly eye: Eye;
	readonly head: BasePart;
	height: number;
	level: number;
	pops: number;
}

interface Aside {
	readonly holder: Frame;
	readonly eye: Eye;
	readonly arrow: TextLabel;
}

interface Stars {
	readonly gui: BillboardGui;
	readonly stars: ReadonlyArray<TextLabel>;
}

function billboard(head: BasePart, name: string): BillboardGui {
	const gui = new Instance("BillboardGui");
	gui.Name = name;
	gui.Size = UDim2.fromOffset(110, 220);
	gui.StudsOffset = new Vector3(0, 2.6, 0);
	gui.AlwaysOnTop = true;
	gui.LightInfluence = 0;
	gui.MaxDistance = FARTHEST;
	gui.Adornee = head;
	gui.ResetOnSpawn = false;
	gui.Parent = Players.LocalPlayer.FindFirstChild("PlayerGui");
	return gui;
}

export class Marks {
	private readonly above = new Map<string, Above>();
	private readonly aside = new Map<string, Aside>();
	private readonly stars = new Map<string, Stars>();
	private worried = new Array<FighterView>();

	constructor(private readonly screen: ScreenGui) {}

	public refresh(fighters: ReadonlyArray<FighterView>, quiet: boolean): void {
		const eye = Workspace.CurrentCamera?.CFrame.Position ?? Vector3.zero;
		const near = (each: FighterView, reach: number) =>
			each.root !== undefined && each.root.Position.sub(eye).Magnitude < reach;
		this.worried = quiet
			? fighters.filter(
					(each) =>
						each.alert !== undefined &&
						!each.down &&
						each.alert !== "asleep" &&
						each.notice > 0 &&
						near(each, FARTHEST),
				)
			: [];
		this.keep(this.above, this.worried, ({ gui }) => gui.Destroy());
		this.keep(this.aside, this.worried, ({ holder }) => holder.Destroy());
		const asleep = fighters.filter((each) => each.alert === "asleep" && near(each, STARS_FROM));
		this.keep(this.stars, asleep, ({ gui }) => gui.Destroy());
		for (const each of asleep) if (!this.stars.has(each.id)) this.addStars(each);
	}

	private keep<T extends defined>(
		known: Map<string, T>,
		wanted: ReadonlyArray<FighterView>,
		drop: (each: T) => void,
	): void {
		for (const [id, each] of known) {
			if (wanted.some((other) => other.id === id)) continue;
			drop(each);
			known.delete(id);
		}
	}

	/** Every frame, but only for those few who wonder or sleep. */
	public draw(dt: number): void {
		const camera = Workspace.CurrentCamera;
		if (camera === undefined) return;
		for (const view of this.worried) {
			const head = view.model?.FindFirstChild("Head");
			if (head === undefined || !head.IsA("BasePart")) continue;
			const [, onScreen] = camera.WorldToViewportPoint(head.Position.add(new Vector3(0, 2, 0)));
			this.drawAbove(view, head, onScreen, dt);
			this.drawAside(view, head, onScreen, camera);
		}
		const now = os.clock();
		for (const [, { stars }] of this.stars)
			stars.forEach((star, index) => {
				const turn = (isCalm() ? 0 : now * 2.1) + (index * math.pi * 2) / stars.size();
				star.Position = new UDim2(0.5, math.cos(turn) * 24, 0.5, 30 + math.sin(turn) * 7);
				star.ZIndex = math.sin(turn) > 0 ? 3 : 1;
				star.TextTransparency = math.sin(turn) > 0 ? 0 : 0.35;
			});
	}

	private drawAbove(view: FighterView, head: BasePart, onScreen: boolean, dt: number): void {
		let mark = this.above.get(view.id);
		if (mark === undefined || mark.head !== head) {
			mark?.gui.Destroy();
			const gui = billboard(head, "Watch");
			mark = { gui, eye: new Eye(gui), head, height: OVER_NAME, level: 0, pops: 0 };
			this.above.set(view.id, mark);
		}
		mark.gui.Enabled = onScreen;
		if (!onScreen) return;
		const share = 1 - math.exp(-FOLLOWS * dt);
		const before = mark.level;
		mark.level += (view.notice - mark.level) * share;
		// A small jump at each step, and then it sits still.
		for (const step of [1 / 3, 2 / 3, 0.98]) if (before < step && mark.level >= step) mark.pops = 1;
		mark.pops = math.max(0, mark.pops - dt * 4);
		mark.eye.scale.Scale = isCalm() ? 1 : 1 + mark.pops * 0.4;
		mark.eye.show(mark.level, view.alert!);
		mark.eye.lookAside(view.alert === "searching" ? math.sin(os.clock() * 4) : 0);
		const wanted = head.FindFirstChild(SPEECH) !== undefined ? OVER_WORDS : OVER_NAME;
		mark.height += (wanted - mark.height) * share;
		mark.eye.frame.Position = new UDim2(0.5, 0, 0.5, -mark.height);
	}

	/** Around the middle, on the side they are on, and clear of both thumbs. */
	private drawAside(view: FighterView, head: BasePart, onScreen: boolean, camera: Camera): void {
		let mark = this.aside.get(view.id);
		if (onScreen) {
			if (mark !== undefined) mark.holder.Visible = false;
			return;
		}
		if (mark === undefined) {
			const holder = new Instance("Frame");
			holder.Name = "Aside";
			holder.BackgroundTransparency = 1;
			holder.Size = UDim2.fromOffset(60, 60);
			holder.AnchorPoint = new Vector2(0.5, 0.5);
			holder.Parent = this.screen;
			const arrow = words(holder, "Arrow", 20, HEADING, CREAM);
			arrow.AnchorPoint = new Vector2(0.5, 0.5);
			arrow.Size = UDim2.fromOffset(24, 24);
			arrow.TextXAlignment = Enum.TextXAlignment.Center;
			arrow.Text = "▲";
			edged(arrow);
			const eye = new Eye(holder);
			eye.scale.Scale = EDGE_SCALE;
			eye.frame.Position = UDim2.fromScale(0.5, 0.5);
			mark = { holder, eye, arrow };
			this.aside.set(view.id, mark);
		}
		const { X, Y, Z } = camera.CFrame.PointToObjectSpace(head.Position);
		const turn = math.atan2(X, -Z);
		const touch = UserInputService.PreferredInput === Enum.PreferredInput.Touch;
		const lowest = touch ? 0.62 : 0.78;
		const up = math.cos(turn) * 0.3 + math.clamp(Y / 60, -0.1, 0.1);
		const at = new Vector2(0.5 + math.sin(turn) * 0.4, math.clamp(0.5 - up, 0.24, lowest));
		mark.holder.Visible = true;
		mark.holder.Position = UDim2.fromScale(at.X, at.Y);
		const way = new Vector2(math.sin(turn), -math.cos(turn));
		mark.arrow.Position = new UDim2(0.5, way.X * 31, 0.5, way.Y * 25);
		mark.arrow.Rotation = math.deg(turn);
		mark.eye.show(view.notice, view.alert!);
	}

	private addStars({ id, model }: FighterView): void {
		const head = model?.FindFirstChild("Head");
		if (head === undefined || !head.IsA("BasePart")) return;
		const gui = billboard(head, "Asleep");
		const stars = ["★", "z", "★", "Z"].map((text) => {
			const star = words(gui, "Star", text === "★" ? 17 : 19, HEADING, text === "★" ? BRASS : CREAM);
			star.AnchorPoint = new Vector2(0.5, 0.5);
			star.Size = UDim2.fromOffset(24, 24);
			star.TextXAlignment = Enum.TextXAlignment.Center;
			star.Text = text;
			edged(star).Color = INK;
			return star;
		});
		this.stars.set(id, { gui, stars });
	}
}
