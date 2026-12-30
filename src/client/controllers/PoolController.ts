/**
 * Playing pool. The server says who is on and what lies where; this draws the
 * balls rolling, and lets the player aim and hit. The whole shot is worked out
 * here in exactly the same way, so nothing has to be sent while it rolls.
 */

import { pauseInput } from "client/input";
import { Hud } from "client/ui/Hud";
import { PoolHud } from "client/ui/PoolHud";
import { FASTEST, Flat, POCKETS, RADIUS, Roll, sightAlong, unit, WHITE } from "shared/family/pool/physics";
import { PoolAsk, PoolNews, PoolRoll, PoolView, SOFTEST } from "shared/family/pool/view";
import { RemoteName, waitForRemote } from "shared/remotes";
import { RESIDENT_TAG } from "shared/tags";

const CollectionService = game.GetService("CollectionService");
const GuiService = game.GetService("GuiService");
const RunService = game.GetService("RunService");
const StarterGui = game.GetService("StarterGui");
const UserInputService = game.GetService("UserInputService");
const Workspace = game.GetService("Workspace");

const FARTHEST = 130;
/** Over the near end of the table, under the lamp. */
const EYE = new Vector3(0, 5.6, -9.4);
const LOOKS_AT = new Vector3(0, -0.6, 0.4);
const VIEW = 52;
const SWINGS_IN = 0.5;
/** From nothing to all of it, and back down again. */
const POWER_SECONDS = 1.25;
/** Small differences matter most when it is soft. */
const POWER_CURVE = 1.5;
const SINKS = 0.18;
const PUT_AWAY = -0.8;
const LEAVES_LINE = 1.3;
/** Whoever stands this close to the camera would fill the whole picture. */
const IN_THE_WAY = 5.5;
const LINE = Color3.fromRGB(236, 228, 208);
const WOOD = Color3.fromRGB(150, 116, 72);

interface Rolling {
	readonly roll: Roll;
	readonly middle: Vector3;
	readonly things: Map<number, BasePart>;
	readonly dropped: Map<number, number>;
}

export class PoolController {
	private readonly remote = waitForRemote(RemoteName.Pool);
	private readonly screen = new PoolHud();
	private readonly drawn = new Instance("Folder");
	private readonly line = this.stick(0.05, LINE, 0.25);
	private readonly after = this.stick(0.05, LINE, 0.45);
	private readonly cue = this.stick(0.13, WOOD, 0);
	private readonly ghost = this.ball();
	private rolling = new Array<Rolling>();
	private view: PoolView | undefined;
	private way: Flat = { x: 0, z: -1 };
	/** Since when the button is down. */
	private heldSince: number | undefined;
	private aiming: InputObject | undefined;
	private readonly faded = new Set<BasePart>();

	constructor(private readonly hud: Hud) {
		this.drawn.Name = "PoolAim";
		this.remote.OnClientEvent.Connect((news: PoolNews) => {
			if (news.kind === "roll") this.begin(news);
			else if (news.kind === "view") this.look(news);
			else this.leave();
		});
		this.screen.leave.Activated.Connect(() => this.send({ kind: "leave" }));
		this.screen.other.Activated.Connect(() => this.send({ kind: this.view?.asleep === true ? "wake" : "again" }));
		this.screen.shoot.InputBegan.Connect((input) => {
			if (this.isPress(input)) this.press();
		});
		UserInputService.InputBegan.Connect((input, taken) => {
			if (this.view === undefined || taken) return;
			if (input.UserInputType === Enum.UserInputType.Touch) this.aiming = input;
			else if (input.UserInputType === Enum.UserInputType.MouseButton1 || input.KeyCode === Enum.KeyCode.Space)
				this.press();
			if (this.aiming === input) this.point(input.Position);
		});
		UserInputService.InputChanged.Connect((input) => {
			if (this.view === undefined || this.heldSince !== undefined) return;
			const mouse = input.UserInputType === Enum.UserInputType.MouseMovement;
			if (mouse || input === this.aiming) this.point(input.Position);
		});
		UserInputService.InputEnded.Connect((input) => {
			if (input === this.aiming) this.aiming = undefined;
			else if (this.isPress(input) || input.KeyCode === Enum.KeyCode.Space) this.release();
		});
		RunService.RenderStepped.Connect((dt) => {
			this.draw(dt);
			if (this.view !== undefined) this.frame(this.view, dt);
		});
	}

