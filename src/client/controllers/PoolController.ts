/**
 * Playing pool. The server says who is on and what lies where; this draws the
 * balls rolling, and lets the player aim, pull the cue back and let go. The
 * whole shot is worked out here in exactly the same way, so nothing has to be
 * sent while it rolls.
 */

import { ClearView } from "client/clearView";
import { Cueing } from "client/combat/Cueing";
import { CueStick } from "client/cueStick";
import { pauseInput } from "client/input";
import { playPool } from "client/poolSounds";
import { isDrawn, showRobloxScreens } from "client/ui/curtain";
import { Hud } from "client/ui/Hud";
import { PoolHud } from "client/ui/PoolHud";
import {
	Ball,
	dot,
	EIGHT,
	END,
	FASTEST,
	Flat,
	long,
	minus,
	POCKETS,
	RADIUS,
	Roll,
	SIDE,
	sightAlong,
	Turned,
	unit,
	WHITE,
} from "shared/family/pool/physics";
import { Frame, hasRoomFor, HEAD_LINE, ownBalls, targetsOf } from "shared/family/pool/rules";
import { CUE_LONG } from "shared/family/pool/stance";
import { HARDEST, PoolAsk, PoolNews, PoolRoll, PoolView, SOFTEST } from "shared/family/pool/view";
import { RemoteName, waitForRemote } from "shared/remotes";

const RunService = game.GetService("RunService");
const UserInputService = game.GetService("UserInputService");
const Workspace = game.GetService("Workspace");

const FARTHEST = 130;
/** Seen from the aisle between the tables, so the long side fills a wide screen. */
const FROM_AISLE = new Vector3(6.4, 7.4, 0);
const TABLE_VIEW = 48;
/** Lower and wider while somebody else is on, because then it is them you want to see. */
const WATCHES = new Vector3(8.6, 4.9, 0);
const WATCHES_AT = new Vector3(-1.2, 0.7, 0);
const WATCH_VIEW = 58;
const NEAR_CORNER = 5.6;
const SHORT = 500;
/** Or right behind the white ball, the way whoever plays sees it. */
const BEHIND = 4.4;
const OVER = 1.9;
const CUE_VIEW = 52;
const USUAL_VIEW = 70;
const SWINGS = 7;
const DRIFTS = 3;
/** The Boss follows the aim this often, and not for less than a few degrees. */
const AIM_EVERY = 0.3;
const AIM_TURNED = math.cos(math.rad(6));
const AIM_MOVED = 0.4;
/** The first half of the pull is for touch, the rest for force. */
const POWER_CURVE = 1.7;
/** Pulled back less than this, it was only a twitch. */
const TWITCH = 0.04;
/** This much of the height of the screen is all of it. */
const PULL = 0.3;
/** A finger covers what it points at, so it only turns the cue a little. */
const TOUCH_TURN = 0.35;
const FINE_TURN = 0.12;
const KEY_TURN = math.rad(9);
const SINKS = 0.16;
const PUT_AWAY = -0.42;
/** Just over the wood, measured from the middle of a ball. */
const OVER_RAIL = 0.09;
const LEAVES_LINE = 1.5;
const GLANCE_LINE = 0.9;
const GRABS = 0.45;
const IN_THE_WAY = 4.5;
/** How far down the cue the view has to be free. */
const ALONG = 9;
const LINE = Color3.fromRGB(236, 228, 208);
const CALLED = Color3.fromRGB(226, 176, 84);
const BAD = Color3.fromRGB(210, 84, 70);

interface Rolling {
	readonly roll: Roll;
	readonly middle: Vector3;
	readonly things: Map<number, PVInstance>;
	readonly dropped: Map<number, number>;
	/** Until the cue gets there. */
	waits: number;
	readonly loud: number;
}
type Grip = "aim" | "pull" | "slide" | "white" | "tip";

function lying([w, x, y, z]: Turned): CFrame {
	return new CFrame(0, 0, 0, x, y, z, w);
}

function whiteOf({ balls }: Frame): Flat {
	return balls.find(({ id }) => id === WHITE) ?? { x: 0, z: HEAD_LINE };
}

function turned({ x, z }: Flat, angle: number): Flat {
	const [sin, cos] = [math.sin(angle), math.cos(angle)];
	return { x: x * cos - z * sin, z: x * sin + z * cos };
}

