/**
 * Everything that rushes past a train that stands still. Rows of things, each
 * used over and over: what has gone by behind comes back far ahead. All of it
 * is moved in one go, and only on this screen.
 */

import { bendAt, Line, placeOf, Thing, travelled, TUNNEL_LONG } from "shared/train/line";
import { HEADROOM, RAILS } from "shared/train/wagons";
import { Rng } from "shared/rng";

const Workspace = game.GetService("Workspace");
const M = Enum.Material;

/** One part, and where it sits in its item. */
interface Bit {
	readonly part: BasePart;
	readonly offset: CFrame;
}
interface Item {
	/** Along the row, from its beginning. */
	readonly at: number;
	readonly x: number;
	readonly bits: ReadonlyArray<Bit>;
}
/** Things that come round again. */
interface Row {
	readonly items: ReadonlyArray<Item>;
	readonly length: number;
	/** Studs of it that lie behind the middle of the train. */
	readonly behind: number;
	/** 1 is on the ground beside the track. Less is further away than it looks. */
	readonly pace: number;
	/** Hidden inside a tunnel, so nobody moves it there. */
	readonly outside: boolean;
}

interface Paint {
	readonly color: Color3;
	readonly material?: Enum.Material;
	readonly see?: number;
}

function rgb(r: number, g: number, b: number): Color3 {
	return Color3.fromRGB(r, g, b);
}
const TIMBER = { color: rgb(74, 58, 48) };
const STEEL = { color: rgb(132, 134, 142), material: M.Metal };
const GRAVEL = { color: rgb(104, 98, 96) };
const STONE = { color: rgb(126, 118, 112) };
const BLACK = { color: rgb(40, 38, 40) };
const HAZARD = { color: rgb(244, 190, 40) };
const WARM = { color: rgb(255, 206, 140), material: M.Neon };
const RED = { color: rgb(255, 60, 48), material: M.Neon };
const HOUSES = [rgb(128, 84, 72), rgb(112, 104, 104), rgb(146, 120, 98), rgb(92, 88, 98)];

const AHEAD = 260;
const HIDDEN = new CFrame(0, -800, 0);
/** One piece of tunnel, and how many of them lie round the train. */
const RING = 32;
const RINGS = 13;

export class Scenery {
	private readonly folder = new Instance("Folder");
	private readonly rows = new Array<Row>();
	private readonly bed = new Array<{ readonly bits: ReadonlyArray<Bit>; readonly ahead: number }>();
	private readonly bridges = new Array<Item>();
	private readonly signals = new Array<Item>();
	private readonly portals = new Array<Item>();
	private readonly rings = new Array<Item>();
	private readonly parts = new Array<BasePart>();
	private readonly frames = new Array<CFrame>();
	private readonly away = new Set<Item>();
	private tick = 0;
	private passed = 0;
	private began = 0;

	constructor(
		private readonly origin: Vector3,
		seed: number,
	) {
		this.folder.Name = "TrainScenery";
		const rng = new Rng(seed);
		this.ground(rng);
		this.trackside(rng);
		this.city(rng);
		this.events();
		this.folder.Parent = Workspace;
	}

	/** How many parts there are to move at most. */
	public count(): number {
		return this.folder.GetChildren().size();
	}

	public close(): void {
		this.folder.Destroy();
	}

	private bit(size: Vector3, offset: CFrame | Vector3, { color, material, see }: Paint): Bit {
		const part = new Instance("Part");
		part.Anchored = true;
		part.CanCollide = false;
		part.CanQuery = false;
		part.CanTouch = false;
		part.CastShadow = false;
		part.TopSurface = Enum.SurfaceType.Smooth;
		part.BottomSurface = Enum.SurfaceType.Smooth;
		part.Size = size;
		part.Color = color;
		part.Material = material ?? M.SmoothPlastic;
		part.Transparency = see ?? 0;
		part.CFrame = HIDDEN;
		part.Parent = this.folder;
		return { part, offset: typeIs(offset, "Vector3") ? new CFrame(offset) : offset };
	}

	private light(bit: Bit, range: number, brightness: number, color = rgb(255, 206, 150)): void {
		const light = new Instance("PointLight");
		light.Range = range;
		light.Brightness = brightness;
		light.Color = color;
		light.Shadows = false;
		light.Parent = bit.part;
	}