	private isPress({ UserInputType }: InputObject): boolean {
		return UserInputType === Enum.UserInputType.MouseButton1 || UserInputType === Enum.UserInputType.Touch;
	}

	private send(ask: PoolAsk): void {
		this.remote.FireServer(ask);
	}

	// ── Balls ──────────────────────────────────────────────────────────────

	private begin({ balls, middle, push, things }: PoolRoll): void {
		const eye = Workspace.CurrentCamera?.CFrame.Position ?? Vector3.zero;
		if (middle.sub(eye).Magnitude > FARTHEST) return;
		const known = new Map<number, BasePart>();
		for (const { id, thing } of things) {
			const here = thing as BasePart | undefined;
			if (here !== undefined) known.set(id, here);
		}
		this.rolling = this.rolling.filter((each) => each.middle !== middle);
		this.rolling.push({ roll: new Roll(balls, push), middle, things: known, dropped: new Map() });
	}

	private draw(dt: number): void {
		if (this.rolling.size() === 0) return;
		this.rolling = this.rolling.filter(({ dropped, middle, roll, things }) => {
			roll.advance(dt);
			let sinking = false;
			for (const { gone, id, x, z } of roll.balls) {
				const thing = things.get(id);
				if (thing === undefined) continue;
				if (gone === undefined) {
					thing.CFrame = new CFrame(middle.X + x, middle.Y, middle.Z + z);
					continue;
				}
				const into = POCKETS[gone];
				const since = (dropped.get(id) ?? 0) + dt;
				dropped.set(id, since);
				const share = math.min(1, since / SINKS);
				if (share < 1) sinking = true;
				const at = new Vector3(x, 0, z).Lerp(new Vector3(into.x, PUT_AWAY, into.z), share);
				thing.CFrame = new CFrame(middle.add(at));
			}
			return !roll.isOver() || sinking;
		});
	}

	// ── At the table ───────────────────────────────────────────────────────

	private look(view: PoolView): void {
		const first = this.view === undefined;
		const mine = view.phase === "yours" && this.view?.phase !== "yours";
		this.view = view;
		this.screen.show(view);
		if (mine) {
			this.heldSince = undefined;
			// Straight at something, to begin with.
			const white = view.balls.find(({ id }) => id === WHITE);
			const red = view.balls.find(({ id }) => id > WHITE && id < 4) ?? view.balls.find(({ id }) => id !== WHITE);
			if (white !== undefined && red !== undefined) this.way = unit({ x: red.x - white.x, z: red.z - white.z });
		}
		if (!first) return;
		this.hud.setShown(false);
		pauseInput(true);
		GuiService.TouchControlsEnabled = false;
		StarterGui.SetCoreGuiEnabled(Enum.CoreGuiType.PlayerList, false);
		this.drawn.Parent = Workspace;
	}

	private leave(): void {
		if (this.view === undefined) return;
		this.view = undefined;
		this.heldSince = undefined;
		this.screen.hide();
		this.hud.setShown(true);
		pauseInput(false);
		GuiService.TouchControlsEnabled = true;
		StarterGui.SetCoreGuiEnabled(Enum.CoreGuiType.PlayerList, true);
		this.drawn.Parent = undefined;
		for (const part of this.faded) part.LocalTransparencyModifier = 0;
		this.faded.clear();
		const camera = Workspace.CurrentCamera;
		if (camera === undefined) return;
		camera.CameraType = Enum.CameraType.Custom;
		camera.FieldOfView = 70;
	}

	private frame(view: PoolView, dt: number): void {
		const camera = Workspace.CurrentCamera;
		if (camera === undefined) return;
		camera.CameraType = Enum.CameraType.Scriptable;
		const to = CFrame.lookAt(view.middle.add(EYE), view.middle.add(LOOKS_AT));
		const share = 1 - math.exp((-3 / SWINGS_IN) * dt);
		camera.CFrame = camera.CFrame.Lerp(to, share);
		camera.FieldOfView += (VIEW - camera.FieldOfView) * share;
		this.clearView(camera.CFrame.Position);
		const mine = view.phase === "yours";
		for (const part of [this.line, this.after, this.cue, this.ghost]) part.Transparency = 1;
		const power = this.power();
		this.screen.setPower(power);
		if (mine) this.aim(view, power);
	}

