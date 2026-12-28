/** Tow hook: her engine is out, so the wrecker pulls. What hangs on a hook swings, and that can be useful. */

import { ROSA_NAME, SEDAN, TowJob } from "server/jobs/tow/yard";
import { Goal, Scene } from "server/jobs/scene";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { drawCar } from "server/world/Dressing";
import { box, group } from "server/world/JobProps";
import { EXTRA, inRect, isOut, SIDE_GATE, TIRE_TRIM } from "shared/jobs/towLayout";
import { TOWED_BY, TOWED_TAG } from "shared/jobs/towing";
import { follow, hookOf, SNAP_REACH, SNAP_SPEED } from "shared/jobs/towRules";
import { Spot } from "shared/world/districtLayout";

const CollectionService = game.GetService("CollectionService");
const Debris = game.GetService("Debris");
const WRECKER = Color3.fromRGB(232, 168, 46);
const IRON = Color3.fromRGB(52, 52, 58);
const M = Enum.Material;
const SEDAN_AT: Spot = { x: 44, z: -50 };
/** Its tail reaches this far past its middle. */
const TAIL = 5;
const TOUCHES = 2.6;

/** Long nose, flat back, a boom over it and a lamp on the roof. */
function wrecker(at: CFrame): Model {
	const part = (
		name: string,
		size: Vector3,
		x: number,
		y: number,
		z: number,
		color: Color3,
		material: Enum.Material = M.SmoothPlastic,
	) => box(name, size, at.mul(new CFrame(x, y, z)), { color, material });
	const parts = [
		part("WreckerBase", new Vector3(5.2, 1.2, 11.6), 0, 1.8, 0, IRON),
		part("WreckerNose", new Vector3(5, 1.8, 3.6), 0, 3.1, -4, WRECKER),
		part("WreckerCab", new Vector3(5.2, 4, 3.6), 0, 4.2, -0.8, WRECKER),
		part("WreckerGlass", new Vector3(5.3, 1.6, 2.6), 0, 5, -1.1, Color3.fromRGB(34, 42, 54)),
		part("WreckerBed", new Vector3(5.2, 0.8, 4.8), 0, 2.7, 3.4, WRECKER),
		part("WreckerBeacon", new Vector3(2.4, 0.5, 0.7), 0, 6.5, -0.8, Color3.fromRGB(255, 160, 60), M.Neon),
		part("WreckerLamp", new Vector3(0.9, 0.7, 0.2), -1.7, 3.2, -5.9, Color3.fromRGB(255, 236, 200), M.Neon),
		part("WreckerLamp", new Vector3(0.9, 0.7, 0.2), 1.7, 3.2, -5.9, Color3.fromRGB(255, 236, 200), M.Neon),
	];
	const boom = box(
		"WreckerBoom",
		new Vector3(0.7, 0.7, 7),
		at.mul(new CFrame(0, 4.9, 4.2)).mul(CFrame.Angles(math.rad(-24), 0, 0)),
		{ color: IRON },
	);
	const cable = part("WreckerCable", new Vector3(0.2, 3.2, 0.2), 0, 4.6, 7, IRON);
	for (const x of [-2.4, 2.4]) {
		for (const z of [-3.8, 3.6]) {
			const wheel = part("WreckerWheel", new Vector3(0.9, 2.6, 2.6), x, 1.3, z, Color3.fromRGB(30, 30, 34));
			wheel.Shape = Enum.PartType.Cylinder;
			parts.push(wheel);
		}
	}
	const model = new Instance("Model");
	model.Name = "Wrecker";
	for (const each of [...parts, boom, cable]) each.Parent = model;
	return model;
}

export class HookJob extends TowJob {
	protected readonly startLabel = "Get in the wrecker";
	private sedan!: Model;
	private sedanSolid: BasePart | undefined;
	private tires!: Part;
	private tireModel!: Model;
	/** Where the sedan is, once it hangs on the hook. */
	private tow: Spot | undefined;
	private open = false;

	constructor(scene: Scene) {
		super(scene, [EXTRA.bankShut, EXTRA.shutterShut, ...EXTRA.funnel], [], wrecker);
	}