	private row(
		count: number,
		spacing: number,
		behind: number,
		make: (index: number) => { readonly x: number; readonly bits: ReadonlyArray<Bit>; readonly shift?: number },
		pace = 1,
		outside = true,
	): void {
		const items = new Array<Item>();
		for (let i = 0; i < count; i++) {
			const { x, bits, shift = 0 } = make(i);
			items.push({ at: i * spacing + shift, x, bits });
		}
		this.rows.push({ items, length: count * spacing, behind, pace, outside });
	}

	private ground(rng: Rng): void {
		// Fields in two shades. A plain floor would not move at all.
		this.row(12, 56, 200, (i) => {
			const shade = i % 2 === 0 ? rgb(96, 92, 86) : rgb(106, 101, 92);
			return {
				x: 0,
				bits: [this.bit(new Vector3(460, 1, 56.4), new Vector3(0, RAILS - 2.2, 0), { color: shade })],
			};
		});
		for (let i = 0; i < 15; i++) {
			const long = 24.6;
			this.bed.push({
				ahead: i * 24 - 150,
				bits: [
					this.bit(new Vector3(15, 1, long), new Vector3(0, RAILS - 1.1, 0), GRAVEL),
					this.bit(new Vector3(0.5, 0.7, long), new Vector3(-3, RAILS - 0.15, 0), STEEL),
					this.bit(new Vector3(0.5, 0.7, long), new Vector3(3, RAILS - 0.15, 0), STEEL),
				],
			});
		}
		this.row(
			46,
			6,
			100,
			() => ({ x: 0, bits: [this.bit(new Vector3(10, 0.5, 1.5), new Vector3(0, RAILS - 0.55, 0), TIMBER)] }),
			1,
			false,
		);
		this.row(30, 15, 170, () => {
			const side = rng.nextNumber() < 0.5 ? -1 : 1;
			const size = 1.5 + rng.nextNumber() * 3;
			const green = rgb(70 + rng.nextInteger(0, 24), 84 + rng.nextInteger(0, 20), 62);
			return {
				x: side * (10 + rng.nextNumber() * 9),
				shift: rng.nextNumber() * 9,
				bits: [
					this.bit(new Vector3(size * 1.5, size, size * 1.3), new Vector3(0, RAILS - 1.4 + size / 2, 0), {
						color: green,
					}),
				],
			};
		});
	}

	private trackside(rng: Rng): void {
		// Poles and their wire. Nothing else tells how fast it goes as well as these.
		this.row(10, 46, 180, () => ({
			x: -13,
			bits: [
				this.bit(new Vector3(0.9, 26, 0.9), new Vector3(0, RAILS + 11, 0), TIMBER),
				this.bit(new Vector3(6, 0.5, 0.5), new Vector3(0, RAILS + 22, 0), TIMBER),
				this.bit(new Vector3(0.14, 0.14, 46), new Vector3(2.4, RAILS + 22.4, -23), BLACK),
			],
		}));
		this.row(4, 118, 180, () => {
			const lamp = this.bit(new Vector3(1.6, 0.7, 1.6), new Vector3(-2.4, RAILS + 20, 0), WARM);
			this.light(lamp, 34, 2.2);
			return { x: 13, bits: [this.bit(new Vector3(0.7, 21, 0.7), new Vector3(0, RAILS + 9, 0), BLACK), lamp] };
		});
		this.row(20, 25, 200, (i) => {
			const side = i % 2 === 0 ? 1 : -1;
			const [wide, high, long] = [
				14 + rng.nextNumber() * 14,
				12 + rng.nextNumber() * 20,
				14 + rng.nextNumber() * 16,
			];
			const middle = RAILS - 2 + high / 2;
			const color = HOUSES[rng.nextInteger(0, HOUSES.size() - 1)];
			const lit = rng.nextNumber() < 0.6;
			return {
				x: side * (28 + rng.nextNumber() * 26 + wide / 2),
				shift: rng.nextNumber() * 10,
				bits: [
					this.bit(new Vector3(wide, high, long), new Vector3(0, middle, 0), { color }),
					this.bit(
						new Vector3(0.3, 2.6, long * 0.7),
						new Vector3((-side * wide) / 2 - side * 0.1, middle + high * 0.16, 0),
						lit ? { color: rgb(226, 170, 104), material: M.Neon } : { color: rgb(50, 52, 62) },
					),
				],
			};
		});
	}