	/** Whoever happens to stand right in front of the camera is glass for a moment. */
	private clearView(eye: Vector3): void {
		const near = new Set<BasePart>();
		for (const model of CollectionService.GetTagged(RESIDENT_TAG)) {
			const root = model.FindFirstChild("HumanoidRootPart") as BasePart | undefined;
			const flat = root?.Position.sub(eye).mul(new Vector3(1, 0, 1)).Magnitude ?? math.huge;
			if (flat > IN_THE_WAY) continue;
			for (const part of model.GetDescendants()) if (part.IsA("BasePart")) near.add(part);
		}
		for (const part of this.faded) if (!near.has(part)) part.LocalTransparencyModifier = 0;
		this.faded.clear();
		for (const part of near) {
			part.LocalTransparencyModifier = 0.9;
			this.faded.add(part);
		}
	}

	/** The white ball goes where they point. */
	private point(at: Vector3): void {
		const { view } = this;
		const camera = Workspace.CurrentCamera;
		const white = view?.balls.find(({ id }) => id === WHITE);
		if (view === undefined || view.phase !== "yours" || camera === undefined || white === undefined) return;
		const ray = camera.ScreenPointToRay(at.X, at.Y);
		if (ray.Direction.Y > -0.01) return;
		const far = (view.middle.Y - ray.Origin.Y) / ray.Direction.Y;
		const spot = ray.Origin.add(ray.Direction.mul(far)).sub(view.middle);
		const [x, z] = [spot.X - white.x, spot.Z - white.z];
		if (math.abs(x) + math.abs(z) > RADIUS) this.way = unit({ x, z });
	}

	private press(): void {
		if (this.view?.phase === "yours" && this.heldSince === undefined) this.heldSince = os.clock();
	}

	private power(): number {
		if (this.heldSince === undefined) return 0;
		const turns = ((os.clock() - this.heldSince) / POWER_SECONDS) % 2;
		return turns <= 1 ? turns : 2 - turns;
	}

	private release(): void {
		const { view, way } = this;
		if (this.heldSince === undefined) return;
		const speed = SOFTEST + (FASTEST - SOFTEST) * math.pow(this.power(), POWER_CURVE);
		this.heldSince = undefined;
		if (view?.phase !== "yours") return;
		// Once is enough, whatever the server makes of it.
		this.view = { ...view, phase: "rolling" };
		this.screen.show(this.view);
		this.send({ kind: "shoot", x: way.x * speed, z: way.z * speed });
	}

	// ── What is drawn ──────────────────────────────────────────────────────

	private stick(wide: number, color: Color3, transparency: number): Part {
		const part = new Instance("Part");
		part.Anchored = true;
		part.CanCollide = false;
		part.CanQuery = false;
		part.CanTouch = false;
		part.CastShadow = false;
		part.Size = new Vector3(wide, wide, 1);
		part.Color = color;
		part.Material = Enum.Material.SmoothPlastic;
		part.Transparency = transparency;
		part.SetAttribute("Shown", transparency);
		part.Parent = this.drawn;
		return part;
	}

	private ball(): Part {
		const part = this.stick(RADIUS * 2, LINE, 0.65);
		part.Shape = Enum.PartType.Ball;
		part.Size = Vector3.one.mul(RADIUS * 2);
		return part;
	}

	private lay(part: BasePart, from: Vector3, to: Vector3): void {
		const far = to.sub(from).Magnitude;
		if (far < 0.05) return;
		part.Size = new Vector3(part.Size.X, part.Size.Y, far);
		part.CFrame = CFrame.lookAt(from.Lerp(to, 0.5), to);
		part.Transparency = part.GetAttribute("Shown") as number;
	}

	private aim({ balls, middle }: PoolView, power: number): void {
		const white = balls.find(({ id }) => id === WHITE);
		const sight = sightAlong(balls, this.way);
		if (white === undefined || sight === undefined) return;
		const at = ({ x, z }: Flat, y = 0) => middle.add(new Vector3(x, y, z));
		const ahead = new Vector3(this.way.x, 0, this.way.z);
		this.lay(this.line, at(white), at(sight.at));
		this.ghost.CFrame = new CFrame(at(sight.at));
		this.ghost.Transparency = this.ghost.GetAttribute("Shown") as number;
		if (sight.ball !== undefined && sight.leaves !== undefined) {
			const { x, z } = sight.leaves;
			this.lay(this.after, at(sight.ball), at(sight.ball).add(new Vector3(x, 0, z).mul(LEAVES_LINE)));
		}
		// Farther back the harder it is going to be.
		const tip = at(white, 0.12).sub(ahead.mul(0.4 + power * 1.4));
		this.lay(this.cue, tip, tip.sub(ahead.mul(5)).add(new Vector3(0, 0.7, 0)));
	}
}
