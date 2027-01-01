/** The two bags in the yard, swinging. Only here: another screen may see them hang a little differently, and nobody minds. */

import { BodyPoser } from "client/combat/BodyPoser";
import { Impact } from "client/combat/Impact";
import { playClip } from "client/toys/clips";
import { BRASS, GAUGE, IVORY, STRONG } from "client/ui/family/theme";
import { edged, words } from "client/ui/plates";
import { FighterView } from "client/world";
import { Strike } from "shared/combat/weapons";
import { atRest, FEELS, isStill, KEEPS_UP, meetsBag, strikeBag, Streak, Swing, swingOn } from "shared/family/home/bags";
import { BagId, ToyNews } from "shared/family/home/toyNews";
import { BAG_TAG } from "shared/tags";

const CollectionService = game.GetService("CollectionService");
const Players = game.GetService("Players");
const RunService = game.GetService("RunService");
const Workspace = game.GetService("Workspace");
const FARTHEST = 90;
/** Fewer than this is not worth a number. */
const WORTH_COUNTING = 3;
const CHEST = 1.2;
/** How hard it has to meet its board to be heard. */
const HEARD_FROM = 3;

interface Bag {
	readonly id: BagId;
	readonly model: Model;
	readonly hook: CFrame;
	readonly swing: Swing;
	moving: boolean;
}

export class Bags {
	private readonly bags = new Map<Instance, Bag>();
	private readonly streak = new Streak();
	private readonly sign = new Instance("BillboardGui");
	private readonly count = words(this.sign, "Count", 40, GAUGE, IVORY);
	private readonly best = words(this.sign, "Best", 15, STRONG, BRASS);

	constructor(
		private readonly impact: Impact,
		private readonly poser: BodyPoser,
	) {
		const { best, count, sign } = this;
		sign.Name = "Streak";
		sign.Size = UDim2.fromOffset(160, 66);
		sign.LightInfluence = 0;
		sign.MaxDistance = FARTHEST;
		sign.Enabled = false;
		sign.ResetOnSpawn = false;
		for (const [label, y, tall] of [
			[count, 0, 44],
			[best, 44, 20],
		] as const) {
			label.Position = UDim2.fromOffset(0, y);
			label.Size = new UDim2(1, 0, 0, tall);
			label.TextXAlignment = Enum.TextXAlignment.Center;
			edged(label, 1.3);
		}
		sign.Parent = Players.LocalPlayer.WaitForChild("PlayerGui");
		impact.onSwing = (who, strike, seconds) => this.swung(who, strike, seconds);
		for (const each of CollectionService.GetTagged(BAG_TAG)) this.add(each);
		CollectionService.GetInstanceAddedSignal(BAG_TAG).Connect((each) => this.add(each));
		CollectionService.GetInstanceRemovedSignal(BAG_TAG).Connect((each) => this.bags.delete(each));
		RunService.RenderStepped.Connect((dt) => this.step(dt));
	}

	private add(model: Instance): void {
		const id = model.GetAttribute("Bag");
		if (!model.IsA("Model") || (id !== "heavy" && id !== "speed")) return;
		// Its parts may arrive later than the model does.
		task.spawn(() => {
			while (model.PrimaryPart === undefined && model.Parent !== undefined) task.wait(0.2);
			if (model.Parent === undefined) return;
			this.bags.set(model, { id, model, hook: model.GetPivot(), swing: atRest(), moving: false });
		});
	}

	private nearest(at: Vector3): Bag | undefined {
		let best: Bag | undefined;
		let least = 12;
		for (const [, bag] of this.bags) {
			const far = bag.hook.Position.sub(at).mul(new Vector3(1, 0, 1)).Magnitude;
			if (far < least) [best, least] = [bag, far];
		}
		return best;
	}

	/** What a fist meets from here, going this way. */
	private met(root: BasePart): Bag | undefined {
		const { Position: at, CFrame: frame } = root;
		const bag = this.nearest(at);
		if (bag === undefined) return undefined;
		const { X, Z } = frame.LookVector;
		const hook = { x: bag.hook.X, z: bag.hook.Z };
		return meetsBag({ id: bag.id, hook }, { x: at.X, z: at.Z }, { x: X, z: Z }) ? bag : undefined;
	}

