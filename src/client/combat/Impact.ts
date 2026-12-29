/**
 * What makes a hit land: sound, dust, sparks, a nudge of the camera and a buzz
 * in the hands. Only ever shows what the server says has happened. No blood.
 */

import { isCalm } from "client/combat/comfort";
import { loadSounds, NoiseName, playAt, playEverywhere } from "client/combat/sounds";
import { FighterView } from "client/world";
import { FightEvent } from "shared/combat/events";
import { isGun, MeleeId, Strike } from "shared/combat/weapons";
import { EffectName, RemoteName, waitForRemote } from "shared/remotes";

const Debris = game.GetService("Debris");
const Players = game.GetService("Players");
const RunService = game.GetService("RunService");
const TweenService = game.GetService("TweenService");
const Workspace = game.GetService("Workspace");

const DUST = "rbxasset://textures/particles/smoke_main.dds";
const SPARK = "rbxasset://textures/particles/sparkles_main.dds";
const WARM = Color3.fromRGB(255, 214, 130);
const CHALK = Color3.fromRGB(214, 206, 192);
/** The camera moves back into place this quickly. */
const CAMERA_SPRING = 170;
const CAMERA_DAMPING = 17;
const MOST_NUDGE = 0.9;
const MOST_ROLL = 4;
/** Coming down faster than this, in studs a second, ends in a thud. */
const FALLS = -9;

type Contact = Extract<FightEvent, { kind: "contact" }>;

function visual(name: string, size: Vector3, color: Color3, seconds: number): Part {
	const part = new Instance("Part");
	part.Name = name;
	part.Size = size;
	part.Color = color;
	part.Material = Enum.Material.Neon;
	part.Anchored = true;
	part.CanCollide = false;
	part.CanQuery = false;
	part.CanTouch = false;
	part.CastShadow = false;
	part.Parent = Workspace;
	TweenService.Create(part, new TweenInfo(seconds), { Transparency: 1 }).Play();
	Debris.AddItem(part, seconds + 0.05);
	return part;
}

interface Puff {
	readonly texture: string;
	readonly color: Color3;
	readonly count: number;
	readonly size: number;
	readonly speed: number;
	readonly seconds: number;
	readonly glow?: number;
	readonly fall?: number;
}

function puff(at: Vector3, way: Vector3, look: Puff): void {
	const holder = new Instance("Attachment");
	holder.WorldPosition = at;
	const emitter = new Instance("ParticleEmitter");
	emitter.Enabled = false;
	emitter.Texture = look.texture;
	emitter.Color = new ColorSequence(look.color);
	emitter.LightEmission = look.glow ?? 0;
	emitter.Size = new NumberSequence(look.size, look.glow !== undefined ? 0 : look.size * 2.4);
	emitter.Transparency = new NumberSequence(look.glow !== undefined ? 0 : 0.55, 1);
	emitter.Lifetime = new NumberRange(look.seconds * 0.6, look.seconds);
	emitter.Speed = new NumberRange(look.speed * 0.4, look.speed);
	emitter.SpreadAngle = new Vector2(50, 50);
	emitter.Drag = 4;
	emitter.Rotation = new NumberRange(0, 360);
	emitter.Acceleration = new Vector3(0, -(look.fall ?? 0), 0);
	emitter.Parent = holder;
	holder.Parent = Workspace.Terrain;
	// Particles leave along the attachment's up direction.
	if (way.Magnitude > 0.1) {
		holder.WorldCFrame = CFrame.lookAt(at, at.add(way)).mul(CFrame.Angles(math.rad(-90), 0, 0));
	}
	emitter.Emit(look.count);
	Debris.AddItem(holder, look.seconds + 0.2);
}

const dust = (count: number, size: number): Puff => ({
	texture: DUST,
	color: CHALK,
	count,
	size,
	speed: 7,
	seconds: 0.45,
});
const sparks = (count: number, color = WARM): Puff => ({
	texture: SPARK,
	color,
	count,
	size: 0.4,
	speed: 17,
	seconds: 0.32,
	glow: 1,
	fall: 40,
});

