/**
 * One recruit with nothing to do, at home. They are not in any fight, so this
 * is a plain body that stands, sits, walks across the room and makes a fuss.
 * What their hands and faces do is drawn on every screen from what is written
 * on them here.
 */

import { createCrewModel } from "server/world/CrewModels";
import { giveProp } from "server/world/HandProps";
import { speak } from "server/world/Speech";
import { findWay } from "server/world/Walkways";
import { Recruit } from "shared/family/familyTypes";
import { Pastime } from "shared/family/home/freeTime";
import { GestureId, writeGesture } from "shared/family/home/gestures";
import { mannerOf, signatureOf, WALKS } from "shared/family/home/signature";
import { Act } from "shared/family/home/solo";
import { visibleScars } from "shared/family/people/history";
import { dressBody } from "shared/family/wardrobe/dress";
import { FighterAttribute, RESIDENT_TAG } from "shared/tags";
import { Spot } from "shared/world/districtLayout";

const NAME_DISTANCE = 40;
/** The free animations every Roblox character breathes, walks and sits with. */
const IDLE = "rbxassetid://507766388";
const WALK = "rbxassetid://507777826";
const SIT = "rbxassetid://2506281703";
const STANDING_HEIGHT = 3;
const SEATED_HEIGHT = 2.75;
const SNEAKS = 4.5;
/** Studs a second at which Roblox's walk looks right. */
const WALK_LOOKS_RIGHT = 10.6;
const NEAR_ENOUGH = 1.6;
/** This close to where they want to be, there is nothing to walk. */
const ALREADY_THERE = 1;
/** Somebody who makes no headway for this long is simply put where they were going. */
const STUCK_SECONDS = 2.5;
const FLAT = new Vector3(1, 0, 1);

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
	private sit: AnimationTrack | undefined;
	/** Nobody breathes in step. */
	private readonly breath = 0.85 + math.random() * 0.3;
	private readonly pace: number;
	private way: ReadonlyArray<Vector3> | undefined;
	private step = 0;
	private from = Vector3.zero;
	private movedAt = 0;
	private travels = false;
	private gone = false;
	private turns = 0;
	private jumps = 0;

	/** `place` turns a spot in the hall into one in the world. */
	constructor(
		private readonly recruit: Recruit,
		private readonly folder: Folder,
		private readonly place: (spot: Spot) => Spot,
		private pastime: Pastime,
	) {
		this.pace = WALKS[signatureOf(recruit).walk].pace;
		task.spawn(() => this.load());
	}

	/** Yields while the body loads. */
	private load(): void {
		const { recruit } = this;
		const { complexion, story, wardrobe } = recruit;
		const dress = { outfit: wardrobe.home, complexion, story };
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
		dressBody(model, wardrobe.home, complexion, undefined, visibleScars(recruit));
		for (const part of model.GetDescendants()) {
			if (!part.IsA("BasePart")) continue;
			part.CanCollide = false;
			part.CanTouch = false;
			part.CanQuery = false;
		}
		humanoid.HealthDisplayType = Enum.HumanoidHealthDisplayType.AlwaysOff;
		humanoid.NameDisplayDistance = NAME_DISTANCE;
		model.SetAttribute(FighterAttribute.Manner, mannerOf(recruit));
		this.figure = { model, root, humanoid };
		model.Parent = this.folder;
		model.AddTag(RESIDENT_TAG);
		this.idle = animate(humanoid, IDLE);
		this.stroll = animate(humanoid, WALK);
		this.sit = animate(humanoid, SIT);
		this.settle(this.figure);
	}

	/** Where they are now, in the world. */
	public where(): Spot {
		const { figure } = this;
		if (figure === undefined || this.way === undefined) return this.place(this.pastime.at);
		return { x: figure.root.Position.X, z: figure.root.Position.Z };
	}

	public isWalking(): boolean {
		return this.travels;
	}

	/** Off to do something else. Whoever has no body yet is simply there when it arrives. */
	public go(pastime: Pastime): void {
		const { figure } = this;
		const from = this.where();
		const to = this.place(pastime.at);
		this.pastime = pastime;
		this.travels = false;
		if (figure === undefined) return;
		// Nobody can face the way to where they already are.
		if (math.abs(to.x - from.x) + math.abs(to.z - from.z) < ALREADY_THERE) {
			this.way = undefined;
			this.settle(figure);
			return;
		}
		this.travels = true;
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
		this.write(sneaks ? "sneaking" : undefined);
		this.lookAt(undefined);
		// On their feet first, facing the way they go.
		const feet = new Vector3(from.x, STANDING_HEIGHT, from.z);
		model.PivotTo(CFrame.lookAt(feet, new Vector3(to.x, STANDING_HEIGHT, to.z)));
		root.Anchored = false;
		humanoid.EvaluateStateMachine = true;
		const pace = sneaks ? SNEAKS : this.pace;
		humanoid.WalkSpeed = pace;
		this.sit?.Stop(0.2);
		this.idle?.Stop(0.2);
		this.stroll?.Play(0.2);
		this.stroll?.AdjustSpeed(pace / WALK_LOOKS_RIGHT);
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
		this.travels = false;
		this.settle(figure);
	}

	/** Exactly where they meant to be, and on the bench if that is where it is. */
	private settle({ model, root, humanoid }: Figure): void {
		const { at, facing, prop, seated } = this.pastime;
		const { x, z } = this.place(at);
		const height = seated === true ? SEATED_HEIGHT : STANDING_HEIGHT;
		root.Anchored = true;
		model.PivotTo(new CFrame(x, height, z).mul(CFrame.Angles(0, math.rad(-facing), 0)));
		humanoid.EvaluateStateMachine = false;
		this.stroll?.Stop(0.2);
		const [on, off] = seated === true ? [this.sit, this.idle] : [this.idle, this.sit];
		off?.Stop(0.2);
		if (on?.IsPlaying !== true) on?.Play(0.2);
		if (seated !== true) on?.AdjustSpeed(this.breath);
		this.write(undefined);
		this.lookAt(undefined);
		giveProp(model, prop);
	}

	// ── What they do there ─────────────────────────────────────────────────

	private write(gesture: GestureId | undefined): void {
		this.turns += 1;
		const value = gesture !== undefined ? writeGesture(gesture, this.turns) : undefined;
		this.figure?.model.SetAttribute(FighterAttribute.Mood, value);
	}

	/** One thing after another. Whatever is left out stays as it was. */
	public perform({ gesture, line, prop, hops }: Act): void {
		const { figure } = this;
		if (figure === undefined || this.isWalking()) return;
		this.write(gesture);
		if (prop !== undefined) giveProp(figure.model, prop);
		if (line !== undefined) speak(figure.model, line);
		if (hops === true) this.hop(figure);
	}

	/** Turn their face to somebody, and their feet too when `body` is set and they are standing. */
	public lookAt(at: Spot | undefined, body = false): void {
		const { figure } = this;
		if (figure === undefined) return;
		const { model, root } = figure;
		const eyes = at !== undefined ? new Vector3(at.x, STANDING_HEIGHT, at.z) : undefined;
		model.SetAttribute(FighterAttribute.Eyes, eyes);
		if (at === undefined || !body || this.isWalking() || this.pastime.seated === true) return;
		const { X, Y, Z } = root.Position;
		if (math.abs(at.x - X) + math.abs(at.z - Z) < 0.5) return;
		root.CFrame = CFrame.lookAt(root.Position, new Vector3(at.x, Y, at.z));
	}

	/** Off the ground for a moment. Whoever sits only yells. */
	private hop({ root }: Figure): void {
		if (this.pastime.seated === true) return;
		this.jumps += 1;
		const turn = this.jumps;
		const rest = root.CFrame;
		root.CFrame = rest.add(new Vector3(0, 0.9, 0));
		task.delay(0.16, () => {
			if (!this.gone && !this.isWalking() && this.jumps === turn) root.CFrame = rest;
		});
	}

	public leave(): void {
		this.gone = true;
		this.way = undefined;
		this.travels = false;
		this.figure?.model.Destroy();
		this.figure = undefined;
	}
}
