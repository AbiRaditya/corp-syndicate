/**
 * One recruit with nothing to do, at home. They are not in any fight, so this
 * is a plain body that stands, sits, walks across the room and makes a fuss.
 */

import { SEATED } from "server/jobs/tuesday/poses";
import { createCrewModel } from "server/world/CrewModels";
import { speak } from "server/world/Speech";
import { strike } from "server/world/StripDisplay";
import { findWay } from "server/world/Walkways";
import { Mood } from "shared/combat/moods";
import { Recruit } from "shared/family/familyTypes";
import { Pastime } from "shared/family/home/freeTime";
import { Prop } from "shared/family/home/spots";
import { visibleScars } from "shared/family/people/history";
import { Pose } from "shared/family/style";
import { dressBody } from "shared/family/wardrobe/dress";
import { FighterAttribute, RESIDENT_TAG } from "shared/tags";
import { Spot } from "shared/world/districtLayout";

const NAME_DISTANCE = 40;
/** The free animations every Roblox character breathes and walks with. */
const IDLE = "rbxassetid://507766388";
const WALK = "rbxassetid://507777826";
const STANDING_HEIGHT = 3;
const SEATED_HEIGHT = 2.75;
const STROLLS = 8;
const SNEAKS = 4.5;
const NEAR_ENOUGH = 1.6;
/** This close to where they want to be, there is nothing to walk. */
const ALREADY_THERE = 1;
/** Somebody who makes no headway for this long is simply put where they were going. */
const STUCK_SECONDS = 2.5;
const FRIGHT_SECONDS = 1.4;
/** How long, and how far, somebody on the bench looks round. */
const LOOKS_UP_SECONDS = 3.5;
const MOST_TURN = 70;
const FLAT = new Vector3(1, 0, 1);
/** Asleep where they sit. */
const SLUMPED = { ...SEATED, Head: [-38, 0, 14] as const };

const PROPS: Record<Exclude<Prop, "none">, readonly [Vector3, Vector3, Color3]> = {
	cue: [new Vector3(0.16, 5.4, 0.16), new Vector3(0, 1.2, -0.3), Color3.fromRGB(196, 160, 104)],
	paper: [new Vector3(1.5, 0.06, 1.1), new Vector3(-0.5, -0.1, -0.8), Color3.fromRGB(226, 222, 210)],
	cup: [new Vector3(0.36, 0.46, 0.36), new Vector3(0, -0.1, -0.5), Color3.fromRGB(236, 230, 218)],
	pad: [new Vector3(0.9, 0.9, 0.3), new Vector3(0, -0.2, -0.5), Color3.fromRGB(146, 40, 48)],
};

export function giveProp(model: Model, prop: Prop): void {
	model.FindFirstChild("Prop")?.Destroy();
	const hand = model.FindFirstChild("RightHand") as BasePart | undefined;
	if (hand === undefined || prop === "none") return;
	const [size, offset, color] = PROPS[prop];
	const part = new Instance("Part");
	part.Name = "Prop";
	part.Size = size;
	part.Color = color;
	part.Material = Enum.Material.SmoothPlastic;
	part.CanCollide = false;
	part.CanQuery = false;
	part.CanTouch = false;
	part.Massless = true;
	part.CFrame = hand.CFrame.mul(new CFrame(offset));
	const weld = new Instance("WeldConstraint");
	weld.Part0 = hand;
	weld.Part1 = part;
	weld.Parent = part;
	part.Parent = model;
}

function animate(humanoid: Humanoid, id: string): AnimationTrack | undefined {
	const animator = humanoid.FindFirstChildOfClass("Animator") ?? new Instance("Animator");
	animator.Parent = humanoid;
	const animation = new Instance("Animation");
	animation.AnimationId = id;
	const [loaded, track] = pcall(() => animator.LoadAnimation(animation));
	if (!loaded) return undefined;
	const playing = track as AnimationTrack;
	playing.Looped = true;
	return playing;
}

interface Figure {
	readonly model: Model;
	readonly root: BasePart;
	readonly humanoid: Humanoid;
}

export class Resident {
	private figure: Figure | undefined;
	private idle: AnimationTrack | undefined;
	private stroll: AnimationTrack | undefined;
	/** Nobody breathes in step. */
	private readonly breath = 0.85 + math.random() * 0.3;
	private way: ReadonlyArray<Vector3> | undefined;
	private step = 0;
	private from = Vector3.zero;
	private movedAt = 0;
	private arrive: (() => void) | undefined;
	private gone = false;
	private frights = 0;
	private glances = 0;
	private mood: Mood | undefined;