export class PoolController {
	private readonly remote = waitForRemote(RemoteName.Pool);
	private readonly screen = new PoolHud();
	private readonly sight = new ClearView();
	private readonly drawn = new Instance("Folder");
	private readonly line = this.stick(0.03, LINE, 0.2);
	private readonly after = this.stick(0.03, LINE, 0.35);
	private readonly glance = this.stick(0.02, LINE, 0.55);
	private readonly cue = new CueStick();
	private readonly ghost = this.round(RADIUS * 2, LINE, 0.6);
	private readonly ring = this.round(0.78, CALLED, 0.3);
	private rolling = new Array<Rolling>();
	private view: PoolView | undefined;
	private things = new Map<number, PVInstance>();
	private way: Flat = { x: 0, z: -1 };
	private white: Flat = { x: 0, z: 0 };
	private side = 0;
	private top = 0;
	private power = 0;
	private behind = false;
	private theirShot = false;
	private told: { readonly way: Flat; readonly white: Flat } | undefined;
	private sinceAim = 0;
	private called: number | undefined;
	/** What the finger or the mouse button that is down is doing. */
	private grip: { readonly kind: Grip; readonly input: InputObject; from: Vector3; moved: number } | undefined;

	constructor(
		private readonly hud: Hud,
		private readonly cues: Cueing,
	) {
		this.drawn.Name = "PoolAim";
		this.remote.OnClientEvent.Connect((news: PoolNews) => {
			if (news.kind === "roll") this.begin(news);
			else if (news.kind === "view") this.look(news);
			else this.leave();
		});
		const { leave, other, pad, tip, track, turnCamera } = this.screen;
		leave.Activated.Connect(() => this.send({ kind: "leave" }));
		other.Activated.Connect(() => this.send({ kind: this.view?.asleep === true ? "wake" : "again" }));
		turnCamera.Activated.Connect(() => {
			this.behind = !this.behind;
		});
		track.InputBegan.Connect((input) => this.hold("slide", input));
		tip.Activated.Connect(() => {
			pad.Visible = !pad.Visible;
		});
		pad.InputBegan.Connect((input) => {
			this.hold("tip", input);
			if (this.grip?.input === input) this.setTip(input.Position);
		});
		UserInputService.InputBegan.Connect((input, taken) => this.pressed(input, taken));
		UserInputService.InputChanged.Connect((input) => this.moved(input));
		UserInputService.InputEnded.Connect((input) => {
			const mouse = input.UserInputType === Enum.UserInputType.MouseButton1;
			const held = this.grip?.input;
			if (held !== undefined && (input === held || (mouse && held.UserInputType === input.UserInputType)))
				this.letGo();
		});
		RunService.RenderStepped.Connect((dt) => {
			this.draw(dt);
			if (this.view !== undefined) this.frame(this.view, dt);
		});
	}

	private send(ask: PoolAsk): void {
		this.remote.FireServer(ask);
	}

	// ── Balls ──────────────────────────────────────────────────────────────

	private begin({ after, balls, by, middle, stroke, things }: PoolRoll): void {
		const eye = Workspace.CurrentCamera?.CFrame.Position ?? Vector3.zero;
		if (middle.sub(eye).Magnitude > FARTHEST) return;
		const known = new Map<number, PVInstance>();
		for (const { id, thing } of things) {
			const here = thing as PVInstance | undefined;
			if (here !== undefined) known.set(id, here);
		}
		this.rolling = this.rolling.filter((each) => each.middle !== middle);
		// The arm and the ball count down together.
		if ((by as Model | undefined) !== undefined) this.cues.strike(by!);
		const roll = new Roll(balls, stroke);
		this.rolling.push({ roll, middle, things: known, dropped: new Map(), waits: after, loud: long(stroke) / 14 });
	}

