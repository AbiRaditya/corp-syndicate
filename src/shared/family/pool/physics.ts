/**
 * Balls on one of the hall's tables, measured from the middle of the slate in
 * studs. The same start always gives the same end, on the server and on every
 * screen. So only the start is ever sent, and everybody watches the same shot.
 */

export interface Flat {
	readonly x: number;
	readonly z: number;
}
export interface Ball extends Flat {
	/** 0 is the white one, 1 to 3 are red, 4 to 6 are gold, and 7 is the black one. */
	readonly id: number;
}

export const WHITE = 0;
export const BLACK = 7;
export const RADIUS = 0.225;
/** As far as the middle of a ball gets before it is against the cushion. */
export const SIDE = 2.17;
export const END = 4.17;
export const POCKETS: ReadonlyArray<Flat> = [
	{ x: -2.4, z: -4.4 },
	{ x: 2.4, z: -4.4 },
	{ x: -2.5, z: 0 },
	{ x: 2.5, z: 0 },
	{ x: -2.4, z: 4.4 },
	{ x: 2.4, z: 4.4 },
];
/** How near the middle of a ball has to come to go in. The middle pockets are tighter. */
const CORNER_MOUTH = 0.52;
const MIDDLE_MOUTH = 0.45;
/** Studs a second lost every second, and the hardest anybody can hit one. */
export const FRICTION = 3.2;
export const FASTEST = 15;
const STOPPED = 0.06;
const STEP = 1 / 120;
const BALL_BOUNCE = 0.95;
const CUSHION_BOUNCE = 0.74;
/** Nothing rolls longer than this. */
const LONGEST = 12;

interface Rolling {
	readonly id: number;
	x: number;
	z: number;
	vx: number;
	vz: number;
	/** The pocket it went into. */
	gone?: number;
}

export interface Result {
	/** What is still on the table, and where. */
	readonly left: ReadonlyArray<Ball>;
	/** What went in, in that order. */
	readonly potted: ReadonlyArray<number>;
	/** The first ball the white one touched. */
	readonly first: number | undefined;
	readonly seconds: number;
}

/** One shot, a small step at a time. */
export class Roll {
	public readonly balls: ReadonlyArray<Rolling>;
	private readonly potted = new Array<number>();
	private first: number | undefined;
	private now = 0;
	private over = false;
	/** What is left of a step that did not fit into the last frame. */
	private rest = 0;

	/** The white ball sets off with this speed in studs a second. */
	constructor(balls: ReadonlyArray<Ball>, push: Flat) {
		this.balls = balls.map(({ id, x, z }) => ({
			...{ id, x, z },
			vx: id === WHITE ? push.x : 0,
			vz: id === WHITE ? push.z : 0,
		}));
	}

	public isOver(): boolean {
		return this.over;
	}

	/** For a screen: as much as fits into a frame. Tells how hard anything was hit. */
	public advance(dt: number): number {
		this.rest += math.min(dt, 0.1);
		let loudest = 0;
		while (this.rest >= STEP && !this.over) {
			loudest = math.max(loudest, this.step());
			this.rest -= STEP;
		}
		return loudest;
	}

	/** For the server: all of it at once. */
	public finish(): Result {
		while (!this.over) this.step();
		const left = this.balls.filter((each) => each.gone === undefined).map(({ id, x, z }): Ball => ({ id, x, z }));
		return { left, potted: this.potted, first: this.first, seconds: this.now };
	}

	private step(): number {
		const { balls } = this;
		let moving = false;
		let hit = 0;
		for (const ball of balls) {
			if (ball.gone !== undefined) continue;
			const speed = math.sqrt(ball.vx * ball.vx + ball.vz * ball.vz);
			if (speed < STOPPED) {
				ball.vx = 0;
				ball.vz = 0;
				continue;
			}
			moving = true;
			ball.x += ball.vx * STEP;
			ball.z += ball.vz * STEP;
			const kept = math.max(0, speed - FRICTION * STEP) / speed;
			ball.vx *= kept;
			ball.vz *= kept;
			this.drop(ball);
			if (ball.gone === undefined) this.cushion(ball);
		}
		for (let i = 0; i < balls.size(); i++)
			for (let j = i + 1; j < balls.size(); j++) hit = math.max(hit, this.meet(balls[i], balls[j]));
		this.now += STEP;
		if (!moving || this.now > LONGEST) this.over = true;
		return hit;
	}

