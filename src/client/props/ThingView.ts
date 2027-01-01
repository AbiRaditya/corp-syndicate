/**
 * The things of a room, as the player sees and hears them: what flies, rolls,
 * falls over and comes apart. The server says what and when. Where something is
 * on the way there, every screen works out by the same rules.
 */

import { BodyPoser } from "client/combat/BodyPoser";
import { isCalm } from "client/combat/comfort";
import { dust, Impact, puff, sparks } from "client/combat/Impact";
import { NoiseName, playAt } from "client/combat/sounds";
import { Glint } from "client/props/Glint";
import { cloud, fallApart, SEEN_WITHIN } from "client/props/Pieces";
import { FighterView } from "client/world";
import { flyingAt, handGoesTo, HURL_SECONDS, Reachable, TOUCHED } from "shared/props/choose";
import { THING_TAG, ThingAttribute, ThingEvent, THINGS_FOLDER } from "shared/props/events";
import { HELD, HeldId, isHeld } from "shared/props/held";
import { BIG, sizeOf, stuffOf, ThingId } from "shared/props/kinds";
import {
	frameAt,
	Moving,
	ROLL_FAR,
	rollSeconds,
	secondsOf,
	SPRAY_FAR,
	SPRAY_SECONDS,
	TIP_SECONDS,
	zoneOf,
} from "shared/props/motion";
import { floorsAlong } from "shared/props/parts";
import { RemoteName, waitForRemote } from "shared/remotes";

const CollectionService = game.GetService("CollectionService");
const Debris = game.GetService("Debris");
const Lighting = game.GetService("Lighting");
const ReplicatedStorage = game.GetService("ReplicatedStorage");
const RunService = game.GetService("RunService");
const TweenService = game.GetService("TweenService");
const Workspace = game.GetService("Workspace");

const SPRITE = "rbxasset://textures/particles/smoke_main.dds";
const FLAT = new Vector3(1, 0, 1);
const FEET = new Vector3(0, -3, 0);
/** What lands is drawn until the real one is there. */
const OVERLAP = 0.12;
const CAPPED_SECONDS = 1.5;
const CLANKS_EVERY = 4.6;
/** The server's word on your own throw comes this much later at most. */
const ECHO_SECONDS = 0.6;
/** A throw that comes down this near to somebody was meant for them. */
const MEANT_WITHIN = 5;
const GLINT = Color3.fromRGB(236, 246, 255);

interface Seen {
	readonly id: ThingId;
	readonly model: Model;
	readonly core: BasePart;
}

/** Where a hand finds it, as the server sees it. */
function footOf({ core, id }: Seen): Vector3 {
	const { X, Y, Z } = core.Position;
	const [wide, high, deep] = sizeOf(id);
	const up = math.abs(core.CFrame.UpVector.Y);
	return new Vector3(X, Y - (id === "hanging" ? high : (high * up + math.max(wide, deep) * (1 - up)) / 2), Z);
}

interface Going {
	readonly moving: Moving;
	readonly since: number;
	readonly over: number;
	readonly looks: ReadonlyArray<readonly [BasePart, CFrame]>;
	/** Where the core was, to notice when the server has put it where it belongs. */
	readonly core: CFrame;
	landed: boolean;
}

interface Flying {
	readonly model: Model;
	readonly thing: HeldId;
	readonly from: Vector3;
	readonly to: Vector3;
	readonly since: number;
	readonly seconds: number;
	readonly way: Vector3;
}

const LANDS: Record<string, NoiseName> = { wood: "wood", iron: "iron", tin: "tin", cloth: "sack", paper: "paper" };

export class ThingView {
	private readonly seen = new Map<Instance, Seen>();
	private readonly going = new Map<Model, Going>();
	private readonly flying = new Map<number, Flying>();
	private readonly glint = new Glint();
	private readonly folder = ReplicatedStorage.WaitForChild(THINGS_FOLDER);
	private fighters: ReadonlyArray<FighterView> = [];
	private drawing: RBXScriptConnection | undefined;
	private hurledAt = -math.huge;

