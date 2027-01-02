/** What gets out of the way of the camera, and how it does. */

import { describe, expect, it } from "../framework";
import {
	awayFrom,
	blocks,
	carries,
	closest,
	crowds,
	easeVeil,
	GLASS,
	GRACE,
	hides,
	keepInSight,
	letOut,
	newLeash,
	newVeil,
	standsBetween,
	THING_GLASS,
	together,
	touchesLens,
} from "shared/camera/occlusion";
import { isInTheWay, isPost } from "shared/sim/sight";

const at = (x: number, y: number, z: number) => new Vector3(x, y, z);
/** The camera looks along -z at a player who stands in the middle. */
const EYE = at(0, 7, 12);
const LOOK = at(0, -0.2, -1).Unit;
const HEAD = at(0, 5, 0);
const standing = (x: number, z: number) => ({ head: at(x, 5, z), feet: at(x, 0.3, z) });
const FRAME = 1 / 60;

describe("What is in the way of the camera", () => {
	it("measures how near two lines come", () => {
		const [gap, along] = closest(at(0, 0, 0), at(10, 0, 0), at(4, 3, 0), at(4, 9, 0));
		expect(gap).toBeCloseTo(3);
		expect(along).toBeCloseTo(0.4);
		// Side by side, and with no length at all.
		expect(closest(at(0, 0, 0), at(10, 0, 0), at(0, 2, 0), at(10, 2, 0))[0]).toBeCloseTo(2);
		expect(closest(at(0, 0, 0), at(10, 0, 0), at(12, 0, 0), at(12, 0, 0))[0]).toBeCloseTo(2);
	});

	it("is somebody between the camera and the player, not next to or behind either", () => {
		expect(hides(standing(0, 6), EYE, HEAD, false)).toBe(true);
		expect(hides(standing(3, 6), EYE, HEAD, false)).toBe(false);
		expect(hides(standing(0, 0.8), EYE, HEAD, false)).toBe(false);
		expect(hides(standing(0, -4), EYE, HEAD, false)).toBe(false);
		expect(hides(standing(0, 15), EYE, HEAD, false)).toBe(false);
	});

	it("looks over somebody who lies on the ground", () => {
		expect(hides({ head: at(-2, 0.5, 6), feet: at(2, 0.5, 6) }, EYE, HEAD, false)).toBe(false);
	});

	it("needs more room to come back than to go", () => {
		const edge = standing(1.6, 6);
		expect(hides(edge, EYE, HEAD, false)).toBe(false);
		expect(hides(edge, EYE, HEAD, true)).toBe(true);
	});

	it("is also whoever stands right in front of the camera, a little to one side", () => {
		expect(crowds(standing(1.8, 9.5), EYE, LOOK, false)).toBe(true);
		expect(crowds(standing(1.8, 3), EYE, LOOK, false)).toBe(false);
		// Behind it they are not seen at all.
		expect(crowds(standing(0, 15), EYE, LOOK, false)).toBe(false);
	});

	it("counts people across a table however high the camera hangs", () => {
		const eye = at(0, 20, 12);
		expect(standsBetween(at(1, 3, 6), eye, at(0, 3, 0), 2.6, 3)).toBe(true);
		expect(standsBetween(at(3, 3, 6), eye, at(0, 3, 0), 2.6, 3)).toBe(false);
		expect(standsBetween(at(0, 3, 2), eye, at(0, 3, 0), 2.6, 3)).toBe(false);
	});

	it("is a car across the line, and a lamp post the camera leans on", () => {
		const half = at(4, 2.8, 9);
		expect(blocks(half, at(-9, 3, 0), at(7, 1, 0), false)).toBe(true);
		expect(blocks(half, at(-9, 9, 0), at(7, 5, 0), false)).toBe(false);
		expect(touchesLens(at(0.6, 8, 0.6), at(1.4, 0, 0), false)).toBe(true);
		expect(touchesLens(at(0.6, 8, 0.6), at(1.9, 0, 0), false)).toBe(false);
		expect(touchesLens(at(0.6, 8, 0.6), at(1.9, 0, 0), true)).toBe(true);
	});

	it("is never the lift somebody stands on", () => {
		const half = at(5, 3, 5);
		expect(carries(half, at(1, 2, 1))).toBe(true);
		expect(carries(half, at(1, 6.5, 1))).toBe(true);
		expect(carries(half, at(8, 2, 1))).toBe(false);
	});

	it("keeps the camera off the wall, and leaves it alone further away", () => {
		const wall = at(1, 9, 30);
		expect(awayFrom(wall, at(1.4, 0, 4), 2.2).X).toBeCloseTo(1.8);
		expect(awayFrom(wall, at(-1.4, 0, 4), 2.2).X).toBeCloseTo(-1.8);
		expect(awayFrom(wall, at(4, 0, 4), 2.2).Magnitude).toBe(0);
		// On its face, or just in it, as Roblox leaves it. Deep inside something there is no telling.
		expect(awayFrom(wall, at(0.9, 0, 4), 2.2).X).toBeCloseTo(2.3);
		expect(awayFrom(wall, at(-1, 0, 4), 2.2).X).toBeCloseTo(-2.2);
		expect(awayFrom(at(8, 9, 30), at(0.5, 0, 4), 2.2).Magnitude).toBe(0);
	});

	it("leaves everything that somebody could hide behind", () => {
		expect(isPost(at(2, 13, 2))).toBe(true);
		expect(isPost(at(2, 14, 16))).toBe(false);
		expect(isPost(at(2, 1, 2))).toBe(false);
		expect(isInTheWay(5.6, at(8, 5.6, 18))).toBe(true);
		expect(isInTheWay(0.2, at(8, 0.2, 18))).toBe(false);
		expect(isInTheWay(19, at(58, 19, 3))).toBe(false);
	});
});

