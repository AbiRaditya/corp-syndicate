/** Face Otis: two cases on two docks, and a man who counts everything. */

import { BOXCARS_LOOK, buildFreight, lightDock, OTIS, OTIS_JACKET } from "server/campaign/freight/otis";
import { Showdown } from "server/campaign/showdown";
import { Goal } from "server/jobs/scene";
import { BuiltDistrict } from "server/world/WorldBuilder";
import {
	DOCK_POSTS,
	EMPTY_DOCK,
	FREIGHT_START,
	OTIS_ROUNDS,
	REAL_CASES,
	SENTRY_DOCKS,
	trainFor,
	TRUCK,
} from "shared/campaign/freightYard";
import { Spot } from "shared/world/districtLayout";

interface Case {
	readonly id: number;
	readonly dock: number;
	loaded: boolean;
}

export class FreightShowdown extends Showdown {
	public readonly start = FREIGHT_START;
	private readonly cases = new Array<Case>();
	private lamps: ReadonlyArray<Part> = [];
	/** Something has been picked up, so the lamp fools nobody any more. */
	private touched = false;
	private told = false;

	public furnish(district: BuiltDistrict): void {
		const { folder } = district;
		for (const part of this.put(trainFor(this.tactic === "bridge"), folder)) part.Color = BOXCARS_LOOK;
		this.lamps = buildFreight(this.scene, folder);
	}

	public begin(): void {
		const { scene } = this;
		REAL_CASES.forEach((at, dock) => this.cases.push({ id: scene.putCase(at, TRUCK), dock, loaded: false }));
		const [from, to] = OTIS_ROUNDS;
		const fooled = this.tactic === "lamp";
		this.hire([
			{
				name: OTIS,
				weapon: "fists",
				at: { ...(fooled ? EMPTY_DOCK : from), y: 0 },
				walksTo: fooled ? undefined : to,
				jacket: OTIS_JACKET,
			},
			...SENTRY_DOCKS.map((at, i) => ({
				name: i === 0 ? "Docker" : "Checker",
				weapon: i === 0 ? ("bat" as const) : ("fists" as const),
				at: { ...at, y: 0 },
			})),
		]);
		if (fooled) {
			lightDock(this.lamps, "empty");
			scene.say(OTIS, "Dock one's lamp is on? Nothing on my list. I'd better stand there and see.");
		}
	}

	public delivered(itemId: number): void {
		const done = this.cases.find((each) => each.id === itemId);
		if (done === undefined || done.loaded) return;
		done.loaded = true;
		if (this.cases.every((each) => each.loaded)) this.win();
	}

	public step(): void {
		const { scene } = this;
		const { board } = scene.on.carry;
		if (!this.touched && this.cases.some((each) => board.get(each.id)?.carrier !== undefined)) {
			this.touched = true;
			if (this.tactic === "lamp") {
				scene.say(OTIS, "Wait. That lamp was a lie!");
				lightDock(this.lamps, undefined);
				this.post(0, OTIS_ROUNDS[0], OTIS_ROUNDS[1]);
			}
		}
		const left = this.cases.filter((each) => !each.loaded);
		if (left.size() !== 1) return;
		const [last] = left;
		if (!this.told) {
			this.told = true;
			lightDock(this.lamps, last.dock);
			scene.say(OTIS, "One short on the manifest. Then I know where you're going next.");
		}
		// He goes for whoever has it, or waits beside it.
		const carrier = board.get(last.id)?.carrier;
		const body = carrier !== undefined ? scene.on.fighters.get(carrier) : undefined;
		if (body !== undefined) this.send(0, scene.spotOf(body));
		else this.post(0, DOCK_POSTS[last.dock]);
	}

	private next(): Spot {
		const left = this.cases.find((each) => !each.loaded);
		const item = left !== undefined ? this.scene.on.carry.board.get(left.id) : undefined;
		if (item === undefined || item.carrier !== undefined) return TRUCK;
		const { originX, originZ } = this.scene.placement;
		return { x: item.position.x - originX, z: item.position.z - originZ };
	}

	public task(): string {
		const loaded = this.cases.filter((each) => each.loaded).size();
		return loaded === 0 ? "Bring both marked cases to the truck" : "One more. Otis is waiting for you";
	}

	public goal(): Goal {
		const at = this.next();
		return { at, label: at === TRUCK ? "Truck" : "Case" };
	}
}