	constructor(
		private readonly poser: BodyPoser,
		private readonly impact: Impact,
	) {
		CollectionService.GetInstanceAddedSignal(THING_TAG).Connect((model) => this.add(model));
		CollectionService.GetInstanceRemovedSignal(THING_TAG).Connect((model) => {
			this.seen.delete(model);
			this.going.delete(model as Model);
		});
		for (const model of CollectionService.GetTagged(THING_TAG)) this.add(model);
		waitForRemote(RemoteName.Things).OnClientEvent.Connect((event) => this.hear(event as ThingEvent));
	}

	// ── What is there ──────────────────────────────────────────────────────

	private add(model: Instance): void {
		if (!model.IsA("Model")) return;
		const id = model.GetAttribute(ThingAttribute.Id) as ThingId;
		task.spawn(() => {
			const core = (model.PrimaryPart ?? model.WaitForChild("Core", 5)) as BasePart | undefined;
			if (core === undefined || model.Parent === undefined) return;
			this.seen.set(model, { id, model, core });
			model.GetAttributeChangedSignal(ThingAttribute.Since).Connect(() => this.start(model, core, id));
			if (model.GetAttribute(ThingAttribute.Since) !== undefined) this.start(model, core, id);
		});
	}

	public refresh(fighters: ReadonlyArray<FighterView>): void {
		this.fighters = fighters;
		const me = fighters.find((each) => each.mine && each.slot === 0);
		if (me?.root === undefined || me.offer === "" || me.down) {
			this.glint.show(undefined);
			return;
		}
		const feet = me.root.Position.add(FEET);
		const near = new Array<Seen & Reachable>();
		for (const [, each] of this.seen) {
			if (each.core.Position.sub(feet).Magnitude > TOUCHED) continue;
			if (each.model.GetAttribute(ThingAttribute.Ready) !== true) continue;
			if (each.model.GetAttribute(ThingAttribute.Label) === me.offer)
				near.push({ ...each, at: footOf(each), size: sizeOf(each.id) });
		}
		this.glint.show(near[handGoesTo(feet, me.root.CFrame.LookVector, near)]?.model);
	}

	/** The player's own throw is drawn at once. Where it goes, and whether it does, comes from the server. */
	public pressed(): void {
		const me = this.fighters.find((each) => each.mine && each.slot === 0);
		if (me === undefined || me.phase !== "" || !isHeld(me.weapon) || me.offer.sub(1, 5) !== "Throw") return;
		this.hurledAt = os.clock();
		this.poser.hurl(me.id, me.weapon, HURL_SECONDS);
	}

	private who(id: string): FighterView | undefined {
		return this.fighters.find((each) => each.id === id);
	}

	private isSeen(at: Vector3): boolean {
		const eye = Workspace.CurrentCamera?.CFrame.Position;
		return eye !== undefined && eye.sub(at).Magnitude < SEEN_WITHIN;
	}

	/** Runs only while something is on its way. */
	private follow(): void {
		if (this.drawing !== undefined) return;
		this.drawing = RunService.PreRender.Connect(() => {
			this.drawGoing();
			this.drawFlying();
			if (this.going.size() > 0 || this.flying.size() > 0) return;
			this.drawing?.Disconnect();
			this.drawing = undefined;
		});
	}

	// ── What is set off ────────────────────────────────────────────────────

	private start(model: Model, core: BasePart, id: ThingId): void {
		if (isHeld(id)) return;
		const read = (name: ThingAttribute) => model.GetAttribute(name);
		const [from, way] = [read(ThingAttribute.From), read(ThingAttribute.Way)];
		const [far, since] = [read(ThingAttribute.Far) as number, read(ThingAttribute.Since) as number];
		if (!typeIs(from, "CFrame") || !typeIs(way, "Vector3")) return;
		const over = since + secondsOf(id, far);
		if (Workspace.GetServerTimeNow() > over) return;
		const { act } = BIG[id];
		let floors: Array<number> | undefined;
		if (act === "roll") {
			const params = new RaycastParams();
			params.FilterType = Enum.RaycastFilterType.Exclude;
			const people = new Array<Instance>();
			for (const each of this.fighters) if (each.model !== undefined) people.push(each.model);
			params.FilterDescendantsInstances = [...people, model];
			const { X, Z } = core.Position;
			const at = footOf({ id, model, core });
			floors = floorsAlong(new Vector3(X, at.Y, Z), way, far, params);
		}
		const hangs = (read(ThingAttribute.Hangs) as number | undefined) ?? 1;
		const moving: Moving = { id, from, way, far, floors, hangs };
		const looks = new Array<readonly [BasePart, CFrame]>();
		for (const part of model.GetChildren())
			if (part !== core && part.IsA("BasePart")) looks.push([part, core.CFrame.ToObjectSpace(part.CFrame)]);
		this.going.set(model, { moving, since, over, looks, core: core.CFrame, landed: false });
		this.begins(moving, core);
		this.follow();
	}