	private draw(dt: number): void {
		if (this.rolling.size() === 0) return;
		this.rolling = this.rolling.filter((each) => {
			const { dropped, loud: hit, middle, roll, things } = each;
			if (each.waits > 0) {
				each.waits -= dt;
				if (each.waits <= 0) playPool("cue", middle, hit);
				return true;
			}
			for (const { kind, loud } of roll.advance(dt)) playPool(kind, middle, loud);
			let sinking = false;
			for (const { gone, id, turn, vx, vz, x, z } of roll.balls) {
				const thing = things.get(id);
				if (thing === undefined) continue;
				if (gone === undefined) {
					// Whatever lies still is already where it belongs.
					if (vx !== 0 || vz !== 0 || roll.isOver())
						thing.PivotTo(new CFrame(middle.X + x, middle.Y, middle.Z + z).mul(lying(turn)));
					continue;
				}
				const into = POCKETS[gone];
				const since = (dropped.get(id) ?? 0) + dt;
				dropped.set(id, since);
				const share = math.min(1, since / SINKS);
				if (share < 1) sinking = true;
				// Over the edge first, and then down.
				const flat = new Vector3(x, 0, z).Lerp(new Vector3(into.x, 0, into.z), math.min(1, share * 1.6));
				thing.PivotTo(
					new CFrame(middle.add(flat).add(new Vector3(0, PUT_AWAY * share * share, 0))).mul(lying(turn)),
				);
			}
			return !roll.isOver() || sinking;
		});
	}

	// ── At the table ───────────────────────────────────────────────────────

	private hint({ frame }: PoolView): string {
		const touch = this.screen.isTouch();
		if (frame.inHand !== "no")
			return frame.inHand === "head"
				? "Drag the white ball behind the line. Then aim."
				: "Drag the white ball where you want it. Then aim.";
		if (this.onEight(frame))
			return touch ? "Tap a pocket for the 8. Then shoot." : "Click a pocket for the 8. Then shoot.";
		return touch
			? "Drag to aim. Pull the cue down, let go."
			: "Point to aim. Hold, pull the mouse back and let go.";
	}

	private onEight(frame: Frame): boolean {
		return frame.groups !== undefined && ownBalls(frame, 0).size() === 0;
	}

	private look(view: PoolView): void {
		const first = this.view === undefined;
		const mine = view.phase === "yours" && this.view?.phase !== "yours";
		this.view = view;
		if (view.phase === "yours") this.theirShot = false;
		if (view.phase === "theirs") this.theirShot = true;
		this.screen.show(view, this.hint(view));
		if (mine) this.takeTurn(view.frame);
		// Only a ball in hand is where the player has put it.
		else if (view.phase === "yours" && view.frame.inHand === "no") this.white = whiteOf(view.frame);
		if (view.phase === "yours" && view.frame.inHand === "no") this.putBack(view);
		if (!first) return;
		this.behind = false;
		this.hud.setShown(false, "pool");
		pauseInput(true);
		showRobloxScreens(false);
		this.drawn.Parent = Workspace;
	}

	/** It may still be drawn where the player last carried it. */
	private putBack({ frame, middle }: PoolView): void {
		const { x, z } = whiteOf(frame);
		this.things.get(WHITE)?.PivotTo(new CFrame(middle.X + x, middle.Y, middle.Z + z));
	}

	private takeTurn(frame: Frame): void {
		this.grip = undefined;
		this.power = 0;
		this.side = 0;
		this.top = 0;
		this.called = undefined;
		this.told = undefined;
		this.screen.setTip(0, 0);
		this.white = whiteOf(frame);
		// Straight at something, to begin with.
		let near: Ball | undefined;
		for (const each of targetsOf(frame))
			if (near === undefined || long(minus(each, this.white)) < long(minus(near, this.white))) near = each;
		if (near !== undefined) this.way = unit(minus(near, this.white));
	}

	private leave(): void {
		if (this.view === undefined) return;
		this.view = undefined;
		this.grip = undefined;
		this.screen.hide();
		this.hud.setShown(true, "pool");
		pauseInput(false);
		showRobloxScreens(true);
		this.drawn.Parent = undefined;
		this.cue.hide();
		this.sight.reset();
		const camera = Workspace.CurrentCamera;
		if (camera === undefined) return;
		camera.CameraType = Enum.CameraType.Custom;
		camera.FieldOfView = USUAL_VIEW;
	}

	private balls(frame: Frame): ReadonlyArray<Ball> {
		return frame.balls.map((each) => (each.id === WHITE ? { ...each, ...this.white } : each));
	}