export class Impact {
	private fighters = new Map<string, FighterView>();
	private nudge = Vector3.zero;
	private drift = Vector3.zero;
	private roll = 0;
	private rollSpeed = 0;
	private readonly haptics = new Map<Enum.HapticEffectType, HapticEffect>();
	/** A hit came from this direction. */
	public onStruck: (from: Vector3, heavy: boolean) => void = () => {};
	/** The player's own strike was stopped by a guard, or did something else worth a word. */
	public onWord: (id: string, word: string) => void = () => {};

	constructor() {
		loadSounds();
		waitForRemote(RemoteName.Effect).OnClientEvent.Connect((name) => {
			if ((name as EffectName) !== "alarm") return;
			// Three rings, heard everywhere.
			for (let i = 0; i < 3; i++) task.delay(i * 0.8, () => playEverywhere("alarm"));
		});
		RunService.BindToRenderStep("FightCamera", Enum.RenderPriority.Camera.Value + 1, (dt: number) =>
			this.moveCamera(dt),
		);
	}

	public refresh(fighters: ReadonlyArray<FighterView>): void {
		this.fighters.clear();
		for (const each of fighters) this.fighters.set(each.id, each);
	}

	public tell(event: FightEvent): void {
		if (event.kind === "contact") this.contact(event);
		else if (event.kind === "shot") this.shot(event);
		else {
			const who = this.fighters.get(event.id);
			const at = who?.root?.Position;
			if (who === undefined || at === undefined) return;
			if (event.kind === "strike" && !this.isMe(event.id))
				this.swing(who, event.weapon, event.strike, event.seconds);
			else if (event.kind === "reload") {
				playAt(event.gun === "pistol" ? "reload pistol" : "reload shotgun", at);
				task.delay(event.seconds * 0.7, () => playAt("reload pistol", at, 1, 1.25));
			} else if (event.kind === "step") {
				playAt("step", at);
				puff(at.sub(new Vector3(0, 2.6, 0)), event.way.mul(-1), dust(5, 0.7));
			} else if (event.kind === "aim") this.glint(who, event.seconds);
		}
	}

	private isMe(id: string): boolean {
		const who = this.fighters.get(id);
		return who !== undefined && who.mine && who.slot === 0;
	}

	/** The whoosh and the streak behind a swing. Your own is drawn the moment you press. */
	public swing(who: FighterView, weapon: MeleeId, strike: Strike, seconds: number): void {
		const root = who.root;
		if (root === undefined || who.model === undefined) return;
		const noise: NoiseName = strike === "heavy" ? "swing heavy" : weapon === "fists" ? "swing light" : "swing long";
		task.delay(math.max(0, seconds - 0.1), () => {
			if (who.model === undefined || root.Parent === undefined) return;
			playAt(noise, root.Position);
			this.streak(who.model, weapon, strike);
		});
	}

	private streak(model: Model, weapon: MeleeId, strike: Strike): void {
		const pieces = model.FindFirstChild("Weapon")?.GetChildren() as Array<BasePart> | undefined;
		const holder = weapon === "fists" ? model.FindFirstChild("RightHand") : pieces?.[0];
		if (holder === undefined || !holder.IsA("BasePart")) return;
		const half = weapon === "fists" ? 0.35 : holder.Size.Y / 2;
		const low = new Instance("Attachment");
		const high = new Instance("Attachment");
		low.Position = new Vector3(0, weapon === "fists" ? -half : half * 0.1, 0);
		high.Position = new Vector3(0, half, 0);
		const trail = new Instance("Trail");
		trail.Attachment0 = low;
		trail.Attachment1 = high;
		trail.Color = new ColorSequence(strike === "heavy" ? WARM : Color3.fromRGB(240, 240, 240));
		trail.Transparency = new NumberSequence(strike === "heavy" ? 0.45 : 0.68, 1);
		trail.LightEmission = 0.4;
		trail.Lifetime = 0.13;
		trail.MinLength = 0.02;
		for (const each of [low, high, trail]) {
			each.Parent = holder;
			Debris.AddItem(each, 0.45);
		}
		task.delay(0.2, () => (trail.Enabled = false));
	}

