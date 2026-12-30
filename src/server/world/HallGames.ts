/**
 * The three games in a family's own hall. The balls are the ones that always
 * lay on the tables; the dominoes and the darts are brought along. The server
 * decides how it goes, and every screen shows it happen.
 */

import { AT_REST, PoolTable } from "server/world/PoolTable";
import { DartHit } from "shared/family/home/games";
import { Glide } from "shared/glide";
import { Rng } from "shared/rng";
import { Spot } from "shared/world/districtLayout";

const Workspace = game.GetService("Workspace");
const { Metal, SmoothPlastic } = Enum.Material;
type Place = (spot: Spot) => Spot;

/** Both tables, and how high a ball lies on them. */
export const TABLES: ReadonlyArray<Spot> = [
	{ x: 47, z: -89 },
	{ x: 61, z: -89 },
];
const FELT = 3.26;

function part(size: Vector3, color: Color3, material: Enum.Material, parent: Instance): Part {
	const out = new Instance("Part");
	out.Anchored = true;
	out.CanCollide = false;
	out.CanQuery = false;
	out.CanTouch = false;
	out.CastShadow = false;
	out.Size = size;
	out.Color = color;
	out.Material = material;
	out.Parent = parent;
	return out;
}

/** Sends things on their way, and puts them down for good once they are there. */
class Mover {
	private readonly turns = new Map<PVInstance, number>();

	constructor(private readonly screens: RemoteEvent) {}

	public send(glides: ReadonlyArray<Glide>): void {
		if (glides.size() === 0) return;
		this.screens.FireAllClients(glides);
		const last = new Map<PVInstance, Glide>();
		for (const each of glides) {
			const known = last.get(each.thing);
			if (known === undefined || each.after + each.seconds > known.after + known.seconds)
				last.set(each.thing, each);
		}
		for (const [thing, { after, seconds, way }] of last) {
			const turn = this.claim(thing);
			task.delay(after + seconds, () => {
				if (this.turns.get(thing) === turn) thing.PivotTo(way[way.size() - 1]);
			});
		}
	}

	/** Straight away, whatever it was doing. */
	public put(thing: PVInstance, at: CFrame): void {
		this.claim(thing);
		thing.PivotTo(at);
	}

	private claim(thing: PVInstance): number {
		const turn = (this.turns.get(thing) ?? 0) + 1;
		this.turns.set(thing, turn);
		return turn;
	}
}

// ── Dominoes ───────────────────────────────────────────────────────────────

export type Side = "west" | "east" | "south";
const GAME = { x: 64, z: -113 };
const TABLE_TOP = 3.1;
/** The line they lay, from the middle outwards: x, z and which way the piece lies. */
const LINE: ReadonlyArray<readonly [number, number, number]> = [
	[-1.1, 0.2, 0],
	[-0.62, 0.2, 0],
	[-0.14, 0.2, 0],
	[0.22, 0.02, 90],
	[0.22, -0.46, 90],
	[0.22, -0.94, 90],
	[0.58, -1.12, 0],
	[1.06, -1.12, 0],
];
const LAID = 3;
/** Where everybody's own pieces stand, and which way they look. */
const RACKS: Record<Side, { readonly x: number; readonly z: number; readonly turn: number }> = {
	west: { x: -1.62, z: -0.2, turn: 90 },
	east: { x: 1.62, z: 0.2, turn: 90 },
	south: { x: 0, z: 1.62, turn: 0 },
};
const EACH = 3;

class Dominoes {
	private readonly pieces = new Array<Model>();
	private readonly racks: Record<Side, Array<Model>> = { west: [], east: [], south: [] };
	private laid = new Array<Model>();

	constructor(
		private readonly place: Place,
		private readonly mover: Mover,
		parent: Instance,
	) {
		for (let i = 0; i < LAID + EACH * 3; i++) this.pieces.push(this.piece(parent));
		this.reset();
	}