	/** The warning: always something to hear, and always something to see. */
	private begins(moving: Moving, core: BasePart): void {
		const { id, way } = moving;
		const { act, warns } = BIG[id];
		const at = core.Position;
		if (act === "tip") {
			playAt("creak", at);
			puff(at.add(new Vector3(0, core.Size.Y / 2, 0)), way, dust(6, 0.5));
			this.shadow(moving, core, warns + TIP_SECONDS);
		} else if (act === "roll") {
			playAt("bump", at, 0.7, 1.3);
			this.rumbleOn(moving);
		} else if (act === "flip") {
			task.delay(warns * 0.7, () => playAt("swing heavy", at));
		} else if (act === "swing") playAt("chain", at);
		else if (act === "slam") playAt("creak", at, 0.5, 1.6);
		else if (act === "dark") task.delay(warns, () => playAt("clunk", at));
		else if (act === "spray") this.spray(moving, core);
	}

	/** One clank for every turn, so that an ear alone knows where it is and how fast. */
	private rumbleOn(moving: Moving): void {
		const { far } = moving;
		for (let gone = 0; gone < far; gone += CLANKS_EVERY)
			task.delay(BIG.barrel.warns + rollSeconds(gone), () =>
				playAt("drum", moving.from.Position.add(moving.way.mul(gone)), 1 - (0.7 * gone) / ROLL_FAR),
			);
	}

	/** Where it is going to lie, darker and darker. */
	private shadow({ id, way }: Moving, core: BasePart, seconds: number): void {
		const zone = zoneOf(id);
		if (zone === undefined) return;
		const long = zone.to - zone.from;
		const plate = new Instance("Part");
		plate.Name = "Shadow";
		plate.Anchored = true;
		plate.CanCollide = false;
		plate.CanQuery = false;
		plate.CanTouch = false;
		plate.CastShadow = false;
		plate.Material = Enum.Material.SmoothPlastic;
		plate.Color = Color3.fromRGB(12, 10, 14);
		plate.Transparency = 0.9;
		plate.Size = new Vector3(zone.half * 2, 0.06, long);
		const foot = core.Position.sub(new Vector3(0, core.Size.Y / 2 - 0.14, 0)).add(way.mul(zone.from + long / 2));
		plate.CFrame = CFrame.lookAt(foot, foot.add(way));
		plate.Parent = Workspace;
		TweenService.Create(plate, new TweenInfo(seconds * 0.8), { Transparency: 0.42 }).Play();
		Debris.AddItem(plate, seconds);
	}

	private spray({ way }: Moving, core: BasePart): void {
		const nozzle = new Instance("Attachment");
		nozzle.Parent = core;
		nozzle.WorldCFrame = CFrame.lookAt(core.Position, core.Position.add(way).add(new Vector3(0, 0.12, 0)));
		const jet = new Instance("ParticleEmitter");
		jet.Texture = SPRITE;
		jet.Color = new ColorSequence(Color3.fromRGB(206, 226, 236));
		jet.LightEmission = 0.15;
		jet.LightInfluence = 0.7;
		jet.Rate = 130;
		jet.EmissionDirection = Enum.NormalId.Front;
		jet.Speed = new NumberRange(SPRAY_FAR * 2.1, SPRAY_FAR * 2.6);
		jet.Lifetime = new NumberRange(0.34, 0.46);
		jet.SpreadAngle = new Vector2(5, 5);
		jet.Acceleration = new Vector3(0, -26, 0);
		jet.Size = new NumberSequence(0.5, 3);
		jet.Transparency = new NumberSequence(0.25, 1);
		jet.Enabled = false;
		jet.Parent = nozzle;
		playAt("clunk", core.Position);
		task.delay(BIG.hydrant.warns, () => {
			jet.Enabled = true;
			playAt("water", core.Position);
		});
		task.delay(BIG.hydrant.warns + SPRAY_SECONDS, () => (jet.Enabled = false));
		Debris.AddItem(nozzle, BIG.hydrant.warns + SPRAY_SECONDS + 1);
	}

