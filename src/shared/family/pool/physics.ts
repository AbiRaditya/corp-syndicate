/**
 * Balls on one of the hall's tables, measured from the middle of the slate in
 * studs. A ball slides until it rolls, keeps whatever spin it was given, and
 * takes it into the next ball and off the next cushion. The same start always
 * gives the same end, on the server and on every screen, so only the start is
 * ever sent and everybody watches the same shot.
 */

export interface Flat {
	readonly x: number;
	readonly z: number;
}
export interface Ball extends Flat {
	/** 0 is the white one, 1 to 7 are solid, 8 is the black one, and 9 to 15 are striped. */
	readonly id: number;
	/** Which way up it lies, as a quaternion: w, x, y, z. */
	readonly turn?: Turned;
}
export type Turned = readonly [number, number, number, number];
/** How somebody hits the white ball. */
export interface Stroke extends Flat {
	/** Off the middle of the ball, from -1 to 1: right of it, and above it. */
	readonly side: number;
	readonly top: number;
}

export const WHITE = 0;
export const EIGHT = 8;
/** A seven-foot table, twice as long as it is wide. Balls a hair larger than life, to be seen on a phone. */
export const RADIUS = 0.14;
export const SIDE = 2.2;
export const END = 4.4;
/** From the middle to the outside of the rails. */
export const OUTER: Flat = { x: 3, z: 5 };
/** One g in studs, on a table this size. The rest is what has been measured on real ones. */
const GRAVITY = 34;
const SLIDES = 0.2 * GRAVITY;
/** Twice as slow a cloth as a championship has. Nobody wants to wait for the last inch. */
export const ROLLS = 0.022 * GRAVITY;
/** Side spin wears off by itself, in radians a second every second. */
const SPIN_WEARS = 15;
/** A break from somebody who means it. Anything but a break stays well under this. */
export const FASTEST = 28;
const STOPPED = 0.035;
const STEP = 1 / 240;
/** Nothing moves farther than this at once, or it would go straight through another ball. */
const LONGEST_STEP = RADIUS * 0.42;
const BALL_BOUNCE = 0.95;
const CUSHION_BOUNCE = 0.82;
const CUSHION_GRIP = 0.16;
/** How much of its forward roll a ball keeps when a cushion throws it back. */
const ROLL_KEPT = 0.22;
/** The farthest off the middle a tip still holds, as a share of the ball. */
const OFF_MIDDLE = 0.5;
const LONGEST = 16;

// ── The table ──────────────────────────────────────────────────────────────

/** Along the cushions, from the corner and from the middle, to where a pocket begins: a little over two balls wide. */
const CORNER_CUT = 0.435;
const MIDDLE_CUT = 0.335;
const JAW = 0.4;

export interface Pocket extends Flat {
	/** Where a ball has to be aimed at. */
	readonly mouth: Flat;
	/** A ball whose middle is this near has gone in. */
	readonly drop: number;
	readonly middle: boolean;
}
/** Just inside the hole everybody can see, which is 0.34 wide. */
const DROP = 0.32;
const corner = (x: number, z: number): Pocket => ({
	...{ x: x * (SIDE + 0.17), z: z * (END + 0.17), drop: DROP, middle: false },
	mouth: { x: x * (SIDE - 0.05), z: z * (END - 0.05) },
});
const halfway = (x: number): Pocket => ({
	...{ x: x * (SIDE + 0.33), z: 0, drop: DROP, middle: true },
	mouth: { x: x * SIDE, z: 0 },
});
export const POCKETS: ReadonlyArray<Pocket> = [
	...[corner(-1, -1), corner(1, -1), corner(-1, 1), corner(1, 1)],
	...[halfway(-1), halfway(1)],
];