	/** `place` turns a spot in the hall into one in the world. */
	constructor(
		private readonly recruit: Recruit,
		private readonly folder: Folder,
		private readonly place: (spot: Spot) => Spot,
		private pastime: Pastime,
	) {
		task.spawn(() => this.load());
	}

	/** Yields while the body loads. */
	private load(): void {
		const { recruit } = this;
		const dress = { outfit: recruit.wardrobe.home, complexion: recruit.complexion };
		const [ok, result] = pcall(() => createCrewModel(recruit.name.split(" ")[0], undefined, dress));
		if (!ok) {
			warn(`[Home] could not bring in ${recruit.name}: ${result}`);
			return;
		}
		const model = result as Model;
		const root = model.FindFirstChild("HumanoidRootPart") as BasePart | undefined;
		const humanoid = model.FindFirstChildOfClass("Humanoid");
		// They may have been called away while the body was loading.
		if (this.gone || root === undefined || humanoid === undefined) {
			model.Destroy();
			return;
		}
		for (const part of model.GetDescendants()) {
			if (!part.IsA("BasePart")) continue;
			part.CanCollide = false;
			part.CanTouch = false;
			part.CanQuery = false;
		}
		dressBody(model, recruit.wardrobe.home, recruit.complexion, undefined, visibleScars(recruit));
		humanoid.HealthDisplayType = Enum.HumanoidHealthDisplayType.AlwaysOff;
		humanoid.NameDisplayDistance = NAME_DISTANCE;
		this.figure = { model, root, humanoid };
		this.settle(this.figure);
		model.Parent = this.folder;
		model.AddTag(RESIDENT_TAG);
		this.idle = animate(humanoid, IDLE);
		this.stroll = animate(humanoid, WALK);
		if (this.pastime.seated !== true) this.breathe();
	}

	private breathe(): void {
		this.idle?.Play(0.2);
		this.idle?.AdjustSpeed(this.breath);
	}

	/** Where they are now, in the world. */
	public where(): Spot {
		const { figure } = this;
		if (figure === undefined || this.way === undefined) return this.place(this.pastime.at);
		return { x: figure.root.Position.X, z: figure.root.Position.Z };
	}

	public isWalking(): boolean {
		return this.arrive !== undefined;
	}

	/** Off to do something else. Whoever has no body yet is simply there when it arrives. */
	public go(pastime: Pastime, arrived: () => void): void {
		const { figure } = this;
		const before = this.pastime;
		const from = this.where();
		const to = this.place(pastime.at);
		this.pastime = pastime;
		if (figure === undefined) {
			arrived();
			return;
		}
		// Nobody can face the way to where they already are.
		if (math.abs(to.x - from.x) + math.abs(to.z - from.z) < ALREADY_THERE) {
			if (before.seated !== true || before.mood !== pastime.mood) this.settle(figure);
			arrived();
			return;
		}
		this.arrive = arrived;
		task.spawn(() => {
			const goal = new Vector3(to.x, 1, to.z);
			const way = findWay(new Vector3(from.x, 1, from.z), goal) ?? [goal];
			if (this.gone || this.pastime !== pastime) return;
			this.setOff(figure, from, to, way, pastime.sneaks === true);
		});
	}

	private setOff(
		{ model, root, humanoid }: Figure,
		from: Spot,
		to: Spot,
		way: Array<Vector3>,
		sneaks: boolean,
	): void {
		giveProp(model, "none");
		this.wear(sneaks ? "sneaking" : undefined);
		// On their feet first, facing the way they go.
		const feet = new Vector3(from.x, STANDING_HEIGHT, from.z);
		model.PivotTo(CFrame.lookAt(feet, new Vector3(to.x, STANDING_HEIGHT, to.z)));
		for (const part of model.GetDescendants()) if (part.IsA("BasePart")) part.Anchored = false;
		humanoid.EvaluateStateMachine = true;
		humanoid.WalkSpeed = sneaks ? SNEAKS : STROLLS;
		this.idle?.Stop(0.2);
		this.stroll?.Play(0.2);
		this.stroll?.AdjustSpeed(sneaks ? 0.45 : 0.75);
		[this.way, this.step, this.from, this.movedAt] = [way, 0, root.Position, os.clock()];
	}

	/** Call it a few times a second. */
	public walk(): void {
		const { way, figure } = this;
		if (way === undefined || figure === undefined) return;
		const { root, humanoid } = figure;
		const now = os.clock();
		if (root.Position.sub(this.from).mul(FLAT).Magnitude > 1) [this.from, this.movedAt] = [root.Position, now];
		while (this.step < way.size() && way[this.step].sub(root.Position).mul(FLAT).Magnitude < NEAR_ENOUGH)
			this.step += 1;
		if (this.step < way.size() && now - this.movedAt < STUCK_SECONDS) {
			humanoid.MoveTo(way[this.step]);
			return;
		}
		this.way = undefined;
		this.stroll?.Stop(0.2);
		this.settle(figure);
		if (this.pastime.seated !== true) this.breathe();
		const { arrive } = this;
		this.arrive = undefined;
		arrive?.();
	}

