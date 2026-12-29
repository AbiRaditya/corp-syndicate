/** Scout the shift: the tow truck stops at three booths, and only one of them gets the keys. */

import { WatchScene } from "server/campaign/watch";
import { box, buildTruck, group } from "server/world/JobProps";
import { buildSign } from "server/world/WorldBuilder";
import {
	BOOTHS,
	FORECOURT,
	KEY_BOOTH,
	LOOKOUTS,
	SCOUT_START,
	STOP_SECONDS,
	TRUCK_ROUTE,
	TRUCK_SPEED,
} from "shared/campaign/garageRow";
import { Spot } from "shared/world/districtLayout";

const GOLD = Color3.fromRGB(255, 196, 60);
const PAPER = Color3.fromRGB(240, 236, 222);
const DRIVER = "Tow driver";

export class ShiftScene extends WatchScene {
	public readonly start = SCOUT_START;
	public readonly facing: Spot = { x: -1, z: 0 };
	protected readonly lookouts = LOOKOUTS;
	protected readonly route = TRUCK_ROUTE;
	protected readonly telling = KEY_BOOTH;
	protected readonly speed = TRUCK_SPEED;
	protected readonly pause = STOP_SECONDS;
	protected readonly mark = "Mark this booth";

	public build(): Instance {
		const level = this.buildStreets(FORECOURT);
		BOOTHS.forEach((booth, i) => {
			const at = this.scene.place({ x: (booth.x0 + booth.x1) / 2, z: booth.z0 - 0.3 }, 9.6);
			buildSign(`BOOTH ${i + 1}`, at, new Vector3(0, 0, -1), 7, level);
		});
		return level;
	}

	protected buildMover(level: Instance): PVInstance {
		return buildTruck(this.scene.place(TRUCK_ROUTE[0]), { name: "tow", color: [232, 168, 46], mark: "" }, level);
	}

	public begin(): void {
		super.begin();
		this.scene.say("Rosa", "That truck brings back my keys every shift. Watch who takes them.");
	}

	/** Something goes from the cab to the booth's window. */
	protected show(stop: number): void {
		const { scene, level } = this;
		if (level === undefined) return;
		const keys = stop === this.telling;
		const booth = BOOTHS[stop];
		const from = this.route[stop + 1];
		const window = new Vector3(math.clamp(from.x, booth.x0, booth.x1), 5, booth.z0 - 0.4);
		const thing = keys ? this.keyRing(level) : this.paper(level);
		const height = this.hinted ? 9 : 5;
		scene.send(thing, [new Vector3(from.x, 5, from.z), new Vector3(from.x, height, from.z + 1.5), window], 3.4, {
			arrived: () => task.delay(this.hinted ? 2 : 0.8, () => thing.Destroy()),
		});
		if (keys) scene.say(DRIVER, "One ring of keys for Bruno. Same hook as ever.");
		else scene.say(DRIVER, stop === 0 ? "Just the paperwork. Sign here." : "Receipts. Nothing else today.");
	}

	private keyRing(level: Instance): Model {
		const size = this.hinted ? 2.4 : 1.3;
		const at = this.scene.place(this.start, -20);
		const metal = { color: GOLD, material: Enum.Material.Neon };
		const parts = [box("KeyRing", new Vector3(size, 0.3, size), at, metal)];
		for (const side of [-0.4, 0, 0.4]) {
			const down = at.add(new Vector3(side * size, -size * 0.6, 0));
			parts.push(box("Key", new Vector3(0.24, size, 0.2), down, metal));
		}
		return group("Keys", parts, level);
	}

	private paper(level: Instance): Model {
		const at = this.scene.place(this.start, -20);
		return group("Paper", [box("Paper", new Vector3(1.2, 0.1, 1.5), at, { color: PAPER })], level);
	}

	protected wrong(): void {
		const pit = LOOKOUTS[1].at;
		if (this.level?.FindFirstChild("Mirror") === undefined) {
			const glass = { color: Color3.fromRGB(176, 206, 220), material: Enum.Material.Glass };
			const mirror = this.prop("Mirror", new Vector3(5, 5, 0.3), { x: pit.x - 4, z: pit.z - 2 }, 2.7, glass);
			mirror.CFrame = mirror.CFrame.mul(CFrame.Angles(math.rad(20), math.rad(60), 0));
		}
		this.scene.say("Mechanic", "Not that one, Boss. Here, use my mirror. Watch for something shiny.");
	}

	protected right(): void {
		this.scene.say("Rosa", "The far booth. Of course. He never lets them out of his sight.");
	}

	public task(): string {
		return this.isDone() ? "You know where he keeps them" : "Watch the truck, then mark the booth with the keys";
	}
}