	private piece(parent: Instance): Model {
		const model = new Instance("Model");
		model.Name = "Domino";
		const body = part(new Vector3(0.46, 0.1, 0.23), Color3.fromRGB(212, 204, 184), SmoothPlastic, model);
		const line = part(new Vector3(0.03, 0.11, 0.21), Color3.fromRGB(28, 26, 28), SmoothPlastic, model);
		line.CFrame = body.CFrame;
		for (const [x, z] of [
			[-0.12, 0],
			[0.08, 0.05],
			[0.16, -0.05],
		] as const) {
			const pip = part(new Vector3(0.05, 0.11, 0.05), Color3.fromRGB(28, 26, 28), SmoothPlastic, model);
			pip.CFrame = body.CFrame.mul(new CFrame(x, 0, z));
		}
		model.PrimaryPart = body;
		model.Parent = parent;
		return model;
	}

	private lying(index: number): CFrame {
		const [dx, dz, turn] = LINE[math.min(index, LINE.size() - 1)];
		const { x, z } = this.place({ x: GAME.x + dx, z: GAME.z + dz });
		return new CFrame(x, TABLE_TOP, z).mul(CFrame.Angles(0, math.rad(turn), 0));
	}

	private standing(side: Side, index: number): CFrame {
		const { x: dx, z: dz, turn } = RACKS[side];
		const off = (index - 1) * 0.3;
		const { x, z } = this.place({
			x: GAME.x + dx + (turn === 0 ? off : 0),
			z: GAME.z + dz + (turn === 0 ? 0 : off),
		});
		return new CFrame(x, TABLE_TOP + 0.17, z).mul(CFrame.Angles(0, math.rad(turn), math.rad(90)));
	}

	/** A new game: three pieces on the table, and three for everybody. */
	public reset(): void {
		this.laid = [];
		this.pieces.forEach((piece, index) => {
			if (index < LAID) {
				this.laid.push(piece);
				this.mover.put(piece, this.lying(index));
			}
		});
		const sides: ReadonlyArray<Side> = ["west", "east", "south"];
		sides.forEach((side, which) => {
			this.racks[side] = [];
			for (let i = 0; i < EACH; i++) {
				const piece = this.pieces[LAID + which * EACH + i];
				this.racks[side].push(piece);
				this.mover.put(piece, this.standing(side, i));
			}
		});
	}

	/** One of theirs goes on the end of the line. Slammed down, everything on the table jumps. */
	public lay(side: Side, slams: boolean): void {
		if (this.racks[side].size() === 0 || this.laid.size() >= LINE.size()) this.reset();
		const piece = this.racks[side].pop();
		if (piece === undefined) return;
		const [from, to] = [piece.GetPivot(), this.lying(this.laid.size())];
		const over = to.add(new Vector3(0, slams ? 1.1 : 0.45, 0));
		const seconds = slams ? 0.26 : 0.55;
		const glides: Array<Glide> = [{ thing: piece, after: 0, seconds, way: [from, over, to], slows: false }];
		if (slams)
			for (const each of [...this.laid, ...this.racks.west, ...this.racks.east, ...this.racks.south]) {
				const rest = each.GetPivot();
				const up = rest
					.add(new Vector3(0, 0.24 + math.random() * 0.2, 0))
					.mul(CFrame.Angles(0, (math.random() - 0.5) * 0.7, 0));
				glides.push({ thing: each, after: seconds, seconds: 0.22, way: [rest, up, rest], slows: false });
			}
		this.laid.push(piece);
		this.mover.send(glides);
	}

	/** Somebody else slides their piece a little closer to them. As a hint. */
	public nudge(side: Side): void {
		const piece = this.racks[side][this.racks[side].size() - 1] as Model | undefined;
		if (piece === undefined) return;
		const from = piece.GetPivot();
		const middle = this.place(GAME);
		const out = from.Position.sub(new Vector3(middle.x, from.Position.Y, middle.z)).Unit;
		this.mover.send([
			{ thing: piece, after: 0.2, seconds: 0.4, way: [from, from.add(out.mul(0.28))], slows: true },
		]);
	}
}

// ── Darts ──────────────────────────────────────────────────────────────────

const BOARD = { x: 83.6, y: 5.6, z: -116.6 };
const DARTS = 5;

class Darts {
	private readonly darts = new Array<Model>();
	private thrown = 0;

