/** What you came in, and the second one if somebody brings it. Whatever is carried goes to the nearer of the two. */

import { Scene } from "server/jobs/scene";
import { Body } from "server/services/FighterService";
import { paintOf } from "server/night/roadside";
import { drawCar } from "server/world/Dressing";
import { box } from "server/world/JobProps";
import { distance } from "shared/carry/carryRules";
import { isUp } from "shared/combat/combatRules";
import { Berth } from "shared/night/places/site";
import { Spot } from "shared/world/districtLayout";

const SECOND = Color3.fromRGB(52, 66, 84);
const SOLID = new Vector3(5.4, 5, 11.4);
const ON_THE_ROAD = 0.1;
const AWAY = 60;
const AWAY_SPEED = 26;

export class Cars {
	private readonly berths: ReadonlyArray<Berth>;
	private readonly models = new Array<Model>();

	constructor(
		private readonly scene: Scene,
		level: Instance,
		berths: ReadonlyArray<Berth>,
	) {
		this.berths = berths;
		berths.forEach(({ at, ahead }, index) => {
			const here = scene.place(at, ON_THE_ROAD);
			const way = new Vector3(ahead.x, 0, ahead.z);
			// It is drawn with its nose behind it, and drives the other way.
			const car = drawCar(CFrame.lookAt(here, here.sub(way)), index === 0 ? paintOf(scene.family.state) : SECOND);
			car.WorldPivot = CFrame.lookAt(here, here.add(way));
			car.Parent = level;
			this.models.push(car);
			const solid = CFrame.lookAt(here, here.add(way)).add(new Vector3(0, SOLID.Y / 2, 0));
			box("OurCar", SOLID, solid, { color: SECOND, solid: true }, level).Transparency = 1;
		});
	}

	private nearest(spot: Spot): number {
		let best = 0;
		this.berths.forEach(({ trunk }, index) => {
			if (distance(spot, trunk) < distance(spot, this.berths[best].trunk)) best = index;
		});
		return best;
	}

	/** The trunk somebody at this spot would go to. */
	public trunk(spot: Spot): Spot {
		return this.berths[this.nearest(spot)].trunk;
	}

	/** Call it a few times a second. */
	public step(): void {
		if (this.berths.size() < 2) return;
		const { carry } = this.scene.on;
		const { originX, originZ } = this.scene.placement;
		for (const item of carry.board.all()) {
			if (item.district !== this.scene.site || item.state === "delivered") continue;
			const carrier = item.carrier !== undefined ? this.scene.on.fighters.get(item.carrier) : undefined;
			const at =
				carrier !== undefined
					? this.scene.spotOf(carrier)
					: { x: item.position.x - originX, z: item.position.z - originZ };
			carry.aim(item.id, this.scene.world(this.trunk(at)));
		}
	}

	/** Everybody gets in where the Boss is, and off it goes. */
	public leave(
		boss: Body,
		crew: ReadonlyArray<Body>,
		unseen: Spot,
		last: readonly [string, string],
		over: () => void,
	): void {
		const { scene } = this;
		const index = this.nearest(scene.spotOf(boss));
		const { ahead, at } = this.berths[index];
		for (const { fighter, setup } of [boss, ...crew])
			if (isUp(fighter)) scene.on.fighters.place(setup.id, scene.world(unseen));
		const from = new Vector3(at.x, ON_THE_ROAD, at.z);
		scene.send(this.models[index], [from, from.add(new Vector3(ahead.x, 0, ahead.z).mul(AWAY))], AWAY_SPEED);
		const street = scene.place(at);
		scene.on.cinematics.play(
			"night leaving",
			scene.family,
			{
				places: { street: CFrame.lookAt(street, street.add(new Vector3(ahead.x, 0, ahead.z))) },
				cast: { car: this.models[index] },
				words: { who: last[0], last: last[1] },
			},
			over,
		);
	}
}