	private drawGoing(): void {
		const now = Workspace.GetServerTimeNow();
		for (const [model, going] of this.going) {
			const core = model.PrimaryPart;
			if (core === undefined) {
				this.going.delete(model);
				continue;
			}
			const { looks, moving, over, since } = going;
			const seconds = now - since;
			if (now > over && (core.CFrame !== going.core || now > over + 0.8)) {
				// The server has put it down by now, and that is where it is.
				for (const [part, offset] of looks) part.CFrame = core.CFrame.mul(offset);
				this.going.delete(model);
				continue;
			}
			const turn = frameAt(moving, math.min(seconds, over - since))
				.mul(moving.from.Inverse())
				.mul(going.core);
			for (const [part, offset] of looks) part.CFrame = turn.mul(offset);
			if (!going.landed) this.watchLanding(going, seconds, core);
		}
	}

	/** The moment it comes down, or opens, or hits. */
	private watchLanding(going: Going, seconds: number, core: BasePart): void {
		const { id, way } = going.moving;
		const zone = zoneOf(id);
		if (zone === undefined || seconds < zone.at) return;
		going.landed = true;
		const { act } = BIG[id];
		const at = core.Position.add(way.mul(act === "slam" ? 1 : zone.to * 0.6)).sub(
			new Vector3(0, core.Size.Y / 2, 0),
		);
		if (act === "tip") {
			playAt("crash", at);
			this.impact.rumble(at, new Vector3(0, -1, 0), 1.1);
			puff(at.add(Vector3.yAxis), Vector3.yAxis, { ...dust(18, 1.6), speed: 12, seconds: 0.8 });
		} else if (act === "flip") {
			playAt("wood", at);
			playAt("block wood", at, 1.2, 0.7);
			this.impact.rumble(at, new Vector3(0, -1, 0), 0.6);
			puff(at, way, dust(8, 0.9));
		} else if (act === "slam") {
			playAt("slam", at);
			this.impact.rumble(at, way, 0.45);
		}
	}

	// ── What flies ─────────────────────────────────────────────────────────

	private template(id: ThingId): Model | undefined {
		return this.folder.FindFirstChild(id)?.Clone() as Model | undefined;
	}

	private drawFlying(): void {
		const now = os.clock();
		for (const [id, { from, model, seconds, since, thing, to, way }] of this.flying) {
			const share = (now - since) / seconds;
			if (share > 4) {
				model.Destroy();
				this.flying.delete(id);
				continue;
			}
			const at = flyingAt(from, to, share);
			const { flat, spins } = HELD[thing].thrown;
			const turns = (at.sub(from).mul(FLAT).Magnitude / 10) * spins * math.pi * 2;
			const ahead = CFrame.lookAt(at, at.add(way));
			model.PivotTo(
				ahead.mul(flat === true ? CFrame.Angles(0.2, turns, 0) : CFrame.Angles(-turns, turns * 0.13, 0)),
			);
		}
	}

