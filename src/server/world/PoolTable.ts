/** One of the tables in a family's own hall, with the balls that are in play on it. */

import { Glide } from "shared/glide";
import { Ball, Flat, POCKETS, RADIUS, Result, Roll, WHITE } from "shared/family/pool/physics";
import { PoolRoll } from "shared/family/pool/view";

/** The three that always lie there when nobody is playing. */
export const AT_REST: ReadonlyArray<Ball> = [
	{ id: WHITE, x: -0.4, z: 3 },
	{ id: 1, x: -1.2, z: -2 },
	{ id: 4, x: 0.8, z: -2.8 },
];
const RED = Color3.fromRGB(150, 44, 40);
const GOLD = Color3.fromRGB(178, 134, 58);
const BLACK = Color3.fromRGB(24, 22, 24);
/** Inside the table, where nobody sees them. */
const PUT_AWAY = -0.8;
const FAST = 11;

export class PoolTable {
	private readonly balls = new Map<number, BasePart>();
	private layout: ReadonlyArray<Ball> = AT_REST;
	private turns = 0;

	constructor(
		/** The middle of the slate, at the height of a ball's middle. */
		public readonly middle: Vector3,
		parent: Instance,
		around: ReadonlyArray<BasePart>,
		private readonly screens: RemoteEvent,
		private readonly glides: (list: ReadonlyArray<Glide>) => void,
	) {
		for (const { id, x, z } of AT_REST) {
			const ball = around.find((each) => each.Position.sub(this.at({ x, z })).Magnitude < 1);
			if (ball !== undefined) this.balls.set(id, ball);
		}
		for (let id = 0; id < 8; id++) if (!this.balls.has(id)) this.balls.set(id, this.make(id, parent));
		// Two more pockets, halfway down the long sides.
		for (const { x, z } of POCKETS) {
			if (z !== 0) continue;
			const pocket = new Instance("Part");
			pocket.Name = "Pocket";
			pocket.Shape = Enum.PartType.Cylinder;
			pocket.Anchored = true;
			pocket.CanCollide = false;
			pocket.CanQuery = false;
			pocket.CanTouch = false;
			pocket.CastShadow = false;
			pocket.Size = new Vector3(0.2, 0.8, 0.8);
			pocket.Color = BLACK;
			pocket.Material = Enum.Material.SmoothPlastic;
			pocket.CFrame = new CFrame(this.at({ x, z }))
				.mul(new CFrame(0, -0.26, 0))
				.mul(CFrame.Angles(0, 0, math.rad(90)));
			pocket.Parent = parent;
		}
		this.show(AT_REST);
	}

	private make(id: number, parent: Instance): BasePart {
		const ball = new Instance("Part");
		ball.Name = "PoolBall";
		ball.Shape = Enum.PartType.Ball;
		ball.Anchored = true;
		ball.CanCollide = false;
		ball.CanQuery = false;
		ball.CanTouch = false;
		ball.CastShadow = false;
		ball.Size = Vector3.one.mul(RADIUS * 2);
		ball.Color = id === WHITE ? Color3.fromRGB(226, 220, 204) : id < 4 ? RED : id < 7 ? GOLD : BLACK;
		ball.Material = Enum.Material.SmoothPlastic;
		ball.Reflectance = 0.06;
		ball.Parent = parent;
		return ball;
	}

	private at({ x, z }: Flat, y = 0): Vector3 {
		return this.middle.add(new Vector3(x, y, z));
	}

	/** Lays the balls out like this, at once. Everything else is put away. */
	public show(balls: ReadonlyArray<Ball>): void {
		this.turns += 1;
		this.layout = balls;
		for (const [id, thing] of this.balls) {
			const ball = balls.find((each) => each.id === id);
			thing.CFrame = new CFrame(ball !== undefined ? this.at(ball) : this.at({ x: 0, z: 0 }, PUT_AWAY));
		}
	}

	public lying(): ReadonlyArray<Ball> {
		return this.layout;
	}

	/** Plays a shot for everybody to see, and says what will have become of it. */
	public roll(push: Flat): Result {
		const start = this.layout;
		const result = new Roll(start, push).finish();
		const things = new Array<PoolRoll["things"][number]>();
		for (const { id } of start) {
			const thing = this.balls.get(id);
			if (thing !== undefined) things.push({ id, thing });
		}
		const news: PoolRoll = { kind: "roll", middle: this.middle, things, balls: start, push };
		this.screens.FireAllClients(news);
		this.settleAfter(result.seconds, result.left);
		return result;
	}

	/** The white ball leaves the table, and nearly the room. */
	public launch(way: Flat): Result {
		const start = this.layout;
		const white = start.find(({ id }) => id === WHITE);
		const thing = this.balls.get(WHITE);
		const left = start.filter(({ id }) => id !== WHITE);
		const seconds = 1.5;
		if (white !== undefined && thing !== undefined) {
			// Out over the nearest long side, where there is floor to land on.
			const out = way.x >= 0 ? 1 : -1;
			const spot = (far: number, y: number) =>
				new CFrame(this.at({ x: out * (2.6 + far), z: math.clamp(white.z + way.z * far, -4, 4) }, y));
			const over = [new CFrame(this.at(white)), spot(0, 0.25), spot(1, 1.5), spot(2, 0.6), spot(2.6, -3)];
			const floor = [spot(2.6, -3), spot(3, -2.3), spot(3.4, -3), spot(4.4, -3)];
			this.glides([
				{ thing, after: 0, seconds: 0.6, way: over, slows: false },
				{ thing, after: 0.6, seconds: 0.9, way: floor, slows: true },
			]);
		}
		this.settleAfter(seconds + 0.6, left);
		return { left, potted: [], first: undefined, seconds };
	}

	private settleAfter(seconds: number, balls: ReadonlyArray<Ball>): void {
		this.turns += 1;
		const turn = this.turns;
		this.layout = balls;
		task.delay(seconds + 0.15, () => {
			if (this.turns === turn) this.show(balls);
		});
	}
}

/** Harder than anybody nervous likes to hear. */
export function isLoud({ x, z }: Flat): boolean {
	return math.sqrt(x * x + z * z) > FAST;
}
