/** No wheels: the sedan is boxed in, so he comes down in the lift, past a patrol that looks into every door. */

import { saloon } from "server/jobs/drive/car";
import { NpcCar } from "server/jobs/drive/npcCar";
import { BOOKKEEPER, VEGA } from "server/jobs/chair/garage";
import { Goal, Scenario, Scene } from "server/jobs/scene";
import { buildPlace } from "server/jobs/scenery";
import { createFigure } from "server/jobs/fare/props";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { box, buildSwitch } from "server/world/JobProps";
import { buildSign } from "server/world/WorldBuilder";
import {
	AHEAD,
	BOXED,
	CAB_FROM,
	CAB_STOPS,
	GIVE_UP,
	LEVEL_HEIGHT,
	LEVELS,
	PANEL_REACH,
	PANELS,
	ROOF_BLOCKS,
	ROOF_PAINTS,
	ROOF_SEE_THROUGH,
	ROOF_TRIM,
	ROOF_UNSEEN,
	SEDAN_STUCK,
	SHAFT,
	START,
} from "shared/jobs/chairLayout";
import { Lift, patrolLevel, planLift } from "shared/jobs/chairRules";
import { Spot } from "shared/world/districtLayout";

const RunService = game.GetService("RunService");
const M = Enum.Material;
const YELLOW = Color3.fromRGB(244, 196, 60);
const RED = Color3.fromRGB(255, 70, 60);
const DARK = Color3.fromRGB(40, 42, 50);
const WARM = Color3.fromRGB(255, 214, 150);
const PATROL_NAME = "Bell Street";
const CAB_SPEED = 24;

export class WheelsJob implements Scenario {
	public readonly start: Spot = START;
	public readonly facing: Spot = { x: 0, z: -1 };
	public readonly peaceful = true;
	public readonly leave = "Get in beside him";
	private readonly lift: Lift;
	private level!: Folder;
	private cabin!: Model;
	private cab!: NpcCar;
	private readonly doors = new Array<Part>();
	private patrol!: Part;
	private beat: RBXScriptConnection | undefined;
	private arrived = false;
	private startedAt = os.clock();

	constructor(private readonly scene: Scene) {
		this.lift = new Lift(planLift(scene.rng));
	}

	public build(): Instance {
		const { scene } = this;
		this.level = buildPlace(
			{
				name: "RoofGarage",
				blocks: ROOF_BLOCKS,
				paints: ROOF_PAINTS,
				unseen: ROOF_UNSEEN,
				seeThrough: ROOF_SEE_THROUGH,
				pieces: ROOF_TRIM,
			},
			scene.placement,
		);
		this.buildShaft();
		for (const [key, text] of [
			["up", "UP"],
			["open", "OPEN"],
			["down", "DOWN"],
		] as const) {
			buildSwitch(text, scene.place({ x: PANELS[key].x, z: PANELS[key].z - 3 }), this.level);
		}
		new NpcCar(scene, this.level, saloon(Color3.fromRGB(54, 78, 128)), SEDAN_STUCK, AHEAD).stand();
		for (const spot of BOXED)
			new NpcCar(scene, this.level, saloon(Color3.fromRGB(120, 122, 128)), spot, AHEAD).stand();
		this.cab = new NpcCar(scene, this.level, saloon(YELLOW), CAB_FROM, { x: 0, z: 1 }, WARM);
		this.beat = RunService.Heartbeat.Connect(() => this.frame());
		return this.level;
	}

