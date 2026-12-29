/**
 * Last Pickup, "The long way home": the crew is in the vault already, and the
 * car is not. Open the near bay and the whole yard hears it, or send the car
 * round to the far one and carry everything the long way, behind cover.
 */

import { buildCar, CAR_MIDDLE } from "server/jobs/fare/cars";
import { FactoryJob } from "server/jobs/factory";
import { Cargo } from "server/jobs/pickup/cargo";
import { Goal } from "server/jobs/scene";
import { clearAway } from "server/jobs/setDressing";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { box, buildSwitch, lightSwitch } from "server/world/JobProps";
import { buildBlock } from "server/world/WorldBuilder";
import {
	Bay,
	BAYS,
	CAR_SPEED,
	CAR_WAITS,
	carRoute,
	COVER,
	LOADING,
	NIGHT_MAN,
	OUT,
	PANEL_REACH,
	PANELS,
	SHUTTERS,
	VAULT_CORNER,
	WAY_CASES,
	WAY_FACING,
	WAY_START,
	YARD_CREW,
} from "shared/jobs/pickupLayout";
import { Spot } from "shared/world/districtLayout";

const LABELS: Record<Bay, string> = { near: "Open the near bay", far: "Send the car to the far bay" };
const SIGNS: Record<Bay, string> = { near: "NEAR BAY", far: "FAR BAY" };
/** The switch's sign faces the street by itself. These turn it towards whoever is in the vault. */
const TURNED: Record<Bay, number> = { near: 180, far: 90 };

export class WayJob extends FactoryJob {
	public readonly crewFetches = true;
	public readonly start: Spot = WAY_START;
	public readonly facing: Spot = WAY_FACING;
	private readonly cargo = new Cargo(this.scene, () => (this.bay !== undefined ? OUT[this.bay] : VAULT_CORNER));
	private bay: Bay | undefined;
	private waiting = false;
	private getaway!: Model;
	private readonly panels = new Map<Bay, Model>();
	private readonly shutters = new Map<Bay, Part>();

	protected furnish(level: Instance): void {
		const { scene } = this;
		// The car that waits on the street in the other versions, and the circle a Driver can bring it to.
		clearAway(level, ["Car", "CarSolid", "Dressing", "SecondExit"]);
		for (const sign of level.GetChildren()) {
			const label = sign.FindFirstChildWhichIsA("TextLabel", true);
			if (label !== undefined && label.Text.find("DRIVER", 1, true)[0] !== undefined) sign.Destroy();
		}
		for (const bay of BAYS) {
			this.shutters.set(bay, buildBlock(SHUTTERS[bay], scene.placement, level));
			const at = scene.place(PANELS[bay].at);
			const panel = buildSwitch(SIGNS[bay], at, level);
			panel.PivotTo(new CFrame(at.add(new Vector3(0, 2, 0))).mul(CFrame.Angles(0, math.rad(TURNED[bay]), 0)));
			this.panels.set(bay, panel);
		}
		for (const block of COVER) buildBlock(block, scene.placement, level);
		const at = scene.place(CAR_WAITS, CAR_MIDDLE);
		this.getaway = buildCar("Getaway", Color3.fromRGB(44, 42, 50), at, { x: -1, z: 0 }, { lights: true }, level);
		const body = box("GetawaySolid", new Vector3(8, 5, 17), this.getaway.GetPivot(), {
			color: new Color3(),
			solid: true,
		});
		body.Transparency = 1;
		body.Parent = this.getaway;
	}

	public begin(): void {
		const { scene } = this;
		scene.putCase(WAY_CASES[0], this.exit(), "the first case");
		scene.putCase(WAY_CASES[1], this.exit(), "the second case");
		const names = ["Watchman", "Foreman", "Boss man"];
		const weapons = ["bat", "fists", "crowbar"] as const;
		const awake = YARD_CREW.filter((_, i) => i < 2 || !scene.easy);
		scene.hire(awake.map(({ from, to }, i) => ({ name: names[i], weapon: weapons[i], at: from, walksTo: to })));
		scene.hire([{ name: "Night man", weapon: "fists", at: NIGHT_MAN.from, walksTo: NIGHT_MAN.to }]);
		scene.say(
			"Dee, night foreman",
			"Two ways out. The near bay is close, but that shutter screams. The far one's a long walk, with cover.",
		);
	}

	public choreFor(boss: Body, here: Spot): Chore | undefined {
		for (const bay of BAYS) {
			if (this.waiting || bay === this.bay || !this.scene.near(here, PANELS[bay].from, PANEL_REACH)) continue;
			return { key: `bay ${bay}`, label: LABELS[bay], seconds: 0.5, done: () => this.open(bay) };
		}
		return this.cargo.choreFor(here);
	}

	private open(bay: Bay): void {
		const { scene } = this;
		if (this.waiting || bay === this.bay) return;
		const route = carRoute(this.bay, bay);
		this.bay = bay;
		this.waiting = true;
		for (const [each, panel] of this.panels) lightSwitch(panel, each === bay);
		this.shutters.get(bay)?.Destroy();
		this.shutters.delete(bay);
		scene.on.carry.moveVan(scene.site, scene.world(LOADING[bay]));
		const points = route.map(({ x, z }) => new Vector3(x, CAR_MIDDLE, z));
		scene.send(this.getaway, points, CAR_SPEED, {
			arrived: () => {
				this.waiting = false;
				scene.say("Dee, night foreman", `Your car's at the ${bay} bay. Room for two, cases or people.`);
			},
		});
		if (bay === "far") {
			scene.say("You hear", "A gate rolls up, far away. Nobody in the yard looks round.");
			return;
		}
		scene.say("You hear", "The shutter screams all the way up. Boots in the yard, coming this way!");
		const yard = scene.rivals.filter((_, i) => i < scene.rivals.size() - 1);
		scene.on.crew.alert(yard, scene.world({ x: LOADING.near.x, z: -132 }));
	}

	/** The panels send the car here, not a Driver. */
	public pointed(): string | undefined {
		return undefined;
	}

	public exit(): Spot {
		return this.bay !== undefined ? LOADING[this.bay] : VAULT_CORNER;
	}

	public hasRoom(person: boolean): boolean {
		if (this.bay === undefined || this.waiting) {
			this.scene.tell(this.waiting ? "The car's still on its way" : "Open a bay first, so the car can come");
			return false;
		}
		return this.cargo.hasRoom(person);
	}

	public delivered(itemId: number): void {
		this.cargo.add(itemId);
	}

	public units(): number {
		return this.cargo.cases();
	}

	public task(): string {
		if (this.bay === undefined) return "Near bay or far bay? Pick your way out";
		const inCar = this.cargo.task();
		if (inCar !== undefined) return inCar;
		return this.bay === "near" ? "They heard that. Get a case to the near bay" : "Carry a case to the far bay";
	}

	public goal(): Goal | undefined {
		if (this.bay !== undefined) return undefined;
		return { at: PANELS.near.from, label: "The bays" };
	}
}