	/** So far away that it hardly moves. */
	private city(rng: Rng): void {
		this.row(
			26,
			34,
			430,
			(i) => {
				const side = i % 2 === 0 ? 1 : -1;
				const chimney = i % 5 === 0;
				const high = chimney ? 92 : 34 + rng.nextNumber() * 42;
				const wide = chimney ? 7 : 26 + rng.nextNumber() * 26;
				return {
					x: side * (215 + rng.nextNumber() * 60),
					shift: rng.nextNumber() * 16,
					bits: [
						this.bit(new Vector3(wide, high, wide), new Vector3(0, RAILS + high / 2 - 4, 0), {
							color: rgb(92, 84, 98),
						}),
					],
				};
			},
			0.16,
		);
	}

	private events(): void {
		const item = (bits: ReadonlyArray<Bit>): Item => ({ at: 0, x: 0, bits });
		for (let i = 0; i < 2; i++) {
			const low = HEADROOM + 2.5;
			const stripes = [-9, -4.5, 0, 4.5, 9].map((x) =>
				this.bit(
					new Vector3(2.4, 1.6, 0.3),
					new CFrame(x, HEADROOM + 0.9, -0.2).mul(CFrame.Angles(0, 0, 0.5)),
					HAZARD,
				),
			);
			const lamps = [-7, 7].map((x) => {
				const lamp = this.bit(new Vector3(1.7, 1.7, 0.6), new Vector3(x, HEADROOM + 4, 0.1), RED);
				this.light(lamp, 30, 5, rgb(255, 70, 56));
				return lamp;
			});
			this.bridges.push(
				item([
					this.bit(new Vector3(34, 5, 5), new Vector3(0, low, -2.5), {
						color: rgb(88, 92, 100),
						material: M.Metal,
					}),
					this.bit(new Vector3(5, 26, 7), new Vector3(-14, RAILS + 11, -2.5), STONE),
					this.bit(new Vector3(5, 26, 7), new Vector3(14, RAILS + 11, -2.5), STONE),
					this.bit(new Vector3(34, 1, 7), new Vector3(0, low + 3, -2.5), BLACK),
					...stripes,
					...lamps,
				]),
			);
			const red = this.bit(new Vector3(1.8, 1.8, 0.8), new Vector3(0, 8, 0.2), RED);
			this.light(red, 26, 4, rgb(255, 70, 56));
			this.signals.push({
				at: 0,
				x: 10.5,
				bits: [
					this.bit(new Vector3(0.8, 24, 0.8), new Vector3(0, RAILS + 11, 0), BLACK),
					this.bit(new Vector3(3, 6, 0.6), new Vector3(0, 7, -0.3), BLACK),
					red,
				],
			});
		}
		for (let i = 0; i < 2; i++) {
			// A hill with a hole in it, the same from both ends.
			this.portals.push(
				item([
					this.bit(new Vector3(90, 74, 12), new Vector3(-57, RAILS + 33, 0), { color: rgb(88, 84, 78) }),
					this.bit(new Vector3(90, 74, 12), new Vector3(57, RAILS + 33, 0), { color: rgb(88, 84, 78) }),
					this.bit(new Vector3(24, 46, 12), new Vector3(0, 34, 0), { color: rgb(88, 84, 78) }),
					this.bit(new Vector3(3, 26, 14), new Vector3(-12.5, RAILS + 12, 0), STONE),
					this.bit(new Vector3(3, 26, 14), new Vector3(12.5, RAILS + 12, 0), STONE),
					this.bit(new Vector3(28, 3, 14), new Vector3(0, 12, 0), STONE),
				]),
			);
		}
		for (let i = 0; i < RINGS; i++) {
			const wall = { color: i % 2 === 0 ? rgb(70, 64, 62) : rgb(62, 57, 56) };
			const lamp = this.bit(new Vector3(0.5, 1, 3.4), new Vector3(i % 2 === 0 ? -10.9 : 10.9, 6.5, 0), WARM);
			// Three at most are ever near enough to matter.
			if (i % 2 === 0) this.light(lamp, 30, 5);
			this.rings.push(
				item([
					this.bit(new Vector3(1.4, 27, RING + 0.4), new Vector3(-12, RAILS + 11.5, 0), wall),
					this.bit(new Vector3(1.4, 27, RING + 0.4), new Vector3(12, RAILS + 11.5, 0), wall),
					this.bit(new Vector3(25, 1.4, RING + 0.4), new Vector3(0, 11.6, 0), wall),
					this.bit(new Vector3(1.9, 27, 1.6), new Vector3(-11.6, RAILS + 11.5, 0), STONE),
					this.bit(new Vector3(1.9, 27, 1.6), new Vector3(11.6, RAILS + 11.5, 0), STONE),
					lamp,
				]),
			);
		}
	}

