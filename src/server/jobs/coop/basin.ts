/** What both jobs at the freight basin share: the docks, the two cases, and things that slide over the water. */

import { PairScenario, PairScene } from "server/jobs/coop/pair";
import { Goal } from "server/jobs/scene";
import { buildPlace, buildSolid, PlaceMap } from "server/jobs/scenery";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { drawCar } from "server/world/Dressing";
import { box, group } from "server/world/JobProps";
import {
	BASIN_BLOCKS,
	BASIN_PAINTS,
	BASIN_SEE_THROUGH,
	BASIN_TRIM,
	BASIN_UNSEEN,
	CARS,
	caseHome,
	Dock,
	DOCKS,
	EXIT,
	giveUpOf,
	startOf,
} from "shared/jobs/basinLayout";
import { CaseId } from "shared/jobs/pairRules";
import { Block, Spot } from "shared/world/districtLayout";

const M = Enum.Material;
export const CASE_COLORS: Record<CaseId, Color3> = {
	west: Color3.fromRGB(214, 74, 58),
	east: Color3.fromRGB(70, 176, 168),
};
export const CASE_NAMES: Record<CaseId, string> = { west: "the red case", east: "the teal case" };
const CAR_COLORS: Record<Dock, Color3> = { west: Color3.fromRGB(150, 60, 54), east: Color3.fromRGB(50, 110, 108) };

export abstract class BasinJob implements PairScenario {
	public readonly starts: Record<Dock, Spot> = { west: startOf("west"), east: startOf("east") };
	public readonly facing: Spot = { x: 0, z: -1 };
	public readonly giveUps: Record<Dock, Spot> = { west: giveUpOf("west"), east: giveUpOf("east") };
	protected level!: Folder;
	/** The loot that stands for each case, while it can be picked up. */
	protected readonly items = new Map<CaseId, number>();

	constructor(protected readonly scene: PairScene) {}

	protected abstract extra(): ReadonlyArray<Block>;
	protected abstract furnish(): void;
	public abstract begin(): void;
	public abstract isSecured(): boolean;
	public abstract task(dock: Dock): string;
	public abstract goal(dock: Dock): Goal | undefined;
	public abstract choreFor(boss: Body, here: Spot, dock: Dock): Chore | undefined;

	private map(): PlaceMap {
		return {
			name: "FreightBasin",
			blocks: [...BASIN_BLOCKS, ...this.extra()],
			paints: BASIN_PAINTS,
			unseen: BASIN_UNSEEN,
			seeThrough: BASIN_SEE_THROUGH,
			pieces: BASIN_TRIM,
		};
	}

	protected stand(block: Block): Part {
		return buildSolid(block, this.map(), this.scene.placement, this.level);
	}

	public build(): Instance {
		const { scene } = this;
		this.level = buildPlace(this.map(), scene.placement);
		for (const dock of DOCKS) {
			const at = scene.place(CARS[dock]);
			drawCar(new CFrame(at).mul(CFrame.Angles(0, math.pi, 0)), CAR_COLORS[dock]).Parent = this.level;
		}
		this.furnish();
		return this.level;
	}

	/** Lay a case down where somebody can take it. */
	protected put(id: CaseId, at: Spot, goesTo: Spot): void {
		const item = this.scene.putCase(at, goesTo, CASE_NAMES[id]);
		this.items.set(id, item);
		this.scene.on.carry.allow(this.scene.site, undefined);
	}

	protected putHome(goesTo: (id: CaseId) => Spot): void {
		for (const id of DOCKS) this.put(id, caseHome(id), goesTo(id));
	}

	protected takeAway(id: CaseId): void {
		const item = this.items.get(id);
		this.items.delete(id);
		if (item !== undefined) this.scene.takeBack(item);
	}

	protected caseOf(itemId: number): CaseId | undefined {
		return DOCKS.find((id) => this.items.get(id) === itemId);
	}

	/** Where a case is now, in this place's own studs, carried or not. */
	protected whereIs(id: CaseId): Spot | undefined {
		const itemId = this.items.get(id);
		const item = itemId !== undefined ? this.scene.on.carry.board.get(itemId) : undefined;
		if (item === undefined) return undefined;
		const carrier = item.carrier !== undefined ? this.scene.on.fighters.get(item.carrier) : undefined;
		if (carrier !== undefined) return this.scene.spotOf(carrier);
		const { originX, originZ } = this.scene.placement;
		return { x: item.position.x - originX, z: item.position.z - originZ };
	}

	protected isCarrying(body: Body): boolean {
		return this.scene.on.carry.board.carriedBy(body.setup.id) !== undefined;
	}

	/** A flat cart with something on it. */
	protected buildCart(at: Spot, load?: CaseId): Model {
		const place = this.scene.place(at);
		const part = (
			name: string,
			size: Vector3,
			x: number,
			y: number,
			z: number,
			color: Color3,
			material: Enum.Material = M.SmoothPlastic,
		) => box(name, size, place.add(new Vector3(x, y, z)), { color, material });
		const parts = [
			part("CartBed", new Vector3(5, 0.5, 4), 0, 1.4, 0, Color3.fromRGB(196, 152, 70), M.Metal),
			part("CartAxle", new Vector3(3.6, 1, 4.4), 0, 0.6, 0, Color3.fromRGB(44, 44, 50)),
		];
		if (load !== undefined) {
			parts.push(part("CartCase", new Vector3(2.6, 1.8, 1.4), 0, 2.6, 0, CASE_COLORS[load]));
			parts.push(part("CartCaseBand", new Vector3(2.7, 0.3, 1.5), 0, 2.6, 0, Color3.fromRGB(236, 226, 200)));
		}
		return group("Cart", parts, this.level);
	}

	protected exit(): Goal {
		return { at: EXIT, label: "The cars" };
	}
}