export interface Wall {
	readonly from: Flat;
	readonly to: Flat;
}
/** The noses of the six cushions, and the two sides of every pocket. */
export const WALLS: ReadonlyArray<Wall> = (() => {
	const out = new Array<Wall>();
	const jaw = (x: number, z: number, dx: number, dz: number) =>
		out.push({ from: { x, z }, to: { x: x + dx * JAW, z: z + dz * JAW } });
	for (const x of [-1, 1]) {
		for (const z of [-1, 1]) {
			out.push({ from: { x: x * SIDE, z: z * MIDDLE_CUT }, to: { x: x * SIDE, z: z * (END - CORNER_CUT) } });
			jaw(x * SIDE, z * (END - CORNER_CUT), x * 0.77, z * 0.64);
			jaw(x * (SIDE - CORNER_CUT), z * END, x * 0.64, z * 0.77);
			jaw(x * SIDE, z * MIDDLE_CUT, x * 0.98, z * -0.2);
		}
	}
	for (const z of [-1, 1])
		out.push({ from: { x: -(SIDE - CORNER_CUT), z: z * END }, to: { x: SIDE - CORNER_CUT, z: z * END } });
	return out;
})();

// ── A shot ─────────────────────────────────────────────────────────────────

export interface Rolling {
	readonly id: number;
	x: number;
	z: number;
	vx: number;
	vz: number;
	/** Turning, in radians a second: forwards about x and z, and on the spot about y. */
	wx: number;
	wy: number;
	wz: number;
	turn: Turned;
	/** The pocket it went into. */
	gone?: number;
}

/** A little farther round, about where it is turning now. */
function turnedBy([w, x, y, z]: Turned, { wx, wy, wz }: Rolling, dt: number): Turned {
	const [a, b, c] = [(wx * dt) / 2, (wy * dt) / 2, (wz * dt) / 2];
	const out = [
		w - a * x - b * y - c * z,
		x + a * w + b * z - c * y,
		y + b * w + c * x - a * z,
		z + c * w + a * y - b * x,
	];
	const size = math.sqrt(out[0] * out[0] + out[1] * out[1] + out[2] * out[2] + out[3] * out[3]);
	return [out[0] / size, out[1] / size, out[2] / size, out[3] / size];
}
const UPRIGHT: Turned = [1, 0, 0, 0];

export interface Result {
	/** What is still on the table, and where. */
	readonly left: ReadonlyArray<Ball>;
	/** What went in, in that order, and into which pocket. */
	readonly potted: ReadonlyArray<number>;
	readonly pockets: ReadonlyArray<number>;
	/** The first ball the white one touched. */
	readonly first: number | undefined;
	/** Whether anything reached a cushion or a pocket after that. */
	readonly reached: boolean;
	/** How many balls other than the white one touched a cushion. */
	readonly spread: number;
	readonly seconds: number;
}

/** What a screen can hear. Each says how hard, from 0 to 1. */
export interface Noise {
	readonly kind: "ball" | "cushion" | "pocket";
	readonly loud: number;
}

/** One shot, a small step at a time. */
export class Roll {
	public readonly balls: ReadonlyArray<Rolling>;
	private readonly potted = new Array<number>();
	private readonly pockets = new Array<number>();
	private readonly spread = new Set<number>();
	private first: number | undefined;
	private reached = false;
	private now = 0;
	private over = false;
	private noises = new Array<Noise>();
	/** What is left of a step that did not fit into the last frame. */
	private rest = 0;

	constructor(balls: ReadonlyArray<Ball>, { x, z, side, top }: Stroke) {
		// Off the middle: forwards or backwards about the way it goes, and round and round on the spot.
		const turns = (2.5 * OFF_MIDDLE) / RADIUS;
		const speed = math.sqrt(x * x + z * z);
		this.balls = balls.map(({ id, x: bx, z: bz, turn }): Rolling => {
			const hit = id === WHITE;
			return {
				...{ id, x: bx, z: bz, turn: turn ?? UPRIGHT },
				...{ vx: hit ? x : 0, vz: hit ? z : 0 },
				...{ wx: hit ? z * top * turns : 0, wz: hit ? -x * top * turns : 0 },
				wy: hit ? speed * side * turns : 0,
			};
		});
	}

	public isOver(): boolean {
		return this.over;
	}

	/** For a screen: as much as fits into a frame. Returns what there was to hear. */
	public advance(dt: number): ReadonlyArray<Noise> {
		this.noises = [];
		this.rest += math.min(dt, 0.1);
		while (this.rest >= STEP && !this.over) {
			this.step();
			this.rest -= STEP;
		}
		return this.noises;
	}

