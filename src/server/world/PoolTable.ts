/** The balls on one of the tables in a family's own hall, and everything that happens to them. */

import { makeBall } from "server/world/PoolSet";
import { Glide } from "shared/glide";
import { Ball, EIGHT, Flat, Result, Roll, SIDE, Stroke, unit, WHITE } from "shared/family/pool/physics";
import { STRIKES_AFTER } from "shared/family/pool/stance";
import { PoolRoll } from "shared/family/pool/view";

/** Somebody left in the middle of a game. */
export const AT_REST: ReadonlyArray<Ball> = [
	{ id: WHITE, x: -0.4, z: 2.9 },
	{ id: 3, x: -1.25, z: -1.9 },
	{ id: 5, x: 1.5, z: 1.1 },
	{ id: EIGHT, x: 0.35, z: -2.6 },
	{ id: 10, x: 0.9, z: -3.3 },
	{ id: 12, x: -1.7, z: 0.8 },
	{ id: 14, x: 0.2, z: 0.3 },
];
/** Under the cloth, where nobody sees them. */
const PUT_AWAY = -0.42;
const LOUD = 13;

function lying({ turn = [1, 0, 0, 0] }: Ball): CFrame {
	const [w, x, y, z] = turn;
	return new CFrame(0, 0, 0, x, y, z, w);
}

export class PoolTable {
	private readonly balls = new Map<number, Model>();
	private layout: ReadonlyArray<Ball> = AT_REST;
	private turns = 0;

	constructor(
		/** The middle of the table, at the height of a ball's middle. */
		public readonly middle: Vector3,
		private readonly parent: Instance,
		private readonly screens: RemoteEvent,
		private readonly glides: (list: ReadonlyArray<Glide>) => void,
	) {
		// Cutting the first set takes a moment, and nobody has to wait for that.
		task.spawn(() => {
			for (let id = 0; id < 16; id++) {
				const ball = makeBall(id);
				ball.Parent = parent;
				this.balls.set(id, ball);
			}
			this.show(this.layout);
		});
	}

	private at({ x, z }: Flat, y = 0): Vector3 {
		return this.middle.add(new Vector3(x, y, z));
	}

	/** Lays the balls out like this, at once. Everything else is put away. */
	public show(balls: ReadonlyArray<Ball>): void {
		this.turns += 1;
		this.layout = balls;
		if (this.parent.Parent === undefined) return;
		for (const [id, thing] of this.balls) {
			const ball = balls.find((each) => each.id === id);
			const spot = ball !== undefined ? this.at(ball) : this.at({ x: 0, z: 0 }, PUT_AWAY);
			thing.PivotTo(new CFrame(spot).mul(ball !== undefined ? lying(ball) : new CFrame()));
		}
	}

	public ballOf(id: number): Model | undefined {
		return this.balls.get(id);
	}

	/** One ball, slid to somewhere else by a hand. */
	public slide(to: Ball, seconds: number): void {
		const from = this.layout.find(({ id }) => id === to.id);
		const thing = this.balls.get(to.id);
		if (from === undefined || thing === undefined) return;
		const way = [from, to].map((ball) => new CFrame(this.at(ball)).mul(lying(from)));
		this.glides([{ thing, after: 0, seconds, way, slows: true }]);
		const { turn } = from;
		this.settleAfter(
			seconds,
			this.layout.map((each) => (each.id === to.id ? { ...to, turn } : each)),
		);
	}

	public lying(): ReadonlyArray<Ball> {
		return this.layout;
	}

	/** Plays a shot for everybody to see, cue and all, and says what will have become of it. */
	public roll(stroke: Stroke, by?: Model): Result {
		const start = this.layout;
		const result = new Roll(start, stroke).finish();
		const things = new Array<PoolRoll["things"][number]>();
		for (const { id } of start) {
			const thing = this.balls.get(id);
			if (thing !== undefined) things.push({ id, thing });
		}
		const news: PoolRoll = {
			kind: "roll",
			middle: this.middle,
			things,
			balls: start,
			stroke,
			by,
			after: STRIKES_AFTER,
		};
		this.screens.FireAllClients(news);
		this.settleAfter(STRIKES_AFTER + result.seconds, result.left);
		return result;
	}

	/** The white ball leaves the table, and nearly the room. */
	public launch(stroke: Flat): Result {
		const way = unit(stroke);
		const start = this.layout;
		const white = start.find(({ id }) => id === WHITE);
		const thing = this.balls.get(WHITE);
		const left = start.filter(({ id }) => id !== WHITE);
		const seconds = 1.5;
		if (white !== undefined && thing !== undefined) {
			// Out over the nearest long side, where there is floor to land on.
			const out = way.x >= 0 ? 1 : -1;
			const spot = (far: number, y: number) =>
				new CFrame(this.at({ x: out * (SIDE + 0.4 + far), z: math.clamp(white.z + way.z * far, -4, 4) }, y));
			const over = [new CFrame(this.at(white)), spot(0, 0.35), spot(1, 1.4), spot(2, 0.6), spot(2.6, -3)];
			const floor = [spot(2.6, -3), spot(3, -2.4), spot(3.4, -3), spot(4.4, -3)];
			this.glides([
				{ thing, after: STRIKES_AFTER, seconds: 0.6, way: over, slows: false },
				{ thing, after: STRIKES_AFTER + 0.6, seconds: 0.9, way: floor, slows: true },
			]);
		}
		this.settleAfter(STRIKES_AFTER + seconds + 0.6, left);
		return { left, potted: [], pockets: [], first: undefined, reached: false, spread: 0, seconds };
	}

	private settleAfter(seconds: number, balls: ReadonlyArray<Ball>): void {
		this.turns += 1;
		const turn = this.turns;
		this.layout = balls;
		task.delay(seconds + 0.2, () => {
			if (this.turns === turn) this.show(balls);
		});
	}
}

/** Harder than anybody nervous likes to hear. */
export function isLoud({ x, z }: Flat): boolean {
	return math.sqrt(x * x + z * z) > LOUD;
}