	private hear(event: ThingEvent): void {
		const { impact, poser } = this;
		if (event.kind === "flies") this.launch(event);
		else if (event.kind === "ends") this.land(event);
		else if (event.kind === "hurl") {
			const who = this.who(event.by);
			const own = who?.mine === true && who.slot === 0;
			if (!own || os.clock() - this.hurledAt > ECHO_SECONDS) poser.hurl(event.by, event.thing, event.windup);
			const hand = who?.model?.FindFirstChild("RightHand");
			if (who === undefined || who.mine || hand === undefined || !hand.IsA("BasePart")) return;
			task.delay(event.windup * 0.4, () =>
				puff(hand.Position, Vector3.zero, { ...sparks(1, GLINT), size: 2, speed: 0, seconds: 0.22 }),
			);
		} else if (event.kind === "grab") playAt("grab", event.at, 1, HELD[event.thing].big ? 0.8 : 1.1);
		else if (event.kind === "breaks") {
			playAt(stuffOf(event.thing) === "glass" ? "glass" : this.breakNoise(event.thing), event.at.Position);
			fallApart(event.thing, event.at, event.way);
		} else if (event.kind === "knock") {
			const stuff = stuffOf(event.thing);
			playAt(LANDS[stuff] ?? "bump", event.at, 0.8);
			if (this.isSeen(event.at)) this.wobble(event.at, event.way);
		} else if (event.kind === "slam") {
			playAt("wood", event.at);
			puff(event.at, event.way.mul(-1), { ...dust(12, 1), speed: 10 });
			impact.rumble(event.at, event.way, 0.5);
		} else if (event.kind === "bump") {
			playAt("bump", event.at, 1, 0.8);
			playAt("iron", event.at, 0.7);
			puff(event.at, event.way.mul(-1), sparks(8));
			impact.rumble(event.at, event.way, 0.4);
		} else this.darken(event);
	}

	private breakNoise(id: ThingId): NoiseName {
		const stuff = stuffOf(id);
		if (id === "lid") return "lid";
		if (stuff === "wood") return isHeld(id) ? "smash" : "crash";
		return LANDS[stuff] ?? "smash";
	}

	private launch(event: Extract<ThingEvent, { kind: "flies" }>): void {
		const { by, flight, from, seconds, thing, to } = event;
		const model = this.template(thing);
		if (model === undefined) return;
		const gap = to.sub(from).mul(FLAT);
		const way = gap.Magnitude > 0.1 ? gap.Unit : Vector3.zAxis;
		model.Parent = Workspace;
		this.flying.set(flight, { model, thing, from, to, seconds, way, since: os.clock() });
		this.follow();
		playAt(HELD[thing].big ? "swing heavy" : "swing long", from);
		const me = this.fighters.find((each) => each.mine && each.slot === 0);
		const thrower = this.who(by);
		if (me?.root === undefined || thrower?.mine !== false || thrower.root === undefined) return;
		if (me.root.Position.sub(to).mul(FLAT).Magnitude > MEANT_WITHIN) return;
		const camera = Workspace.CurrentCamera;
		if (camera === undefined || camera.WorldToViewportPoint(from)[1]) return;
		this.impact.onThreat(from.sub(camera.Focus.Position), seconds);
	}

	private land({ at, flight, how, on, thing, way }: Extract<ThingEvent, { kind: "ends" }>): void {
		const flying = this.flying.get(flight);
		this.flying.delete(flight);
		const model = flying?.model;
		if (how === "falls") {
			if (model !== undefined) Debris.AddItem(model, OVERLAP);
			playAt(thing === "lid" ? "lid" : (LANDS[HELD[thing].stuff] ?? "wood"), at);
			puff(at, way.mul(-1), dust(4, 0.5));
			return;
		}
		model?.Destroy();
		if (how === "breaks") {
			playAt(this.breakNoise(thing), at);
			if (HELD[thing].thrown.cloud !== undefined) cloud(at);
			fallApart(thing, CFrame.lookAt(at, at.add(way)), way);
			if (HELD[thing].big) this.impact.rumble(at, way, 0.35);
		} else if (how === "caps" && on !== undefined) this.cap(on, thing);
		else if (on !== undefined) this.impact.onWord(on, "Caught!");
	}

