/** Bruno and his yard: the clock he trusts, the booth he guards and the lift behind his back. */

import { Scene } from "server/jobs/scene";
import { drawCar } from "server/world/Dressing";
import { box, group } from "server/world/JobProps";
import { buildSign } from "server/world/WorldBuilder";
import { CLOCK, LIFT_BLOCK, LIFT_CAR, LIFT_SWITCH } from "shared/campaign/garageRow";
import { buildLowLever } from "server/world/JobProps";

const M = Enum.Material;
const YELLOW = Color3.fromRGB(236, 182, 44);
const BELL_RED = Color3.fromRGB(186, 44, 44);
export const BRUNO = "Bruno";
export const BRUNO_JACKET = Color3.fromRGB(58, 74, 104);
const LIFT_SPEED = 5;

/** A car on a lift that shuts the aisle until somebody raises it. */
export class Lift {
	public raised = false;
	private readonly stop: Part;
	private readonly car: Model;

	constructor(
		private readonly scene: Scene,
		level: Instance,
	) {
		const at = scene.place(LIFT_CAR);
		const { width, length, height, raised } = LIFT_CAR;
		for (const side of [-1, 1]) {
			const post = at.add(new Vector3(0, 6, side * (length / 2 + 0.2)));
			box("LiftPost", new Vector3(1, 12, 0.8), post, { color: YELLOW, solid: true }, level);
		}
		this.stop = box("LiftStop", new Vector3(width, height, length), at.add(new Vector3(0, height / 2, 0)), {
			color: YELLOW,
			solid: true,
		});
		this.stop.Transparency = 1;
		this.stop.Name = LIFT_BLOCK.name;
		this.stop.Parent = level;
		this.car = drawCar(new CFrame(at), Color3.fromRGB(96, 116, 140));
		this.car.Name = "LiftedCar";
		this.car.Parent = level;
		const plate = box("LiftPlate", new Vector3(width, 0.4, length), at.add(new Vector3(0, 0.3, 0)), {
			color: YELLOW,
		});
		group("LiftPlates", [plate], level);
		buildLowLever("LIFT", scene.place(LIFT_SWITCH), level);
		if (raised < height) warn("The lift is too low to walk under");
	}

	public raise(up: boolean): void {
		if (this.raised === up) return;
		this.raised = up;
		this.stop.CanCollide = !up;
		this.stop.CanQuery = !up;
		const { x, z, raised } = LIFT_CAR;
		const [from, to] = up ? [0, raised] : [raised, 0];
		this.scene.send(this.car, [new Vector3(x, from, z), new Vector3(x, to, z)], LIFT_SPEED);
	}
}

/** The time clock with the shift bell over it. */
export function buildClock(scene: Scene, level: Instance): Part {
	const at = scene.place(CLOCK);
	const iron = { color: Color3.fromRGB(58, 60, 66), solid: true };
	box("ClockPost", new Vector3(3, 7, 1.4), at.add(new Vector3(0, 3.5, 4)), iron, level);
	box(
		"ClockFace",
		new Vector3(2.2, 2.2, 0.2),
		at.add(new Vector3(0, 5.4, 3.2)),
		{
			color: Color3.fromRGB(240, 234, 214),
			material: M.Neon,
		},
		level,
	);
	buildSign("TIME CLOCK", at.add(new Vector3(0, 8.4, 3.6)), new Vector3(0, 0, -1), 9, level);
	const bell = box(
		"ShiftBell",
		new Vector3(2.4, 2, 2.4),
		at.add(new Vector3(0, 11.4, 4)),
		{ color: BELL_RED },
		level,
	);
	return bell;
}

/** Seen as well as heard: the bell flashes and the words come up. */
export function ringBell(scene: Scene, bell: Part): void {
	scene.say("Shift bell", "Rrring! Rrring!");
	for (let i = 0; i < 6; i++) {
		task.delay(i * 0.3, () => {
			bell.Material = i % 2 === 0 ? M.Neon : M.SmoothPlastic;
		});
	}
}
