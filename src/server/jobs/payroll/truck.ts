/**
 * Payroll Run, a return call: the case is on a truck. Read the board, work out
 * the dock and be there first. Too late, and it waits at the last stop.
 */

import { FactoryJob } from "server/jobs/factory";
import { Goal } from "server/jobs/scene";
import { buildBoard, buildTruck } from "server/world/JobProps";
import { LINE_SENTRIES } from "shared/jobs/lineLayout";
import {
	BOARD,
	DOCK_ORDER,
	DOCK_SECONDS,
	DOCKS,
	LAST_STOP,
	LEAVES_AFTER,
	planTruck,
	TRUCK_FROM,
	TRUCK_SPEED,
} from "shared/jobs/truckLayout";
import { FACTORY_SECOND_EXIT } from "shared/world/factoryLayout";
import { Spot } from "shared/world/districtLayout";

const flat = ({ x, z }: Spot) => new Vector3(x, 0, z);

export class TruckJob extends FactoryJob {
	public readonly crewFetches = true;
	public readonly facing: Spot = { x: -1, z: 0 };
	private readonly plan = planTruck(this.scene.rng);
	private truck: Model | undefined;
	private where: "waiting" | "driving" | "dock" | "leaving" | "last stop" = "waiting";
	private caseId: number | undefined;
	private dockedAt = 0;

	protected shutterStuck(): boolean {
		return false;
	}

	protected furnish(level: Instance): void {
		const { scene, plan } = this;
		const rows = DOCK_ORDER.map((dock, index) => ({ stripe: plan.board[index], text: dock.upper() }));
		const [east, south] = [new Vector3(1, 0, 0), new Vector3(0, 0, 1)];
		buildBoard("TODAY", rows, scene.place(BOARD), east, level);
		for (const dock of DOCK_ORDER) buildBoard(dock.upper(), [], scene.place(DOCKS[dock].case), south, level);
		this.truck = buildTruck(scene.place(TRUCK_FROM), plan.stripe, level);
	}

	public begin(): void {
		const { scene } = this;
		scene.hire(
			LINE_SENTRIES.map((at, i) => ({
				name: i === 0 ? "Watchman" : "Foreman",
				weapon: i === 0 ? "fists" : "bat",
				at,
			})),
		);
		scene.say(
			"Dee, night foreman",
			"Your case is on that truck. Match its stripe to the board, and get to that dock first.",
		);
		task.delay(LEAVES_AFTER, () => this.drive());
	}

	private drive(): void {
		if (this.level?.Parent === undefined || this.truck === undefined) return;
		this.where = "driving";
		const route = [TRUCK_FROM, ...DOCKS[this.plan.dock].route].map(flat);
		this.scene.send(this.truck, route, TRUCK_SPEED, { arrived: () => this.unload() });
	}

	private unload(): void {
		const { scene, plan } = this;
		this.where = "dock";
		this.dockedAt = scene.now();
		this.caseId = scene.putCase(DOCKS[plan.dock].case, this.exit());
		if (plan.dock !== "side door") return;
		scene.say("Dee, night foreman", "Side door, then. I'll bring your car round to gate 2.");
		this.bringCar(FACTORY_SECOND_EXIT);
	}

	public step(): void {
		super.step();
		const { scene } = this;
		if (this.where !== "dock" || scene.now() - this.dockedAt < DOCK_SECONDS) return;
		const item = scene.on.carry.board.all().find((each) => each.id === this.caseId);
		if (item === undefined || item.state !== "home") {
			this.where = "last stop";
			return;
		}
		// Nobody came, so it goes on to where trucks wait for the morning.
		scene.takeBack(item.id);
		this.caseId = undefined;
		this.where = "leaving";
		scene.say("Dee, night foreman", "They're loading it again! It stops on the street, by gate 1. Get it there.");
		const back = new Array<Spot>();
		for (const spot of DOCKS[this.plan.dock].route) back.unshift(spot);
		scene.send(this.truck!, [...back, LAST_STOP].map(flat), TRUCK_SPEED, {
			arrived: () => {
				this.where = "last stop";
				this.caseId = scene.putCase({ x: LAST_STOP.x, z: LAST_STOP.z + 12 }, this.exit());
				scene.alert(LAST_STOP);
			},
		});
	}

	public goal(): Goal | undefined {
		return this.where === "leaving"
			? { at: { x: LAST_STOP.x, z: LAST_STOP.z + 12 }, label: "Last stop" }
			: undefined;
	}

	public units(): number {
		return this.loaded.size() > 0 ? 1 : 0;
	}

	public task(): string {
		if (this.loaded.size() > 0) return "Get to the car and drive off";
		if (this.caseId !== undefined) return "Get the case to the car";
		if (this.where === "leaving") return "Meet it at its last stop, by gate 1";
		return `Where does ${this.plan.stripe.name} ${this.plan.stripe.mark} go? Be there first`;
	}
}