	/** Exactly where they meant to be, and busy with it. */
	private settle({ model, root, humanoid }: Figure): void {
		const { pastime } = this;
		const { x, z } = this.place(pastime.at);
		const seated = pastime.seated === true;
		const height = seated ? SEATED_HEIGHT : STANDING_HEIGHT;
		model.PivotTo(new CFrame(x, height, z).mul(CFrame.Angles(0, math.rad(-pastime.facing), 0)));
		root.Anchored = true;
		humanoid.EvaluateStateMachine = false;
		if (seated) {
			// Held in place by hand: the sitting animation expects a real seat.
			for (const part of model.GetDescendants()) if (part.IsA("BasePart")) part.Anchored = true;
			this.hold(model, pastime.mood === "dozing" ? SLUMPED : SEATED);
		}
		this.wear(seated ? undefined : pastime.mood);
		giveProp(model, pastime.prop);
	}

	/** Everything that hangs from a body follows by itself only while nothing is held in place. */
	private hold(model: Model, pose: Pose): void {
		const { recruit } = this;
		const head = model.FindFirstChild("Head") as BasePart | undefined;
		const before = head?.CFrame;
		strike(model, pose);
		if (head !== undefined && before !== undefined) {
			for (const each of model.GetChildren()) {
				const handle = each.IsA("Accessory") ? each.FindFirstChild("Handle") : undefined;
				if (handle?.IsA("BasePart") !== true) continue;
				const weld = handle.FindFirstChild("AccessoryWeld") as Weld | undefined;
				if (weld !== undefined && weld.Part1 !== head && weld.Part0 !== head) continue;
				handle.CFrame = head.CFrame.mul(before.ToObjectSpace(handle.CFrame));
			}
		}
		dressBody(model, recruit.wardrobe.home, recruit.complexion, undefined, visibleScars(recruit));
	}

	/** Somebody on the bench only turns their head, and goes back to what they were doing. */
	private lookUp({ model, root }: Figure, to: Vector3): void {
		const { pastime } = this;
		if (pastime.mood === "dozing") return;
		const { X, Z } = root.CFrame.PointToObjectSpace(to);
		const turn = math.clamp(math.deg(math.atan2(-X, -Z)), -MOST_TURN, MOST_TURN);
		this.glances += 1;
		const glance = this.glances;
		this.hold(model, { ...SEATED, Head: [0, turn, 0] });
		task.delay(LOOKS_UP_SECONDS, () => {
			if (!this.gone && !this.isWalking() && this.pastime === pastime && this.glances === glance)
				this.hold(model, SEATED);
		});
	}

	private wear(mood: Mood | undefined): void {
		this.mood = mood;
		this.figure?.model.SetAttribute(FighterAttribute.Mood, mood);
	}

	/** Look somebody in the face. */
	public turnTo({ x, z }: Spot): void {
		const { figure, pastime } = this;
		if (figure === undefined || this.isWalking()) return;
		const { Position } = figure.root;
		if (pastime.seated === true) {
			this.lookUp(figure, new Vector3(x, Position.Y, z));
			return;
		}
		if (math.abs(x - Position.X) + math.abs(z - Position.Z) < 0.5) return;
		figure.root.CFrame = CFrame.lookAt(Position, new Vector3(x, Position.Y, z));
	}

	public say(line: string): void {
		if (this.figure !== undefined) speak(this.figure.model, line);
	}

	/** Off the ground for a moment, with their hands up. Whoever sits only yells. */
	public jump(line: string): void {
		const { figure, pastime, mood } = this;
		this.say(line);
		if (figure === undefined || this.isWalking() || pastime.seated === true) return;
		this.frights += 1;
		const turn = this.frights;
		const { model, root } = figure;
		const rest = root.CFrame;
		model.SetAttribute(FighterAttribute.Mood, "startled");
		root.CFrame = rest.add(new Vector3(0, 0.9, 0));
		task.delay(0.16, () => {
			if (!this.isWalking() && this.frights === turn) root.CFrame = rest;
		});
		task.delay(FRIGHT_SECONDS, () => {
			if (this.frights === turn && this.mood === mood) model.SetAttribute(FighterAttribute.Mood, mood);
		});
	}

	public leave(): void {
		this.gone = true;
		this.way = undefined;
		this.arrive = undefined;
		this.figure?.model.Destroy();
		this.figure = undefined;
	}
}