	/** Five lit levels, a glass lift, and a lamp that walks along with the patrol. */
	private buildShaft(): void {
		const { scene, level, lift } = this;
		const { x, z } = SHAFT;
		for (const side of [-3.2, 3.2]) {
			box(
				"ShaftRail",
				new Vector3(0.6, LEVELS * LEVEL_HEIGHT + 2, 0.6),
				scene.place({ x: x + side, z }, (LEVELS * LEVEL_HEIGHT) / 2 + 1),
				{ color: DARK, material: M.Metal },
				level,
			);
		}
		box(
			"ShaftBack",
			new Vector3(26, LEVELS * LEVEL_HEIGHT + 2, 0.8),
			scene.place({ x, z: z - 1.4 }, (LEVELS * LEVEL_HEIGHT) / 2 + 1),
			{ color: Color3.fromRGB(96, 62, 60), material: M.Brick },
			level,
		);
		for (let i = 0; i < LEVELS; i++) {
			const y = i * LEVEL_HEIGHT;
			box(
				"Landing",
				new Vector3(26, 0.5, 2.4),
				scene.place({ x, z: z - 0.4 }, y + 0.25),
				{ color: Color3.fromRGB(150, 146, 140) },
				level,
			);
			const door = box(
				"LevelLamp",
				new Vector3(5, 3.4, 0.3),
				scene.place({ x: x - 8.4, z: z - 0.9 }, y + 3),
				{ color: DARK, material: M.SmoothPlastic },
				level,
			);
			this.doors.push(door);
			buildSign(
				i === 0 ? "STREET" : `${i}`,
				scene.place({ x: x + 5.6, z: z - 0.8 }, y + 4.4),
				new Vector3(0, 0, 1),
				i === 0 ? 4 : 2.4,
				level,
			);
			if (i !== lift.plan.cab) continue;
			// The cab's roof lamp shines through the window of this level.
			const glow = box(
				"CabGlow",
				new Vector3(5.4, 2.4, 0.3),
				scene.place({ x: x + 9.6, z: z - 0.8 }, y + 2.4),
				{ color: YELLOW, material: M.Neon },
				level,
			);
			const light = new Instance("PointLight");
			light.Color = YELLOW;
			light.Range = 14;
			light.Parent = glow;
			buildSign(
				"TAXI",
				scene.place({ x: x + 9.6, z: z - 0.5 }, y + 4.6),
				new Vector3(0, 0, 1),
				5,
				level,
			).TextColor3 = YELLOW;
		}
		this.patrol = box(
			"PatrolLamp",
			new Vector3(2, 2, 0.6),
			scene.place({ x: x - 8.4, z }, 3),
			{ color: RED, material: M.Neon },
			level,
		);
		const beam = new Instance("PointLight");
		beam.Color = RED;
		beam.Range = 12;
		beam.Parent = this.patrol;
		const cabin = new Instance("Model");
		cabin.Name = "Cabin";
		const middle = scene.place({ x, z }, 0);
		const floor = box(
			"CabinFloor",
			new Vector3(5.6, 0.4, 2.6),
			middle.add(new Vector3(0, 0.6, 0)),
			{ color: WARM, material: M.Neon },
			cabin,
		);
		box("CabinTop", new Vector3(5.6, 0.4, 2.6), middle.add(new Vector3(0, 5.8, 0)), { color: DARK }, cabin);
		const glass = box(
			"CabinGlass",
			new Vector3(5.4, 5, 0.2),
			middle.add(new Vector3(0, 3.2, 1.2)),
			{ color: WARM, material: M.Glass },
			cabin,
		);
		glass.Transparency = 0.7;
		const man = createFigure("Bookkeeper", Color3.fromRGB(96, 84, 70));
		man.PivotTo(CFrame.lookAt(middle.add(new Vector3(0, 0.8, 0)), middle.add(new Vector3(0, 0.8, 1))));
		man.Parent = cabin;
		cabin.PrimaryPart = floor;
		cabin.Parent = level;
		this.cabin = cabin;
	}

	public begin(): void {
		this.startedAt = os.clock();
		this.scene.say(
			VEGA,
			"They've boxed your car in, dear. Never mind, I sent a taxi. Its lamp is on in one of the windows.",
		);
		this.scene.say(
			BOOKKEEPER,
			"I'm in the lift! Top floor! There's a man with a red lamp going up and down the stairs!",
		);
	}