	private contact(event: Contact): void {
		const { id, by, contact, weapon, heavy, at, push, armored, down } = event;
		const mine = this.isMe(id);
		const byMe = this.isMe(by);
		const metal = weapon === "crowbar";
		if (contact === "blocked") {
			playAt(metal ? "block metal" : weapon === "bat" ? "block wood" : "block hands", at);
			puff(at, push.mul(-1), metal ? sparks(7) : dust(4, 0.5));
			if (byMe) this.onWord(id, "Blocked");
		} else if (contact === "parried") {
			playAt("parry", at);
			puff(at, push.mul(-1), sparks(16, Color3.fromRGB(190, 226, 255)));
			if (mine || byMe) this.onWord(id, "Parry!");
		} else if (contact === "broken") {
			playAt("break", at);
			puff(at, push, sparks(12));
			puff(at, push, dust(8, 0.8));
			if (mine || byMe) this.onWord(id, "Guard broken");
		} else {
			this.hitSound(event);
			puff(at, push, dust(heavy ? 11 : 6, heavy ? 0.9 : 0.55));
			if (heavy) puff(at, push, sparks(6, CHALK));
			if (armored && byMe) this.onWord(id, "Armor");
			this.flash(id);
		}
		if (down) {
			const root = this.fighters.get(id)?.root;
			if (root !== undefined) task.spawn(() => this.watchLanding(root, mine));
		}
		const full = contact === "hit" || contact === "broken";
		if (mine) {
			this.shake(push, (heavy ? 13 : 7) * (full ? 1 : 0.5), heavy ? 60 : 30);
			this.buzz(heavy);
			if (full) this.onStruck(push.mul(-1), heavy);
		} else if (byMe) {
			this.shake(push, (heavy ? 6 : 2.6) * (isGun(weapon) ? 0.4 : 1), heavy ? 24 : 9);
			this.buzz(false);
		}
	}

	/** A thud where they really come down, and a smaller one if they bounce. */
	private watchLanding(root: BasePart, mine: boolean): void {
		const began = os.clock();
		let before = root.Position.Y;
		let falling = false;
		let landed = 0;
		while (landed < 2 && os.clock() - began < 2.5) {
			const seconds = task.wait(0.05);
			if (root.Parent === undefined) return;
			const speed = (root.Position.Y - before) / seconds;
			before = root.Position.Y;
			if (speed < FALLS) falling = true;
			else if (falling && speed > FALLS / 3) {
				falling = false;
				landed++;
				const share = landed === 1 ? 1 : 0.45;
				playAt("fall", root.Position, share, landed === 1 ? 1 : 1.2);
				puff(
					root.Position.sub(new Vector3(0, 0.5, 0)),
					Vector3.yAxis,
					dust(landed === 1 ? 14 : 5, 1.1 * share + 0.2),
				);
				if (mine) this.shake(new Vector3(0, -1, 0), 11 * share, 26 * share);
			}
		}
	}

	private hitSound({ weapon, heavy, at }: Contact): void {
		if (weapon === "fists") playAt(heavy ? "punch heavy" : "punch", at);
		else {
			playAt("thump", at, heavy ? 1.25 : 1, heavy ? 0.85 : 1);
			if (weapon === "bat") playAt("wood crack", at, heavy ? 1 : 0.6);
			else if (weapon === "crowbar") playAt("block metal", at, 0.45, 0.8);
		}
	}

	private shot({ id, gun, from, ends, solid }: Extract<FightEvent, { kind: "shot" }>): void {
		const big = gun === "shotgun";
		playAt(big ? "shotgun" : "pistol", from);
		task.delay(0.35, () => playAt("shells", from.sub(new Vector3(0, 3, 0))));
		const first = ends[0] ?? from;
		const way = first.sub(from);
		if (!isCalm()) {
			const size = big ? 1.1 : 0.7;
			const flash = visual("Flash", new Vector3(size, size, size * 1.6), WARM, 0.06);
			flash.CFrame = CFrame.lookAt(from, from.add(way.Magnitude > 0.1 ? way : Vector3.zAxis));
			const light = new Instance("PointLight");
			light.Color = WARM;
			light.Range = big ? 18 : 13;
			light.Brightness = 3;
			light.Parent = flash;
		}
		puff(from, way, { ...dust(big ? 8 : 4, 0.4), speed: 9 });
		ends.forEach((to, index) => {
			const along = to.sub(from);
			if (along.Magnitude > 1) {
				const tracer = visual("Tracer", new Vector3(0.06, 0.06, along.Magnitude), WARM, 0.09);
				tracer.Transparency = 0.35;
				tracer.CFrame = CFrame.lookAt(from.add(along.div(2)), to);
			}
			if (!solid[index]) return;
			puff(to, along.mul(-1), dust(5, 0.45));
			puff(to, along.mul(-1), sparks(4));
			if (index === 0) playAt("bullet wall", to);
		});
		if (!this.isMe(id)) return;
		this.shake(way.Magnitude > 0.1 ? way.Unit.mul(-1) : Vector3.zero, big ? 8 : 4.5, big ? 26 : 12);
		this.buzz(big);
	}