	/** For the server: all of it at once. */
	public finish(): Result {
		while (!this.over) this.step();
		const left = this.balls
			.filter((each) => each.gone === undefined)
			.map(({ id, x, z, turn }): Ball => ({ id, x, z, turn }));
		const { first, pockets, potted, reached } = this;
		return { left, potted, pockets, first, reached, spread: this.spread.size(), seconds: this.now };
	}

	private step(): void {
		const { balls } = this;
		let fastest = 0;
		for (const { gone, vx, vz } of balls)
			if (gone === undefined) fastest = math.max(fastest, math.sqrt(vx * vx + vz * vz));
		const parts = math.clamp(math.ceil((fastest * STEP) / LONGEST_STEP), 1, 8);
		for (let i = 0; i < parts; i++) this.part(STEP / parts);
		for (const ball of balls)
			if (ball.gone === undefined && (ball.vx !== 0 || ball.vz !== 0))
				ball.turn = turnedBy(ball.turn, ball, STEP);
		this.now += STEP;
		const still = balls.every((each) => each.gone !== undefined || (each.vx === 0 && each.vz === 0));
		if (still || this.now > LONGEST) this.over = true;
	}

	private part(dt: number): void {
		const { balls } = this;
		const moving = new Array<Rolling>();
		for (const ball of balls) {
			if (ball.gone !== undefined || (ball.vx === 0 && ball.vz === 0)) continue;
			moving.push(ball);
			this.cloth(ball, dt);
			ball.x += ball.vx * dt;
			ball.z += ball.vz * dt;
			this.drop(ball);
			if (ball.gone === undefined) this.cushions(ball);
		}
		for (const a of moving) for (const b of balls) if (a !== b) this.meet(a, b);
	}

	/** Sliding until the bottom of the ball stands still on the cloth, and rolling after that. */
	private cloth(ball: Rolling, dt: number): void {
		const ux = ball.vx + RADIUS * ball.wz;
		const uz = ball.vz - RADIUS * ball.wx;
		const slip = math.sqrt(ux * ux + uz * uz);
		if (slip > 3.5 * SLIDES * dt) {
			const [ax, az] = [(-SLIDES * ux) / slip, (-SLIDES * uz) / slip];
			ball.vx += ax * dt;
			ball.vz += az * dt;
			ball.wx += (-2.5 / RADIUS) * az * dt;
			ball.wz += (2.5 / RADIUS) * ax * dt;
		} else {
			// The very last bit of sliding, and then what rolling costs.
			ball.vx -= (ux * 2) / 7;
			ball.vz -= (uz * 2) / 7;
			const speed = math.sqrt(ball.vx * ball.vx + ball.vz * ball.vz);
			const kept = speed > STOPPED ? math.max(0, speed - ROLLS * dt) / speed : 0;
			ball.vx *= kept;
			ball.vz *= kept;
			ball.wx = ball.vz / RADIUS;
			ball.wz = -ball.vx / RADIUS;
		}
		ball.wy -= math.sign(ball.wy) * math.min(math.abs(ball.wy), SPIN_WEARS * dt);
	}

	private drop(ball: Rolling): void {
		// Only out here is there anything to fall into.
		if (math.abs(ball.x) < SIDE - 0.2 && math.abs(ball.z) < END - 0.2) return;
		for (let i = 0; i < POCKETS.size(); i++) {
			const { drop, x, z } = POCKETS[i];
			const [dx, dz] = [ball.x - x, ball.z - z];
			if (dx * dx + dz * dz > drop * drop) continue;
			ball.gone = i;
			this.potted.push(ball.id);
			this.pockets.push(i);
			this.reached = this.reached || this.first !== undefined;
			this.noises.push({
				kind: "pocket",
				loud: math.min(1, math.sqrt(ball.vx * ball.vx + ball.vz * ball.vz) / 9 + 0.3),
			});
			return;
		}
	}

