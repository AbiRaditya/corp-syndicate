/** What every job at the works shares: the building, the getaway car, and the shutter that is always stuck. */

import { Goal, Scenario, Scene } from "server/jobs/scene";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { buildExitMarker, buildFactory, buildShutter, moveCar } from "server/world/FactoryBuilder";
import { Spot } from "shared/world/districtLayout";
import { FACTORY_ARRIVAL, FACTORY_CAR, FACTORY_SECOND_EXIT, FACTORY_START, SHUTTER } from "shared/world/factoryLayout";

const FIX_REACH = 6;
/** How close to the marked exit a Driver has to be pointed, and to be. */
const EXIT_SNAP = 8;
const CALL_REACH = 40;
/** Past the front wall. */
const YARD_FROM = -48;

export abstract class FactoryJob implements Scenario {
	public readonly start: Spot = FACTORY_START;
	public readonly facing: Spot = FACTORY_ARRIVAL;
	public readonly leave = "Drive off";
	/** Cases in the car, as loot ids. */
	protected readonly loaded = new Array<number>();
	protected level: Instance | undefined;
	private shutter: Part | undefined;
	private fixingSince: number | undefined;
	private car: Spot = FACTORY_CAR;
	private carCalls = 0;

	constructor(protected readonly scene: Scene) {}

	public abstract begin(): void;
	public abstract task(): string;
	public abstract units(): number;

	public build(): Instance {
		const { family } = this.scene;
		this.level = buildFactory(family.home);
		if (this.shutterStuck()) this.shutter = buildShutter(family.home);
		buildExitMarker(family.home, this.level);
		this.furnish(this.level);
		return this.level;
	}

	/** Some versions need the way through from the start. */
	protected shutterStuck(): boolean {
		return true;
	}

	/** Whatever this version adds to the building. */
	protected abstract furnish(level: Instance): void;

	public exit(): Spot {
		return this.car;
	}

	public goal(): Goal | undefined {
		return undefined;
	}

	/** Worth clearing once the Boss is in the yard: from then on it is on the way. */
	public stuckShutter(): Spot | undefined {
		if (this.shutter === undefined) return undefined;
		const boss = this.scene.boss();
		return boss !== undefined && this.scene.spotOf(boss).z < YARD_FROM ? SHUTTER.beside : undefined;
	}

	public delivered(itemId: number): void {
		this.loaded.push(itemId);
	}

	public choreFor(boss: Body, here: Spot): Chore | undefined {
		if (this.shutter === undefined || !this.scene.near(here, SHUTTER.beside, FIX_REACH)) return undefined;
		const seconds = boss.stats.shutterSeconds;
		return { key: "shutter", label: "Free the shutter", seconds, done: () => this.openShutter(boss) };
	}

	/** A recruit beside the stuck shutter gets to work without being asked. */
	public step(): void {
		if (this.shutter === undefined) return;
		const fixer = this.scene
			.crew()
			.find((body) => this.scene.near(this.scene.spotOf(body), SHUTTER.beside, FIX_REACH));
		if (fixer === undefined) {
			this.fixingSince = undefined;
			return;
		}
		this.fixingSince ??= os.clock();
		if (os.clock() - this.fixingSince >= fixer.stats.shutterSeconds) this.openShutter(fixer);
	}

	private openShutter(by: Body): void {
		this.shutter?.Destroy();
		this.shutter = undefined;
		this.scene.tell(`${by.setup.isPlayer ? "You" : by.setup.name} got the shutter open`);
	}

	/** Pointing a Driver at the other exit brings the car there. */
	public pointed(driver: Body, at: Spot): string | undefined {
		if (driver.stats.carCalls === 0 || this.level === undefined) return undefined;
		const other = this.car === FACTORY_CAR ? FACTORY_SECOND_EXIT : FACTORY_CAR;
		const { scene } = this;
		if (!scene.near(at, other, EXIT_SNAP)) return undefined;
		if (this.carCalls >= driver.stats.carCalls) return "I can't move it again";
		if (!scene.near(scene.spotOf(driver), other, CALL_REACH) && !driver.stats.longRange) {
			return "Too far. Get me closer, or give me the radio";
		}
		this.carCalls += 1;
		this.bringCar(other);
		return "The car's on its way";
	}

	protected bringCar(to: Spot): void {
		if (this.level === undefined || this.car === to) return;
		moveCar(this.level, to.x - this.car.x);
		this.car = to;
		this.scene.on.carry.moveVan(this.scene.site, this.scene.world(to));
	}
}