	private drop(ball: Rolling): void {
		POCKETS.forEach(({ x, z }, index) => {
			const mouth = z === 0 ? MIDDLE_MOUTH : CORNER_MOUTH;
			const [dx, dz] = [ball.x - x, ball.z - z];
			if (ball.gone !== undefined || dx * dx + dz * dz > mouth * mouth) return;
			ball.gone = index;
			this.potted.push(ball.id);
		});
	}

	private cushion(ball: Rolling): void {
		if (math.abs(ball.x) > SIDE) {
			ball.x = SIDE * math.sign(ball.x);
			ball.vx = -math.abs(ball.vx) * math.sign(ball.x) * CUSHION_BOUNCE;
		}
		if (math.abs(ball.z) > END) {
			ball.z = END * math.sign(ball.z);
			ball.vz = -math.abs(ball.vz) * math.sign(ball.z) * CUSHION_BOUNCE;
		}
	}

	private meet(a: Rolling, b: Rolling): number {
		if (a.gone !== undefined || b.gone !== undefined) return 0;
		const [dx, dz] = [b.x - a.x, b.z - a.z];
		const square = dx * dx + dz * dz;
		if (square >= RADIUS * RADIUS * 4 || square === 0) return 0;
		const gap = math.sqrt(square);
		const [nx, nz] = [dx / gap, dz / gap];
		const apart = (RADIUS * 2 - gap) / 2;
		a.x -= nx * apart;
		a.z -= nz * apart;
		b.x += nx * apart;
		b.z += nz * apart;
		const closing = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
		if (closing <= 0) return 0;
		if (this.first === undefined && (a.id === WHITE || b.id === WHITE)) this.first = a.id === WHITE ? b.id : a.id;
		const push = (closing * (1 + BALL_BOUNCE)) / 2;
		a.vx -= nx * push;
		a.vz -= nz * push;
		b.vx += nx * push;
		b.vz += nz * push;
		return closing;
	}
}

// ── Looking along the cue ──────────────────────────────────────────────────

export const minus = (a: Flat, b: Flat): Flat => ({ x: a.x - b.x, z: a.z - b.z });
export const along = (a: Flat, way: Flat, far: number): Flat => ({ x: a.x + way.x * far, z: a.z + way.z * far });
export const dot = (a: Flat, b: Flat): number => a.x * b.x + a.z * b.z;
export const long = (a: Flat): number => math.sqrt(dot(a, a));
export function unit(a: Flat): Flat {
	const size = math.max(long(a), 0.0001);
	return { x: a.x / size, z: a.z / size };
}
export const onSlate = ({ x, z }: Flat): boolean => math.abs(x) <= SIDE && math.abs(z) <= END;

export interface Sight {
	/** Where the white ball is when it meets something. */
	readonly at: Flat;
	/** The ball it meets, and the way that one leaves. Missing for a cushion. */
	readonly ball?: Ball;
	readonly leaves?: Flat;
}

/** What the white ball meets first when it is sent this way. */
export function sightAlong(balls: ReadonlyArray<Ball>, way: Flat): Sight | undefined {
	const white = balls.find((each) => each.id === WHITE);
	if (white === undefined) return undefined;
	const toSide = way.x === 0 ? math.huge : ((way.x > 0 ? SIDE : -SIDE) - white.x) / way.x;
	const toEnd = way.z === 0 ? math.huge : ((way.z > 0 ? END : -END) - white.z) / way.z;
	let far = math.max(0, math.min(toSide, toEnd));
	let met: Ball | undefined;
	for (const ball of balls) {
		if (ball.id === WHITE) continue;
		const to = minus(ball, white);
		const ahead = dot(to, way);
		const off = dot(to, to) - ahead * ahead;
		const wide = RADIUS * 2;
		if (ahead <= 0 || off >= wide * wide) continue;
		const touches = ahead - math.sqrt(wide * wide - off);
		if (touches >= 0 && touches < far) [far, met] = [touches, ball];
	}
	const at = along(white, way, far);
	return met !== undefined ? { at, ball: met, leaves: unit(minus(met, at)) } : { at };
}