	private clock(): number {
		return os.clock() - this.startedAt;
	}

	private frame(): void {
		if (this.level.Parent === undefined) return;
		const { scene, lift } = this;
		const now = this.clock();
		const place = scene.place(SHAFT, lift.height(now) * LEVEL_HEIGHT + 0.6);
		this.cabin.PivotTo(new CFrame(place));
		const at = patrolLevel(lift.plan, now);
		this.patrol.Position = scene.place({ x: SHAFT.x - 8.4, z: SHAFT.z }, at * LEVEL_HEIGHT + 3);
		this.doors.forEach((door, index) => (door.Color = index === at ? Color3.fromRGB(130, 40, 40) : DARK));
	}

	public choreFor(_boss: Body, here: Spot): Chore | undefined {
		const { lift, scene } = this;
		if (lift.phase !== "waiting") return undefined;
		if (scene.near(here, PANELS.open, PANEL_REACH)) {
			return { key: `open ${lift.level}`, label: "Open the doors here", seconds: 0, done: () => this.open() };
		}
		for (const [key, by] of [
			["up", 1],
			["down", -1],
		] as const) {
			if (!scene.near(here, PANELS[key], PANEL_REACH) || !lift.canGo(by)) continue;
			const to = lift.level + by;
			const label = `Send the lift ${key}${to === 0 ? " to the street" : ` to ${to}`}`;
			return { key: `${key} ${lift.level}`, label, seconds: 0, done: () => lift.go(by, this.clock()) };
		}
		return undefined;
	}

	private open(): void {
		const { lift, scene } = this;
		const { level } = lift;
		const result = lift.open();
		if (result === "nobody") {
			scene.say(
				BOOKKEEPER,
				level === LEVELS - 1 ? "This is where I got in!" : "No taxi here. Only a mop. Close it, close it!",
			);
			return;
		}
		if (result === undefined) return;
		scene.say(BOOKKEEPER, "Taxi! TAXI! ...He's got the meter running!");
		this.cab.go([CAB_FROM, { x: 82, z: -20 }, CAB_STOPS], CAB_SPEED, () => {
			this.arrived = true;
			scene.say(VEGA, "And here he is. Hop in with him, dear, it's paid for.");
		});
		this.cabin.FindFirstChild("Bookkeeper")?.Destroy();
	}

	public step(): void {
		const { lift, scene } = this;
		const news = lift.step(this.clock());
		if (news === "caught") scene.say(PATROL_NAME, "Evening, sir. This lift goes up. Everybody goes up.");
		else if (news === "again") scene.say(BOOKKEEPER, "Top floor again. He was very polite about it.");
	}

	/** A Lookout counts the footsteps. */
	public pointed(recruit: Body): string | undefined {
		const recruitOf = this.scene.on.families.recruitOf(this.scene.family, recruit.setup.id);
		if (recruitOf?.specialty !== "lookout" || this.lift.phase === "done") return undefined;
		return "He goes one, two, three, and back by two. Follow right behind him.";
	}

	public exit(): Spot {
		return this.arrived ? CAB_STOPS : GIVE_UP;
	}

	public units(): number {
		return this.arrived ? 1 : 0;
	}

	public task(): string {
		const { phase } = this.lift;
		if (this.arrived) return "Get in the taxi";
		if (phase === "done") return "The taxi is coming down to you";
		if (phase === "held") return "The red lamp stopped him. He'll be sent back up";
		return "Bring the lift to the taxi, past the red lamp";
	}

	public goal(): Goal {
		if (this.lift.phase === "done") return { at: CAB_STOPS, label: "Taxi" };
		if (this.lift.level === this.lift.plan.cab && this.lift.phase === "waiting")
			return { at: PANELS.open, label: "Open" };
		return { at: PANELS.down, label: "Lift" };
	}

	public close(): void {
		this.beat?.Disconnect();
	}
}