	/** Someone other than a player is about to fire: a small light where the gun is, before the shot. */
	private glint(who: FighterView, seconds: number): void {
		const hand = who.model?.FindFirstChild("RightHand") as BasePart | undefined;
		if (hand === undefined || who.mine) return;
		const light = new Instance("BillboardGui");
		light.Size = UDim2.fromScale(1.1, 1.1);
		light.StudsOffset = new Vector3(0, 0.6, 0);
		light.LightInfluence = 0;
		light.AlwaysOnTop = true;
		light.Adornee = hand;
		const dot = new Instance("Frame");
		dot.AnchorPoint = new Vector2(0.5, 0.5);
		dot.Position = UDim2.fromScale(0.5, 0.5);
		dot.Size = UDim2.fromScale(0.15, 0.15);
		dot.BackgroundColor3 = Color3.fromRGB(255, 96, 72);
		dot.Parent = light;
		const corner = new Instance("UICorner");
		corner.CornerRadius = new UDim(0.5, 0);
		corner.Parent = dot;
		light.Parent = Players.LocalPlayer.FindFirstChild("PlayerGui");
		TweenService.Create(dot, new TweenInfo(seconds), { Size: UDim2.fromScale(0.8, 0.8) }).Play();
		Debris.AddItem(light, seconds);
	}

	/** A blink of light on whoever was hit, so it reads on a small screen. */
	private flash(id: string): void {
		const model = this.fighters.get(id)?.model;
		if (model === undefined || isCalm()) return;
		const glow = new Instance("Highlight");
		glow.FillColor = Color3.fromRGB(255, 244, 226);
		glow.FillTransparency = 0.8;
		glow.OutlineTransparency = 1;
		glow.DepthMode = Enum.HighlightDepthMode.Occluded;
		glow.Adornee = model;
		glow.Parent = Players.LocalPlayer.FindFirstChild("PlayerGui");
		Debris.AddItem(glow, 0.08);
	}

	// ── The player's own body ──────────────────────────────────────────────

	private shake(way: Vector3, speed: number, roll: number): void {
		if (isCalm()) return;
		this.drift = this.drift.add(way.mul(speed));
		this.rollSpeed += roll * (math.random() < 0.5 ? 1 : -1);
	}

	/** Moves and tilts only. Turning it would steer the camera for good. */
	private moveCamera(dt: number): void {
		const step = math.min(dt, 1 / 30);
		const { nudge, roll } = this;
		this.drift = this.drift.add(nudge.mul(-CAMERA_SPRING).sub(this.drift.mul(CAMERA_DAMPING)).mul(step));
		this.nudge = nudge.add(this.drift.mul(step));
		this.rollSpeed += (-CAMERA_SPRING * roll - CAMERA_DAMPING * this.rollSpeed) * step;
		this.roll = math.clamp(roll + this.rollSpeed * step, -MOST_ROLL, MOST_ROLL);
		if (this.nudge.Magnitude > MOST_NUDGE) this.nudge = this.nudge.Unit.mul(MOST_NUDGE);
		if (this.nudge.Magnitude < 0.004 && math.abs(this.roll) < 0.02) return;
		const camera = Workspace.CurrentCamera;
		if (camera === undefined) return;
		camera.CFrame = camera.CFrame.add(this.nudge).mul(CFrame.Angles(0, 0, math.rad(this.roll)));
	}

	private buzz(strong: boolean): void {
		if (isCalm()) return;
		const kind = strong ? Enum.HapticEffectType.GameplayExplosion : Enum.HapticEffectType.GameplayCollision;
		let haptic = this.haptics.get(kind);
		if (haptic === undefined) {
			haptic = new Instance("HapticEffect");
			haptic.Type = kind;
			haptic.Parent = Workspace;
			this.haptics.set(kind, haptic);
		}
		haptic.Play();
	}
}