	private frame(view: PoolView, dt: number): void {
		const camera = Workspace.CurrentCamera;
		if (camera === undefined) return;
		const mine = view.phase === "yours";
		this.useKeys(dt);
		this.turnTo(camera, view, mine, dt);
		for (const part of this.drawn.GetChildren()) if (part.IsA("BasePart")) part.Transparency = 1;
		this.screen.setPower(this.power);
		if (mine) {
			this.aim(view);
			this.sendAim(view, dt);
		} else this.cue.hide();
	}

	/** Now and then, so the Boss is already standing there when the cue is let go. */
	private sendAim({ frame }: PoolView, dt: number): void {
		const { way, white } = this;
		this.sinceAim += dt;
		const { told } = this;
		const moved =
			told === undefined || dot(told.way, way) < AIM_TURNED || long(minus(told.white, white)) > AIM_MOVED;
		if (!moved || this.sinceAim < AIM_EVERY) return;
		this.sinceAim = 0;
		this.told = { way, white: { x: white.x, z: white.z } };
		const from = frame.inHand !== "no" ? this.told.white : undefined;
		this.send({ kind: "aim", stroke: { x: way.x, z: way.z, side: 0, top: 0 }, from });
	}

	private turnTo(camera: Camera, { body, frame, middle, phase }: PoolView, mine: boolean, dt: number): void {
		// A cinematic has the camera to itself.
		if (isDrawn()) return;
		const at = ({ x, z }: Flat, y: number) => middle.add(new Vector3(x, y, z));
		const aisle = middle.X < this.aisleX(middle) ? 1 : -1;
		// Whoever has just played, or is going to, is worth a look. Not in the middle of the player's own run.
		const reacts = phase === "after" && (this.theirShot || frame.turn === 1);
		const watches = phase === "theirs" || phase === "over" || (phase === "rolling" && this.theirShot) || reacts;
		let to = CFrame.lookAt(
			middle.add(new Vector3(FROM_AISLE.X * aisle, FROM_AISLE.Y, 0)),
			middle.add(new Vector3(0.35 * aisle, 0, 0)),
		);
		// A phone has less height to spare for what is on top of it.
		let wide = camera.ViewportSize.Y < SHORT ? TABLE_VIEW + 3 : TABLE_VIEW;
		if (this.behind && mine) {
			const { white, way } = this;
			const eye = at({ x: white.x - way.x * BEHIND, z: white.z - way.z * BEHIND }, OVER);
			to = CFrame.lookAt(eye, at({ x: white.x + way.x * 2.4, z: white.z + way.z * 2.4 }, 0));
			wide = CUE_VIEW;
		} else if (watches) {
			const over = (by: Vector3) => middle.add(new Vector3(by.X * aisle, by.Y, by.Z));
			const root = body?.FindFirstChild("HumanoidRootPart");
			const who = root?.IsA("BasePart") === true ? root.Position.sub(middle) : Vector3.zero;
			const [across, along] = [who.X * aisle, who.Z];
			// Somebody on this side of the table would only show their back. Then it looks at them from the corner.
			const near = across > SIDE;
			const from = new Vector3(
				WATCHES.X,
				WATCHES.Y,
				near ? (along > 0 ? -NEAR_CORNER : NEAR_CORNER) : along * -0.2,
			);
			const between = WATCHES_AT.Lerp(new Vector3(across, WATCHES_AT.Y + 0.5, along), near ? 0.62 : 0.4);
			to = CFrame.lookAt(over(from), over(between));
			wide = WATCH_VIEW;
		}
		const share = 1 - math.exp(-(mine ? SWINGS : DRIFTS) * dt);
		camera.CameraType = Enum.CameraType.Scriptable;
		camera.CFrame = camera.CFrame.Lerp(to, share);
		camera.FieldOfView += (wide - camera.FieldOfView) * share;
		// Along the cue, nobody belongs in front of the table, not even the Boss.
		const along = this.behind && mine;
		const seen = along
			? { x: this.white.x + this.way.x * ALONG, z: this.white.z + this.way.z * ALONG }
			: { x: SIDE * aisle, z: 0 };
		this.sight.look(camera.CFrame.Position, at(seen, 0), IN_THE_WAY, along ? "hidden" : "aside");
	}

	/** The two tables stand side by side, and the camera hangs between them. */
	private aisleX(middle: Vector3): number {
		return this.view?.aisle ?? middle.X + 1;
	}

