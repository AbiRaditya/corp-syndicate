/** Where every car on the road is, as small as it gets. Sent many times a second, and any one of them may get lost. */

import { Motion, Pedals, STANDING_CAR } from "shared/sim/carMotion";

export const ROAD_CAR_TAG = "RoadCar";
/** On the drawn car: its number in what is sent. */
export const ROAD_CAR_ID = "RoadCarId";

/** What a driver has to read from it. */
export type Sign =
	| "drives"
	/** Horn and lights: here he comes. */
	| "warns"
	| "charges"
	| "blocks"
	| "dazed"
	| "searches"
	| "gone"
	/** Nobody you have to think about. */
	| "traffic";
const SIGNS: ReadonlyArray<Sign> = ["drives", "warns", "charges", "blocks", "dazed", "searches", "gone", "traffic"];

export interface CarState {
	readonly id: number;
	/** Its middle, as high as a Boss's. */
	readonly at: Vector3;
	readonly motion: Motion;
	readonly pedals: Pedals;
	/** How fast it really goes, whatever its wheels do. */
	readonly real: number;
	/** How steeply its nose points up, and whether its wheels touch the ground. */
	readonly pitch: number;
	readonly grounded: boolean;
	readonly sign: Sign;
	/** What is left of his nerve. */
	readonly nerve: number;
}

const HEAD = 9;
const EACH = 25;
const TURN = 32767 / math.pi;

function short(value: number, per: number): number {
	return math.clamp(math.round(value * per), -32767, 32767);
}
function byte(value: number, per: number): number {
	return math.clamp(math.round(value * per), -127, 127);
}

export function packCars(time: number, cars: ReadonlyArray<CarState>): buffer {
	const out = buffer.create(HEAD + cars.size() * EACH);
	buffer.writef64(out, 0, time);
	buffer.writeu8(out, 8, cars.size());
	cars.forEach(({ id, at, motion, pedals, real, pitch, grounded, sign, nerve }, index) => {
		const from = HEAD + index * EACH;
		buffer.writeu8(out, from, id);
		buffer.writef32(out, from + 1, at.X);
		buffer.writef32(out, from + 5, at.Y);
		buffer.writef32(out, from + 9, at.Z);
		buffer.writei16(out, from + 13, short(motion.yaw, TURN));
		buffer.writei16(out, from + 15, short(motion.speed, 400));
		buffer.writei8(out, from + 17, byte(motion.slide, 120));
		buffer.writei8(out, from + 18, byte(motion.wheel, 120));
		buffer.writei8(out, from + 19, byte(pedals.steer, 120));
		buffer.writei8(out, from + 20, byte(pitch, 120));
		buffer.writei16(out, from + 21, short(real, 400));
		const bits =
			(pedals.gas ? 1 : 0) +
			(pedals.brake ? 2 : 0) +
			(pedals.hand ? 4 : 0) +
			(grounded ? 8 : 0) +
			(motion.backing ? 16 : 0) +
			(motion.braking ? 32 : 0);
		buffer.writeu8(out, from + 23, bits);
		buffer.writeu8(out, from + 24, SIGNS.indexOf(sign) * 16 + math.clamp(nerve, 0, 15));
	});
	return out;
}

/** Undefined for anything that is not one of these. */
export function unpackCars(from: unknown): { readonly time: number; readonly cars: Array<CarState> } | undefined {
	if (!typeIs(from, "buffer") || buffer.len(from) < HEAD) return undefined;
	const count = buffer.readu8(from, 8);
	if (buffer.len(from) !== HEAD + count * EACH) return undefined;
	const cars = new Array<CarState>();
	for (let index = 0; index < count; index++) {
		const at = HEAD + index * EACH;
		const bits = buffer.readu8(from, at + 23);
		const last = buffer.readu8(from, at + 24);
		const has = (bit: number) => bit32.btest(bits, bit);
		cars.push({
			id: buffer.readu8(from, at),
			at: new Vector3(buffer.readf32(from, at + 1), buffer.readf32(from, at + 5), buffer.readf32(from, at + 9)),
			motion: {
				...STANDING_CAR,
				yaw: buffer.readi16(from, at + 13) / TURN,
				speed: buffer.readi16(from, at + 15) / 400,
				slide: buffer.readi8(from, at + 17) / 120,
				wheel: buffer.readi8(from, at + 18) / 120,
				backing: has(16),
				braking: has(32),
			},
			pedals: { steer: buffer.readi8(from, at + 19) / 120, gas: has(1), brake: has(2), hand: has(4) },
			pitch: buffer.readi8(from, at + 20) / 120,
			real: buffer.readi16(from, at + 21) / 400,
			grounded: has(8),
			sign: SIGNS[math.floor(last / 16)] ?? "drives",
			nerve: last % 16,
		});
	}
	return { time: buffer.readf64(from, 0), cars };
}