describe("Turning to glass", () => {
	it("goes quickly, comes back slowly, and never jumps", () => {
		const veil = newVeil();
		let [now, most, frames] = [10, 0, 0];
		while (veil.share < GLASS.crew * 0.9) {
			const before = veil.share;
			easeVeil(veil, GLASS.crew, now, FRAME);
			most = math.max(most, veil.share - before);
			now += FRAME;
			frames += 1;
		}
		expect(frames * FRAME).toBeLessThan(0.2);
		expect(most).toBeLessThan(0.25);
		now += GRACE;
		let back = 0;
		while (easeVeil(veil, undefined, now, FRAME)) {
			now += FRAME;
			back += 1;
		}
		expect(back).toBeGreaterThan(frames * 1.5);
		expect(back * FRAME).toBeLessThan(0.5);
		expect(veil.share).toBe(0);
	});

	it("stays for a moment when it is only just out of the way", () => {
		const veil = newVeil();
		for (let i = 0; i < 60; i++) easeVeil(veil, THING_GLASS, i * FRAME, FRAME);
		expect(veil.share).toBe(THING_GLASS);
		expect(easeVeil(veil, undefined, 59 * FRAME + GRACE / 2, FRAME)).toBe(true);
		expect(veil.share).toBe(THING_GLASS);
		easeVeil(veil, undefined, 59 * FRAME + GRACE * 1.1, FRAME);
		expect(veil.share).toBeLessThan(THING_GLASS);
	});

	it("is the same at any frame rate", () => {
		const [fast, slow] = [newVeil(), newVeil()];
		for (let i = 1; i <= 12; i++) easeVeil(fast, 0.8, i / 120, 1 / 120);
		for (let i = 1; i <= 3; i++) easeVeil(slow, 0.8, i / 30, 1 / 30);
		expect(fast.share).toBeCloseTo(slow.share, 4);
	});

	it("does not ease across a cut, either way", () => {
		const veil = newVeil();
		easeVeil(veil, 0.8, 1, FRAME, true);
		expect(veil.share).toBe(0.8);
		expect(easeVeil(veil, undefined, 1 + FRAME, FRAME, true)).toBe(false);
	});

	it("keeps rivals easier to see than anybody else, and the one they fight most of all", () => {
		expect(GLASS.rival).toBeLessThan(0.7);
		expect(GLASS.target).toBeLessThan(GLASS.rival);
		for (const who of ["crew", "other"] as const) {
			expect(GLASS[who]).toBeGreaterThan(0.74);
			expect(GLASS[who]).toBeLessThan(0.86);
		}
	});
});

describe("Who and what belongs together", () => {
	it("keeps its eye on one rival until another is clearly nearer", () => {
		const two = (a: number, b: number) => [
			{ id: "a", far: a },
			{ id: "b", far: b },
		];
		expect(keepInSight(two(6, 5), undefined, 18)).toBe("b");
		expect(keepInSight(two(6, 5), "a", 18)).toBe("a");
		expect(keepInSight(two(8, 5), "a", 18)).toBe("b");
		expect(keepInSight(two(30, 25), "a", 18)).toBeUndefined();
	});

	it("takes the arm along with the lamp post, but not the wall or the next post", () => {
		const box = (x: number, y: number, z: number, wide: number, high: number, deep: number) => ({
			low: at(x, y, z),
			high: at(x + wide, y + high, z + deep),
		});
		const all = [
			box(0, 0, 0, 1, 16, 1),
			box(0, 16, 0, 10, 2, 1),
			box(9, 15, 0, 1, 1.1, 1),
			box(0, 0, 1, 60, 14, 2),
			box(30, 0, 0, 1, 16, 1),
		];
		expect(together(0, all)).toEqual([0, 1, 2]);
		expect(together(3, all)).toEqual([3]);
	});
});

describe("A camera behind somebody who walks", () => {
	const FRAME = 1 / 60;
	const play = (rooms: ReadonlyArray<number>) => {
		const leash = newLeash(rooms[0]);
		return rooms.map((room, index) => letOut(leash, room, index * FRAME, FRAME));
	};
	const many = (room: number, frames: number) => {
		const out = new Array<number>();
		for (let i = 0; i < frames; i++) out.push(room);
		return out;
	};

	it("is in front of a wall at once, and never behind one", () => {
		const rooms = [...many(12, 10), ...many(3, 10), ...many(5, 40), ...many(2, 5), ...many(12, 200)];
		play(rooms).forEach((far, index) => expect(far <= rooms[index]).toBe(true));
		expect(play(rooms)[10]).toBe(3);
	});

	it("goes back out without a jump, and all the way", () => {
		const fars = play([...many(3, 10), ...many(12, 200)]);
		for (let i = 1; i < fars.size(); i++) expect(fars[i] - fars[i - 1] < 1).toBe(true);
		expect(fars[fars.size() - 1]).toBe(12);
	});

	it("stays where it is past the posts of a fence", () => {
		const rooms = [...many(12, 10)];
		for (let post = 0; post < 6; post++) for (const room of [...many(4, 5), ...many(12, 15)]) rooms.push(room);
		const fars = play(rooms);
		let jumps = 0;
		for (let i = 1; i < fars.size(); i++) if (math.abs(fars[i] - fars[i - 1]) > 1) jumps += 1;
		// Once, in front of the first.
		expect(jumps).toBe(1);
	});

	it("follows somebody who zooms without waiting", () => {
		const rooms = new Array<number>();
		for (let i = 0; i < 20; i++) rooms.push(6 + i * 0.4);
		expect(play(rooms)).toEqual(rooms);
	});
});