	protected furnish(): void {
		const { scene, level } = this;
		const place = scene.place(SEDAN_AT);
		this.sedan = drawCar(new CFrame(place).mul(CFrame.Angles(0, math.pi, 0)), SEDAN);
		// Turned by its middle, nose first.
		const middle = box("SedanMiddle", Vector3.one, new CFrame(place), { color: SEDAN }, this.sedan);
		middle.Transparency = 1;
		this.sedan.PrimaryPart = middle;
		this.sedan.Parent = level;
		this.sedanSolid = box(
			"SedanSolid",
			new Vector3(5.4, 4, 11),
			new CFrame(place.add(new Vector3(0, 2, 0))),
			{ color: SEDAN },
			level,
		);
		this.sedanSolid.Transparency = 1;
		this.sedanSolid.CanCollide = true;
		this.tires = this.stand(EXTRA.tires);
		const parts = new Array<BasePart>();
		for (const piece of TIRE_TRIM) {
			const at = scene.place(
				{ x: (piece.x0 + piece.x1) / 2, z: (piece.z0 + piece.z1) / 2 },
				(piece.y0 + piece.y1) / 2,
			);
			const size = new Vector3(piece.y1 - piece.y0, piece.x1 - piece.x0, piece.z1 - piece.z0);
			const tire = box("Tire", size, new CFrame(at).mul(CFrame.Angles(0, 0, math.rad(90))), {
				color: Color3.fromRGB(38, 38, 42),
			});
			tire.Shape = Enum.PartType.Cylinder;
			parts.push(tire);
		}
		this.tireModel = group("TirePile", parts, level);
	}

	public begin(): void {
		this.scene.say(
			ROSA_NAME,
			"Her engine's in pieces on my bench. Take the wrecker, back up to her and hook her on!",
		);
	}

	protected started(): void {
		this.scene.say(
			ROSA_NAME,
			"She's on the right, past the scrap. Get your tail near her nose, it doesn't have to be pretty.",
		);
	}

	private hook(): Spot {
		return hookOf(this.car.where(), this.car.ahead());
	}

	protected onFoot(): Chore | undefined {
		return undefined;
	}

	protected atTheWheel(): Chore | undefined {
		if (this.tow !== undefined || math.abs(this.car.speed()) > SNAP_SPEED) return undefined;
		if (!this.scene.near(this.hook(), SEDAN_AT, SNAP_REACH)) return undefined;
		return { key: "hook", label: "Hook up the sedan", seconds: 0, done: () => this.snap() };
	}

	private snap(): void {
		if (this.tow !== undefined) return;
		this.tow = SEDAN_AT;
		this.sedanSolid?.Destroy();
		this.sedan.SetAttribute(TOWED_BY, this.scene.family.id);
		CollectionService.AddTag(this.sedan, TOWED_TAG);
		this.scene.say("The hook", "Clunk.");
		this.scene.say(
			ROSA_NAME,
			"The left side gate is open, the long way round. Or swing her tail into those tires, I never liked them!",
		);
	}

	protected frame(): void {
		if (this.tow === undefined || !this.car.isDriven()) return;
		const hook = this.hook();
		this.tow = follow(this.tow, hook);
		if (this.open) return;
		const { x, z } = this.tow;
		const [dx, dz] = [x - hook.x, z - hook.z];
		const far = math.max(0.1, math.sqrt(dx * dx + dz * dz));
		const tail = { x: x + (dx / far) * TAIL, z: z + (dz / far) * TAIL };
		if (inRect(EXTRA.tires, tail, TOUCHES) || inRect(EXTRA.tires, this.tow, TOUCHES)) this.topple();
	}

	private topple(): void {
		if (this.open) return;
		this.open = true;
		this.tires.Destroy();
		this.tireModel.GetChildren().forEach((tire, index) => {
			if (!tire.IsA("BasePart")) return;
			tire.Anchored = false;
			const side = index % 2 === 0 ? 1 : -1;
			tire.AssemblyLinearVelocity = new Vector3(side * (18 + (index % 5) * 4), 24 + (index % 4) * 6, -26);
			tire.AssemblyAngularVelocity = new Vector3(6, side * 5, 3);
			Debris.AddItem(tire, 3);
		});
		this.scene.say(ROSA_NAME, "HA! Straight through the main gate!");
	}

	public pointed(recruit: Body, at: Spot): string | undefined {
		if (this.open || !this.is(recruit, "fixer") || !this.scene.near(at, { x: 0, z: -104 }, 20)) return undefined;
		this.later(2, () => this.topple());
		return "One loose tire at the bottom. Watch.";
	}

	protected isClear(): boolean {
		return this.tow !== undefined && isOut(this.car.where()) && isOut(this.tow);
	}

	protected cheer(): void {
		this.scene.say(ROSA_NAME, "Look at her, being carried like a queen. Bring her round to the lights!");
	}

	protected driving(): string {
		if (this.tow === undefined) return "Back up to the red sedan";
		return this.open ? "Straight out of the main gate" : "Out by the left gate, or swing her at the tires";
	}

	protected route(): Goal {
		if (!this.car.isDriven()) return { at: this.car.where(), label: "Wrecker" };
		if (this.tow === undefined) return { at: SEDAN_AT, label: "The sedan" };
		if (this.open) return { at: { x: 0, z: -131 }, label: "Main gate" };
		return { at: { x: SIDE_GATE.x0, z: (SIDE_GATE.z0 + SIDE_GATE.z1) / 2 }, label: "Left gate" };
	}
}