	constructor(
		private readonly place: Place,
		private readonly mover: Mover,
		parent: Instance,
		rng: Rng,
	) {
		for (let i = 0; i < DARTS; i++) {
			const dart = this.dart(parent);
			this.darts.push(dart);
			dart.PivotTo(this.stuck(i < 3 ? "board" : "cork", rng));
		}
	}

	/** Its point is at the front, which is -z, and so is its pivot. */
	private dart(parent: Instance): Model {
		const model = new Instance("Model");
		model.Name = "Dart";
		const barrel = part(new Vector3(0.08, 0.08, 0.5), Color3.fromRGB(150, 118, 62), Metal, model);
		barrel.CFrame = new CFrame(0, 0, 0.25);
		for (const turn of [0, 90]) {
			const flight = part(new Vector3(0.24, 0.02, 0.26), Color3.fromRGB(104, 40, 36), SmoothPlastic, model);
			flight.CFrame = new CFrame(0, 0, 0.6).mul(CFrame.Angles(0, 0, math.rad(turn)));
		}
		model.WorldPivot = new CFrame();
		model.Parent = parent;
		return model;
	}

	private stuck(hit: DartHit, rng: Rng): CFrame {
		const some = (size: number) => (rng.nextNumber() - 0.5) * 2 * size;
		const [dy, dz] = {
			middle: [some(0.08), some(0.08)],
			twenty: [0.98 + some(0.05), some(0.12)],
			board: [some(0.75), some(0.75)],
			cork: [1.62 + some(0.15), rng.nextNumber() < 0.5 ? 1.5 : -1.5],
			wall: [-3.4 + some(0.4), some(1.6)],
			door: [some(0.8), rng.nextNumber() < 0.5 ? 2.8 : -2.8],
		}[hit];
		const { x, z } = this.place({ x: BOARD.x, z: BOARD.z + dz });
		const at = new Vector3(x, BOARD.y + dy, z);
		const { x: farX, z: farZ } = this.place({ x: BOARD.x + 5, z: BOARD.z + dz });
		return CFrame.lookAt(at, new Vector3(farX, BOARD.y + dy + 0.5 + some(0.2), farZ));
	}

	public throwFrom(hand: Vector3, hit: DartHit, rng: Rng): void {
		const dart = this.darts[this.thrown % DARTS];
		this.thrown += 1;
		const to = this.stuck(hit, rng);
		const from = CFrame.lookAt(hand, to.Position);
		const half = hand.Lerp(to.Position, 0.5).add(new Vector3(0, 0.35, 0));
		const seconds = math.max(0.16, to.Position.sub(hand).Magnitude / 34);
		this.mover.send([
			{ thing: dart, after: 0, seconds, way: [from, CFrame.lookAt(half, to.Position), to], slows: false },
		]);
	}
}

// ── All of it ──────────────────────────────────────────────────────────────

export class HallGames {
	private readonly mover: Mover;
	public readonly tables: ReadonlyArray<PoolTable>;
	public readonly dominoes: Dominoes;
	public readonly darts: Darts;

	constructor(
		place: Place,
		parent: Instance,
		glides: RemoteEvent,
		rolls: RemoteEvent,
		private readonly rng: Rng,
	) {
		this.mover = new Mover(glides);
		const balls = new Array<BasePart>();
		for (const each of Workspace.GetDescendants())
			if (each.Name === "Ball" && each.IsA("BasePart")) balls.push(each);
		this.tables = TABLES.map((spot) => {
			const { x, z } = place(spot);
			return new PoolTable(new Vector3(x, FELT, z), parent, balls, rolls, (list) => this.mover.send(list));
		});
		this.dominoes = new Dominoes(place, this.mover, parent);
		this.darts = new Darts(place, this.mover, parent, rng);
	}

	/** The table somebody stands at. */
	public tableAt(from: Vector3): PoolTable {
		const [a, b] = this.tables;
		const gap = (slate: PoolTable) => slate.middle.sub(from).mul(new Vector3(1, 0, 1)).Magnitude;
		return gap(a) <= gap(b) ? a : b;
	}

	public throwDart(from: Vector3, hit: DartHit): void {
		this.darts.throwFrom(from, hit, this.rng);
	}

	/** The tables belong to the house. They are left the way they were found. */
	public close(): void {
		for (const slate of this.tables) slate.show(AT_REST);
	}
}