	private cushions(ball: Rolling): void {
		if (math.abs(ball.x) < SIDE - RADIUS && math.abs(ball.z) < END - RADIUS) return;
		for (const { from, to } of WALLS) {
			const [wx, wz] = [to.x - from.x, to.z - from.z];
			const share = math.clamp(((ball.x - from.x) * wx + (ball.z - from.z) * wz) / (wx * wx + wz * wz), 0, 1);
			const [dx, dz] = [ball.x - (from.x + wx * share), ball.z - (from.z + wz * share)];
			const gap = math.sqrt(dx * dx + dz * dz);
			if (gap >= RADIUS || gap === 0) continue;
			const [nx, nz] = [dx / gap, dz / gap];
			ball.x += nx * (RADIUS - gap);
			ball.z += nz * (RADIUS - gap);
			const into = ball.vx * nx + ball.vz * nz;
			if (into < 0) this.bounce(ball, nx, nz, -into);
		}
		// Nothing ever ends up on the floor by itself.
		if (math.abs(ball.x) > SIDE + 0.6 || math.abs(ball.z) > END + 0.6) {
			ball.x = math.clamp(ball.x, -SIDE + RADIUS, SIDE - RADIUS);
			ball.z = math.clamp(ball.z, -END + RADIUS, END - RADIUS);
		}
	}

	private bounce(ball: Rolling, nx: number, nz: number, into: number): void {
		if (this.first !== undefined) this.reached = true;
		if (ball.id !== WHITE) this.spread.add(ball.id);
		// Hard ones sink in deeper, and give back less.
		const back = into * math.max(0.6, CUSHION_BOUNCE - into * 0.012);
		// Along the cushion: straight up, crossed with the way out.
		const [tx, tz] = [nz, -nx];
		const past = ball.vx * tx + ball.vz * tz;
		const most = CUSHION_GRIP * (into + back);
		const grip = math.clamp((-(past - RADIUS * ball.wy) * 2) / 7, -most, most);
		ball.vx = nx * back + tx * (past + grip);
		ball.vz = nz * back + tz * (past + grip);
		ball.wy -= (2.5 / RADIUS) * grip;
		// What rolled it into the cushion would only hold it there now.
		const roll = ball.wx * tx + ball.wz * tz;
		ball.wx -= tx * roll * (1 - ROLL_KEPT);
		ball.wz -= tz * roll * (1 - ROLL_KEPT);
		this.noises.push({ kind: "cushion", loud: math.min(1, into / 12) });
	}

	private meet(a: Rolling, b: Rolling): void {
		if (a.gone !== undefined || b.gone !== undefined) return;
		const [dx, dz] = [b.x - a.x, b.z - a.z];
		const square = dx * dx + dz * dz;
		if (square >= RADIUS * RADIUS * 4 || square === 0) return;
		const gap = math.sqrt(square);
		const [nx, nz] = [dx / gap, dz / gap];
		const apart = (RADIUS * 2 - gap) / 2;
		a.x -= nx * apart;
		a.z -= nz * apart;
		b.x += nx * apart;
		b.z += nz * apart;
		const closing = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
		if (closing <= 0) return;
		if (this.first === undefined && (a.id === WHITE || b.id === WHITE)) this.first = a.id === WHITE ? b.id : a.id;
		const push = (closing * (1 + BALL_BOUNCE)) / 2;
		a.vx -= nx * push;
		a.vz -= nz * push;
		b.vx += nx * push;
		b.vz += nz * push;
		this.noises.push({ kind: "ball", loud: math.min(1, closing / 14) });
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
/** Somewhere a ball can lie. */
export const onSlate = ({ x, z }: Flat): boolean => math.abs(x) <= SIDE - RADIUS && math.abs(z) <= END - RADIUS;

export interface Sight {
	/** Where the white ball is when it meets something. */
	readonly at: Flat;
	/** The ball it meets, and the way that one leaves. Missing for a cushion. */
	readonly ball?: Ball;
	readonly leaves?: Flat;
	/** The way the white one goes on from there, when it is hit in the middle. */
	readonly glances?: Flat;
}

/** What the white ball meets first when it is sent this way. */
export function sightAlong(balls: ReadonlyArray<Ball>, way: Flat): Sight | undefined {
	const white = balls.find((each) => each.id === WHITE);
	if (white === undefined) return undefined;
	const [side, back] = [SIDE - RADIUS, END - RADIUS];
	const toSide = way.x === 0 ? math.huge : ((way.x > 0 ? side : -side) - white.x) / way.x;
	const toEnd = way.z === 0 ? math.huge : ((way.z > 0 ? back : -back) - white.z) / way.z;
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
	if (met === undefined) return { at };
	const leaves = unit(minus(met, at));
	return { at, ball: met, leaves, glances: along(way, leaves, -dot(way, leaves)) };
}