	/** Over their head, down to the chin. It comes off by itself. */
	private cap(on: string, thing: HeldId): void {
		const head = this.who(on)?.model?.FindFirstChild("Head");
		const model = this.template(thing);
		if (model === undefined || head === undefined || !head.IsA("BasePart")) return;
		playAt("pan", head.Position, 0.8, 1.3);
		model.PivotTo(head.CFrame.mul(new CFrame(0, 0.45, 0)).mul(CFrame.Angles(math.pi, 0, 0.12)));
		for (const part of model.GetChildren()) {
			if (!part.IsA("BasePart")) continue;
			part.Anchored = false;
			part.Massless = true;
			const weld = new Instance("WeldConstraint");
			weld.Part0 = head;
			weld.Part1 = part;
			weld.Parent = part;
		}
		model.Parent = Workspace;
		task.delay(CAPPED_SECONDS, () => {
			const at = head.CFrame.mul(new CFrame(0, 1, 0));
			model.Destroy();
			if (head.Parent === undefined) return;
			playAt("tin", at.Position);
			fallApart(thing, at, Vector3.yAxis, 0.3);
		});
	}

	/** Hit, and still standing: it shakes. */
	private wobble(at: Vector3, way: Vector3): void {
		for (const [, { core, model }] of this.seen) {
			if (core.Position.sub(at).Magnitude > 0.6 || this.going.has(model)) continue;
			const looks = new Array<readonly [BasePart, CFrame]>();
			for (const part of model.GetChildren())
				if (part !== core && part.IsA("BasePart")) looks.push([part, core.CFrame.ToObjectSpace(part.CFrame)]);
			const axis = Vector3.yAxis.Cross(way);
			const foot = core.CFrame.mul(new CFrame(0, -core.Size.Y / 2, 0));
			const began = os.clock();
			const shaking: RBXScriptConnection = RunService.PreRender.Connect(() => {
				const since = os.clock() - began;
				const over = since > 0.45 || this.going.has(model) || model.Parent === undefined;
				const angle = over ? 0 : math.sin(since * 42) * 0.07 * (1 - since / 0.45);
				if (over) shaking.Disconnect();
				if (this.going.has(model)) return;
				const turn = new CFrame(foot.Position)
					.mul(CFrame.fromAxisAngle(axis, angle))
					.mul(new CFrame(foot.Position.mul(-1)))
					.mul(core.CFrame);
				for (const [part, offset] of looks) part.CFrame = turn.mul(offset);
			});
			return;
		}
	}

	// ── The lamps ──────────────────────────────────────────────────────────

	/** Lamps are not all the light there is. Whoever stands there needs a moment until their eyes get used to it. */
	private dim(at: Vector3, reach: number, seconds: number): void {
		const me = this.fighters.find((each) => each.mine && each.slot === 0);
		if (me?.root === undefined || me.root.Position.sub(at).Magnitude > reach) return;
		const night = new Instance("ColorCorrectionEffect");
		night.Name = "LampsOut";
		night.Parent = Lighting;
		const fade = (time: number, goal: Partial<WritableInstanceProperties<ColorCorrectionEffect>>) =>
			TweenService.Create(night, new TweenInfo(time), goal).Play();
		fade(0.16, { Brightness: -0.16, Contrast: 0.08, TintColor: Color3.fromRGB(150, 164, 206) });
		task.delay(1.4, () => fade(2.5, { Brightness: -0.09 }));
		task.delay(seconds, () => fade(0.3, { Brightness: 0, Contrast: 0, TintColor: new Color3(1, 1, 1) }));
		Debris.AddItem(night, seconds + 0.4);
	}

	private darken({ at, reach, seconds }: Extract<ThingEvent, { kind: "dark" }>): void {
		let level: Instance | undefined;
		for (const [, { core, model }] of this.seen)
			if (core.Position.sub(at).Magnitude < 20) level = model.Parent ?? undefined;
		if (level === undefined) return;
		const out = new Array<Light>();
		for (const each of level.GetDescendants()) {
			if (!each.IsA("Light") || !each.Enabled) continue;
			const holder = each.Parent;
			if (holder?.IsA("BasePart") === true && holder.Position.sub(at).Magnitude <= reach) out.push(each);
		}
		this.dim(at, reach, seconds);
		const set = (on: boolean) => out.forEach((light) => (light.Enabled = on));
		set(false);
		if (!isCalm()) {
			// Once more, as if they could not believe it either.
			task.delay(0.09, () => set(true));
			task.delay(0.16, () => set(false));
		}
		task.delay(seconds, () => {
			set(true);
			playAt("clunk", at, 0.6, 1.4);
		});
	}
}
