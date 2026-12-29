/**
 * A safe scene in one of the chapters: somewhere to look around, help out or
 * try something. Nobody fights, nothing can be lost, and a mistake always
 * leads back to where it was made.
 */

import { Goal, Scenario, Scene } from "server/jobs/scene";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { box } from "server/world/JobProps";
import { arrange, buildBlock, buildDistrict } from "server/world/WorldBuilder";
import { Findings } from "shared/campaign/chapters";
import { ORIGINAL_PLAN } from "shared/defense/plan";
import { Block, Spot } from "shared/world/districtLayout";

const Workspace = game.GetService("Workspace");
const SPOT_REACH = 6;

export interface Look {
	readonly color: Color3;
	readonly material?: Enum.Material;
	readonly solid?: boolean;
}

export abstract class ChapterScene implements Scenario {
	public abstract readonly start: Spot;
	public abstract readonly facing: Spot;
	public readonly peaceful = true;
	public readonly leave = "Leave";
	protected level: Instance | undefined;
	private found: Findings | undefined;

	constructor(protected readonly scene: Scene) {}

	public abstract build(): Instance;
	public abstract begin(): void;
	public abstract task(): string;
	public goal?(): Goal | undefined;
	public step?(): void;
	public close?(): void;
	public delivered?(itemId: number): void;
	public rescued?(fighterId: string): void;
	public hasRoom?(person: boolean): boolean;

	/** What there is to do here. The service adds leaving. */
	public choreFor?(boss: Body, here: Spot): Chore | undefined;

	public units(): number {
		return this.found !== undefined ? 1 : 0;
	}

	/** Done, and with what. Undefined while there is still something to do. */
	public findings(): Findings | undefined {
		return this.found;
	}

	public exit(): Spot {
		return this.start;
	}

	protected isDone(): boolean {
		return this.found !== undefined;
	}

	protected finish(found: Findings = {}): void {
		this.found ??= found;
	}

	/** The family's own streets, as they are before anybody has built on them. */
	protected buildStreets(extra: ReadonlyArray<Block>, plan = ORIGINAL_PLAN): Folder {
		const { placement, family } = this.scene;
		const district = buildDistrict(placement, `Chapter${family.home + 1}`, family.home);
		district.nameSign.Text = "Ironvale";
		arrange(district, { built: {}, floors: family.state.seatsBought, plan });
		for (const block of extra) buildBlock(block, placement, district.folder);
		district.folder.Parent = Workspace;
		this.level = district.folder;
		return district.folder;
	}

	/** More solid things for the same streets. */
	protected solid(blocks: ReadonlyArray<Block>, parent: Instance): Array<Part> {
		return blocks.map((block) => buildBlock(block, this.scene.placement, parent));
	}

	/** Something small in the place's own studs. */
	protected prop(name: string, size: Vector3, at: Spot, y: number, look: Look): Part {
		return box(name, size, this.scene.place(at, y), look, this.level);
	}

	protected near(here: Spot, spot: Spot, reach = SPOT_REACH): boolean {
		return this.scene.near(here, spot, reach);
	}
}

const PAINT_HEIGHT = 0.16;

/** A line painted on the ground from spot to spot. */
export function paintLine(
	scene: Scene,
	points: ReadonlyArray<Spot>,
	color: Color3,
	parent: Instance,
	width = 0.7,
): Array<Part> {
	const out = new Array<Part>();
	for (let i = 1; i < points.size(); i++) {
		const [from, to] = [scene.place(points[i - 1], PAINT_HEIGHT), scene.place(points[i], PAINT_HEIGHT)];
		const length = to.sub(from).Magnitude;
		const at = CFrame.lookAt(from.add(to).div(2), to);
		const look = { color, material: Enum.Material.Neon };
		out.push(box("GroundLine", new Vector3(width, 0.08, length + width), at, look, parent));
	}
	return out;
}

/** A lit ring on the ground where there is something to do or see. */
export function paintRing(scene: Scene, at: Spot, color: Color3, parent: Instance): Part {
	const flat = new CFrame(scene.place(at, PAINT_HEIGHT)).mul(CFrame.Angles(0, 0, math.rad(90)));
	const ring = box("Ring", new Vector3(0.08, 5, 5), flat, { color, material: Enum.Material.Neon }, parent);
	ring.Shape = Enum.PartType.Cylinder;
	ring.Transparency = 0.45;
	return ring;
}
