/**
 * The fight at the end of a chapter. The campaign service owns the place, the
 * people and the result. A showdown knows its rival, what they do about
 * whatever the Boss does, and when it is won.
 */

import { Goal, Rival, Scene } from "server/jobs/scene";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { box } from "server/world/JobProps";
import { buildBlock, BuiltDistrict } from "server/world/WorldBuilder";
import { distance } from "shared/carry/carryRules";
import { isUp } from "shared/combat/combatRules";
import { DefenseSheet } from "shared/defense/sheet";
import { Block, Spot } from "shared/world/districtLayout";

const REACH = 6;

export abstract class Showdown {
	/** Where the Boss and crew arrive. */
	public abstract readonly start: Spot;
	/** On the family's own plan, with their guards. */
	public readonly atHome: boolean = false;
	protected level: Instance | undefined;
	private won = false;

	constructor(
		protected readonly scene: Scene,
		/** The trick that was chosen for it. */
		protected readonly tactic: string,
		protected readonly sheet: DefenseSheet,
	) {}

	/** Add whatever this fight needs to the district, before anyone sees it. */
	public abstract furnish(district: BuiltDistrict): void;
	/** Everyone is in place. */
	public abstract begin(): void;
	public abstract task(): string;
	public abstract goal(): Goal;
	/** Seconds since it began. */
	public step?(seconds: number): void;
	public choreFor?(boss: Body, here: Spot): Chore | undefined;
	public delivered?(itemId: number): void;
	/** Why it is lost, once it is. */
	public lost?(): string | undefined;

	public isWon(): boolean {
		return this.won;
	}

	protected win(): void {
		this.won = true;
	}

	protected hire(rivals: ReadonlyArray<Rival>): void {
		this.scene.hire(rivals);
	}

	/** A rival who is on their feet. */
	protected rival(index: number): Body | undefined {
		const body = this.scene.on.fighters.get(this.scene.rivals[index]);
		return body !== undefined && isUp(body.fighter) ? body : undefined;
	}

	protected post(index: number, at: Spot, patrolTo?: Spot): void {
		const { scene } = this;
		const to = patrolTo !== undefined ? scene.world(patrolTo) : undefined;
		scene.on.crew.repost(scene.rivals[index], { ...scene.world(at), floor: 0 }, to);
	}

	/** Everything else can wait: they go there now. */
	protected send(index: number, at: Spot): void {
		this.scene.on.crew.goHold(this.scene.rivals[index], this.scene.world(at));
	}

	/** On this side and standing: the Boss and whoever came along. */
	protected ours(): Array<Body> {
		const boss = this.scene.boss();
		const crew = this.scene.crew();
		return boss !== undefined && isUp(boss.fighter) ? [boss, ...crew] : crew;
	}

	protected near(here: Spot, spot: Spot, reach = REACH): boolean {
		return distance(here, spot) <= reach;
	}

	protected put(blocks: ReadonlyArray<Block>, parent: Instance): Array<Part> {
		return blocks.map((block) => buildBlock(block, this.scene.placement, parent));
	}

	protected prop(name: string, size: Vector3, at: Spot, y: number, color: Color3, parent: Instance): Part {
		return box(name, size, this.scene.place(at, y), { color }, parent);
	}
}