	private useKeys(dt: number): void {
		const down = (key: Enum.KeyCode) => UserInputService.IsKeyDown(key);
		const turn =
			(down(Enum.KeyCode.Right) || down(Enum.KeyCode.D) ? 1 : 0) -
			(down(Enum.KeyCode.Left) || down(Enum.KeyCode.A) ? 1 : 0);
		if (turn === 0 || this.view?.phase !== "yours") return;
		const slow = down(Enum.KeyCode.LeftShift) ? 0.2 : 1;
		this.way = turned(this.way, turn * KEY_TURN * slow * dt);
	}

	// ── Hands ──────────────────────────────────────────────────────────────

	private isPress({ UserInputType }: InputObject): boolean {
		return UserInputType === Enum.UserInputType.MouseButton1 || UserInputType === Enum.UserInputType.Touch;
	}

	private hold(kind: Grip, input: InputObject): void {
		if (this.view?.phase !== "yours" || this.grip !== undefined || !this.isPress(input)) return;
		this.grip = { kind, input, from: input.Position, moved: 0 };
		if (kind !== "tip") this.screen.pad.Visible = false;
	}

	private pressed(input: InputObject, taken: boolean): void {
		if (this.view === undefined) return;
		if (input.KeyCode === Enum.KeyCode.V && !taken) this.behind = !this.behind;
		if (input.UserInputType === Enum.UserInputType.MouseButton2 && this.grip?.kind === "pull") {
			// Thought better of it.
			this.grip = undefined;
			this.power = 0;
		}
		if (taken || !this.isPress(input) || this.view.phase !== "yours") return;
		this.screen.pad.Visible = false;
		const { frame } = this.view;
		const spot = this.onCloth(input.Position);
		if (spot !== undefined && frame.inHand !== "no" && long(minus(spot, this.white)) < GRABS) {
			this.hold("white", input);
			return;
		}
		if (spot !== undefined && this.onEight(frame)) {
			const pocket = POCKETS.findIndex((each) => long(minus(each, spot)) < 0.6);
			if (pocket >= 0) {
				this.called = pocket;
				return;
			}
		}
		this.hold(input.UserInputType === Enum.UserInputType.Touch ? "aim" : "pull", input);
	}

	private moved(input: InputObject): void {
		if (this.view?.phase !== "yours") return;
		const { grip } = this;
		const mouse = input.UserInputType === Enum.UserInputType.MouseMovement;
		if (grip === undefined) {
			if (mouse && !this.behind) this.point(input.Position);
			return;
		}
		if (input !== grip.input && !(mouse && grip.input.UserInputType === Enum.UserInputType.MouseButton1)) return;
		const at = input.Position;
		const delta = at.sub(grip.from);
		if (grip.kind === "white") this.carry(at);
		else if (grip.kind === "tip") this.setTip(at);
		else if (grip.kind === "slide") {
			const { AbsolutePosition, AbsoluteSize } = this.screen.track;
			this.power = math.clamp((at.Y - math.max(grip.from.Y, AbsolutePosition.Y)) / (AbsoluteSize.Y * 0.8), 0, 1);
		} else if (grip.kind === "pull") this.drawBack(delta);
		else {
			// Around the white ball, a little at a time.
			grip.moved += delta.Magnitude;
			this.swing(grip.from, at);
			grip.from = at;
		}
	}

	/** Away from where the shot goes, as seen on the screen. */
	private drawBack(delta: Vector3): void {
		const camera = Workspace.CurrentCamera;
		if (camera === undefined || this.view === undefined) return;
		const [a, b] = [
			this.onScreen(this.white),
			this.onScreen({ x: this.white.x + this.way.x, z: this.white.z + this.way.z }),
		];
		const ahead = b.sub(a);
		if (ahead.Magnitude < 1) return;
		const back = -delta.X * ahead.Unit.X - delta.Y * ahead.Unit.Y;
		this.power = math.clamp(back / (camera.ViewportSize.Y * PULL), 0, 1);
	}