	/** Whether a strike of the player's own would land on one. */
	public wouldMeet(root: BasePart): boolean {
		return this.met(root) !== undefined;
	}

	/** Somebody strikes, and it comes down in so many seconds. */
	private swung({ id, mine, root, slot }: FighterView, strike: Strike, seconds: number): void {
		if (root === undefined || this.nearest(root.Position) === undefined) return;
		task.delay(seconds, () => {
			const bag = root.Parent !== undefined ? this.met(root) : undefined;
			if (bag === undefined) return;
			const way = bag.hook.Position.sub(root.Position).mul(new Vector3(1, 0, 1)).Unit;
			this.push(bag, way, strike);
			const own = mine && slot === 0;
			// It feels like hitting somebody, because it is the same fist.
			const contact = {
				...{ kind: "contact" as const, id: "bag", by: id, weapon: "fists" as const, heavy: strike === "heavy" },
				...{ contact: "hit" as const, at: root.Position.add(way.mul(2.2)).add(new Vector3(0, CHEST, 0)) },
				...{ push: way, damage: 0, armored: false, stripped: false, down: false, gives: true },
			};
			this.impact.tell(contact);
			this.poser.tell(contact);
			if (own) this.counted(bag);
		});
	}

	private push(bag: Bag, way: Vector3, strike: Strike): void {
		strikeBag(bag.swing, bag.id, { x: way.X, z: way.Z }, strike);
		bag.moving = true;
		const pitch = bag.id === "speed" ? 1.5 : strike === "heavy" ? 0.8 : 1;
		playClip("bag", bag.model.GetPivot().Position, pitch * (0.94 + math.random() * 0.12));
	}

	/** One of the family, in their free time. */
	public hit({ bag: id, from, hard }: Extract<ToyNews, { kind: "bag" }>): void {
		const bag = this.nearest(from);
		if (bag === undefined || bag.id !== id) return;
		const way = bag.hook.Position.sub(from).mul(new Vector3(1, 0, 1));
		if (way.Magnitude > 0.1) this.push(bag, way.Unit, hard ? "heavy" : "light");
	}

	private counted(bag: Bag): void {
		const { best, count, sign, streak } = this;
		const more = streak.hit(os.clock());
		if (streak.count < WORTH_COUNTING) return;
		// Beside the top of the bag, where a fist does not hide it.
		const drop = (bag.model.GetAttribute("Drop") as number | undefined) ?? 0;
		sign.StudsOffsetWorldSpace = new Vector3(0, 2.6 - drop, 0);
		sign.Adornee = bag.model.PrimaryPart;
		sign.Enabled = true;
		count.Text = `${streak.count}`;
		count.TextColor3 = more ? BRASS : IVORY;
		best.Text = more ? "Your best" : `Best ${streak.best}`;
		const { count: now } = streak;
		task.delay(KEEPS_UP, () => {
			if (streak.count === now && streak.isOver(os.clock())) sign.Enabled = false;
		});
	}

	private step(dt: number): void {
		const eye = Workspace.CurrentCamera?.CFrame.Position ?? Vector3.zero;
		for (const [, bag] of this.bags) {
			if (!bag.moving) continue;
			const { hook, id, model, swing } = bag;
			const knock = swingOn(swing, id, dt);
			if (isStill(swing)) {
				bag.moving = false;
				model.PivotTo(hook);
				continue;
			}
			if (hook.Position.sub(eye).Magnitude > FARTHEST) continue;
			model.PivotTo(hook.mul(CFrame.Angles(-swing.z, 0, swing.x)));
			const loud = knock / FEELS[id].push.light;
			if (id === "speed" && knock > HEARD_FROM)
				playClip("board", hook.Position, 0.94 + math.random() * 0.12, math.min(1, loud));
		}
	}
}