	// ── Every frame ────────────────────────────────────────────────────────

	private put({ bits, x }: Item | { bits: ReadonlyArray<Bit>; x: number }, ahead: number, gone: number): void {
		const bend = bendAt(gone, ahead);
		const { origin } = this;
		const frame = new CFrame(origin.X + bend.x + x, 0, origin.Z - ahead).mul(CFrame.Angles(0, -bend.turn, 0));
		for (const { part, offset } of bits) {
			this.parts.push(part);
			this.frames.push(frame.mul(offset));
		}
	}

	/** Out of the way, once, until it is needed again. */
	private store(item: Item): void {
		if (this.away.has(item)) return;
		this.away.add(item);
		for (const { part } of item.bits) {
			this.parts.push(part);
			this.frames.push(HIDDEN);
		}
	}

	private show(item: Item, ahead: number, gone: number): void {
		this.away.delete(item);
		this.put(item, ahead, gone);
	}

	/** `inside` is how deep in a tunnel the camera is. Returns how many parts were moved. */
	public step(line: Line, now: number, inside: number): number {
		const gone = travelled(line, now);
		this.parts.clear();
		this.frames.clear();
		this.tick += 1;
		for (const { items, length, behind, pace, outside } of this.rows) {
			if (outside && inside >= 1) continue;
			// What hardly moves need not be moved every time.
			if (pace < 0.5 && this.tick % 3 !== 0) continue;
			for (const item of items) this.put(item, ((item.at - gone * pace) % length) - behind, gone);
		}
		if (this.tick % 2 === 0) for (const { bits, ahead } of this.bed) this.put({ bits, x: 0 }, ahead, gone);
		this.stepEvents(line, now, gone);
		Workspace.BulkMoveTo(this.parts, this.frames, Enum.BulkMoveMode.FireCFrameChanged);
		return this.parts.size();
	}

	private stepEvents(line: Line, now: number, gone: number): void {
		// In order along the track, so whatever has gone by need not be looked at again.
		if (line.startedAt !== this.began) {
			this.began = line.startedAt;
			this.passed = 0;
		}
		while (this.passed < line.things.size()) {
			const { at, long } = line.things[this.passed];
			if (placeOf(line, at, now) - long < 170) break;
			this.passed += 1;
		}
		const near = (kind: Thing["kind"]) => {
			const out = new Array<Thing>();
			for (let i = this.passed; i < line.things.size(); i++) {
				const thing = line.things[i];
				const at = placeOf(line, thing.at, now);
				// Signals stand a little before what they warn of, so the list is only nearly in order.
				if (at < -AHEAD - 200) break;
				if (thing.kind === kind && at > -AHEAD && at - thing.long < 170) out.push(thing);
			}
			return out;
		};
		for (const [kind, pool] of [
			["bridge", this.bridges],
			["signal", this.signals],
		] as const) {
			const here = near(kind);
			pool.forEach((item, index) => {
				const thing = here[index] as Thing | undefined;
				if (thing === undefined) this.store(item);
				else this.show(item, -placeOf(line, thing.at, now), gone);
			});
		}
		const [tunnel] = near("tunnel") as Array<Thing | undefined>;
		const start = tunnel !== undefined ? -placeOf(line, tunnel.at, now) : 0;
		this.portals.forEach((portal, index) => {
			if (tunnel === undefined) this.store(portal);
			else this.show(portal, start + index * TUNNEL_LONG, gone);
		});
		this.rings.forEach((ring, index) => {
			if (tunnel === undefined) this.store(ring);
			else this.show(ring, start + RING / 2 + index * RING, gone);
		});
	}
}