	private swing(from: Vector3, to: Vector3): void {
		const middle = this.onScreen(this.white);
		const [a, b] = [new Vector2(from.X, from.Y).sub(middle), new Vector2(to.X, to.Y).sub(middle)];
		if (this.behind) {
			this.way = turned(this.way, (to.X - from.X) * 0.0022);
			return;
		}
		if (a.Magnitude < 12 || b.Magnitude < 12) return;
		const angle = math.atan2(a.X * b.Y - a.Y * b.X, a.X * b.X + a.Y * b.Y);
		// Far from the ball is for the last hair's breadth.
		const reach = math.clamp(120 / b.Magnitude, FINE_TURN / TOUCH_TURN, 1);
		this.way = turned(this.way, angle * TOUCH_TURN * reach * this.facing());
	}

	/** The table is seen from either side, and turns the other way round on the screen. */
	private facing(): number {
		const at = this.onScreen(this.white);
		const right = this.onScreen({ x: this.white.x + 0.5, z: this.white.z }).sub(at);
		const near = this.onScreen({ x: this.white.x, z: this.white.z + 0.5 }).sub(at);
		return right.X * near.Y - right.Y * near.X >= 0 ? 1 : -1;
	}

	private letGo(): void {
		const { grip, view } = this;
		this.grip = undefined;
		if (grip === undefined || view?.phase !== "yours") return;
		if (grip.kind === "aim" && grip.moved < 8) this.point(grip.from);
		if (grip.kind !== "pull" && grip.kind !== "slide") return;
		const { power } = this;
		this.power = 0;
		if (power < TWITCH) return;
		this.shoot(view, power);
	}

	private shoot(view: PoolView, power: number): void {
		const { called, side, top, way, white } = this;
		const { frame } = view;
		const most = frame.breaks ? FASTEST : HARDEST;
		const speed = SOFTEST + (most - SOFTEST) * math.pow(power, POWER_CURVE);
		const pocket = this.onEight(frame) ? (called ?? this.likely(view)) : undefined;
		// Once is enough, whatever the server makes of it.
		this.view = { ...view, phase: "rolling", note: "" };
		this.screen.show(this.view, "");
		this.send({
			kind: "shoot",
			stroke: { x: way.x * speed, z: way.z * speed, side, top },
			from: frame.inHand !== "no" ? { x: white.x, z: white.z } : undefined,
			pocket,
		});
	}

	private onScreen({ x, z }: Flat): Vector2 {
		const camera = Workspace.CurrentCamera!;
		const middle = this.view?.middle ?? Vector3.zero;
		const [at] = camera.WorldToScreenPoint(middle.add(new Vector3(x, 0, z)));
		return new Vector2(at.X, at.Y);
	}

	/** What they point at, on the cloth. */
	private onCloth(at: Vector3): Flat | undefined {
		const camera = Workspace.CurrentCamera;
		if (camera === undefined || this.view === undefined) return undefined;
		const ray = camera.ScreenPointToRay(at.X, at.Y);
		if (ray.Direction.Y > -0.01) return undefined;
		const { middle } = this.view;
		const far = (middle.Y - ray.Origin.Y) / ray.Direction.Y;
		const spot = ray.Origin.add(ray.Direction.mul(far)).sub(middle);
		return { x: spot.X, z: spot.Z };
	}

	private point(at: Vector3): void {
		const spot = this.onCloth(at);
		if (spot === undefined) return;
		const way = minus(spot, this.white);
		if (long(way) > RADIUS) this.way = unit(way);
	}

	private carry(at: Vector3): void {
		const spot = this.onCloth(at);
		const frame = this.view?.frame;
		if (spot === undefined || frame === undefined) return;
		const behind = frame.inHand === "head" ? HEAD_LINE : -END + RADIUS;
		const kept = {
			x: math.clamp(spot.x, -SIDE + RADIUS, SIDE - RADIUS),
			z: math.clamp(spot.z, behind, END - RADIUS),
		};
		if (hasRoomFor(kept, frame.balls, frame.inHand)) this.white = kept;
	}

	private setTip(at: Vector3): void {
		const { AbsolutePosition, AbsoluteSize } = this.screen.pad;
		const middle = AbsolutePosition.add(AbsoluteSize.div(2));
		const [x, y] = [(at.X - middle.X) / (AbsoluteSize.X * 0.32), (middle.Y - at.Y) / (AbsoluteSize.Y * 0.32)];
		const off = math.max(1, math.sqrt(x * x + y * y));
		[this.side, this.top] = [x / off, y / off];
		this.screen.setTip(this.side, this.top);
	}

	/** The pocket the eight is heading for, if they do not say another. */
	private likely({ frame }: PoolView): number {
		const balls = this.balls(frame);
		const { ball, leaves } = sightAlong(balls, this.way) ?? {};
		const eight = balls.find(({ id }) => id === EIGHT);
		if (eight === undefined) return 0;
		const way = ball?.id === EIGHT && leaves !== undefined ? leaves : this.way;
		let best = 0;
		let most = -math.huge;
		POCKETS.forEach(({ mouth }, index) => {
			const straight = dot(unit(minus(mouth, eight)), way);
			if (straight > most) [best, most] = [index, straight];
		});
		return best;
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

	private round(wide: number, color: Color3, transparency: number): Part {
		const part = this.stick(wide, color, transparency);
		part.Shape = Enum.PartType.Ball;
		part.Size = Vector3.one.mul(wide);
		if (color !== CALLED) return part;
		part.Shape = Enum.PartType.Cylinder;
		part.Size = new Vector3(0.02, wide, wide);
		return part;
	}

	private show(part: BasePart): void {
		part.Transparency = part.GetAttribute("Shown") as number;
	}

	private lay(part: BasePart, from: Vector3, to: Vector3): void {
		const far = to.sub(from).Magnitude;
		if (far < 0.03) return;
		part.Size = new Vector3(part.Size.X, part.Size.Y, far);
		part.CFrame = CFrame.lookAt(from.Lerp(to, 0.5), to);
		this.show(part);
	}

	private aim(view: PoolView): void {
		const { frame, middle } = view;
		const { behind, power, side, top, way, white } = this;
		const balls = this.balls(frame);
		const sight = sightAlong(balls, way);
		if (sight === undefined) return;
		const at = ({ x, z }: Flat, y = 0) => middle.add(new Vector3(x, y, z));
		const ahead = new Vector3(way.x, 0, way.z);
		if (frame.inHand !== "no") this.showWhite(view, at(white));
		this.lay(this.line, at(white), at(sight.at));
		this.ghost.CFrame = new CFrame(at(sight.at));
		this.show(this.ghost);
		const { ball, glances, leaves } = sight;
		const allowed = frame.breaks || ball === undefined || targetsOf(frame).some(({ id }) => id === ball.id);
		for (const each of [this.line, this.after, this.ghost]) each.Color = allowed ? LINE : BAD;
		if (ball !== undefined && leaves !== undefined && glances !== undefined) {
			this.lay(this.after, at(ball), at(ball).add(new Vector3(leaves.x, 0, leaves.z).mul(LEAVES_LINE)));
			this.lay(
				this.glance,
				at(sight.at),
				at(sight.at).add(new Vector3(glances.x, 0, glances.z).mul(GLANCE_LINE)),
			);
		}
		if (this.onEight(frame)) {
			const pocket = POCKETS[this.called ?? this.likely(view)];
			this.ring.CFrame = new CFrame(at(pocket, OVER_RAIL)).mul(CFrame.Angles(0, 0, math.rad(90)));
			this.show(this.ring);
		}
		// The cue: where the tip is going to be, farther back the harder it gets, and a little up to clear the rail.
		const right = ahead.Cross(Vector3.yAxis);
		const touch = right.mul(side * RADIUS * 0.5).add(new Vector3(0, top * RADIUS * 0.5, 0));
		const tip = at(white)
			.add(touch)
			.sub(ahead.mul(RADIUS + 0.06 + power * 1.5));
		const back = tip.sub(ahead.mul(CUE_LONG)).add(new Vector3(0, behind ? 0.5 : 0.62, 0));
		this.cue.lay(tip, back);
	}

	/** The ball itself goes along while it is carried. The server puts it there for good. */
	private showWhite({ middle }: PoolView, at: Vector3): void {
		const near = this.things.get(WHITE);
		if (near?.Parent !== undefined && near.GetPivot().Position.sub(middle).Magnitude < 12) {
			near.PivotTo(new CFrame(at));
			return;
		}
		for (const each of Workspace.GetDescendants())
			if (each.Name === "PoolBall0" && each.IsA("Model") && each.GetPivot().Position.sub(middle).Magnitude < 7)
				this.things.set(WHITE, each);
	}
}
