/** Out through the side: over the bank before you think about it, or under the shutter before it is down. Miss both and the service road still gets you out, for the same pay. */

import {
	BANK,
	BANK_SLOPES,
	BANK_TRIM,
	EXTRA,
	GATE,
	inRect,
	isOut,
	SERVICE_ROAD,
	SHUTTER,
	SHUTTER_SPOT,
	SHUTTER_TOP,
	SIDE_GATE,
	WINCH,
	WINCH_REACH,
} from "shared/jobs/towLayout";
import { ROSA_NAME, TowJob } from "server/jobs/tow/yard";
import { Goal, Scene } from "server/jobs/scene";
import { box } from "server/world/JobProps";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { FIXER_SECONDS, SALOON_HEIGHT, shutterHeight } from "shared/jobs/towRules";
import { Spot } from "shared/world/districtLayout";

const DIRT = Color3.fromRGB(116, 86, 60);
const STEEL = Color3.fromRGB(150, 156, 164);
const RISES = 9;
const GATE_DROPS = 7;
/** Clear of any car. */
const SIDE_LIFTS = 10;
const NEAR_SHUTTER = 24;

export class SideJob extends TowJob {
	private shutter!: Part;
	private gate!: Part;
	private height = SHUTTER_TOP;
	private gateHeight = 12;
	/** The gate to the service road. It only opens once the quick ways are gone. */
	private side!: Part;
	private sideHeight = 0;
	private serviceOpen = false;
	private startedAt: number | undefined;
	/** Somebody wound it up again, and it stays. */
	private wound = false;
	private flew = false;

	constructor(scene: Scene) {
		super(scene, [EXTRA.scrapLine, ...EXTRA.bankSide], BANK_TRIM);
	}

	protected furnish(): void {
		const { scene, level } = this;
		const width = BANK.x[1] - BANK.x[0];
		const x = (BANK.x[0] + BANK.x[1]) / 2;
		let [z, y] = [BANK.from as number, 0];
		for (const { run, rise } of BANK_SLOPES) {
			const dirt = new Instance("WedgePart");
			dirt.Size = new Vector3(width, rise, run);
			// A wedge is tall at its back, and the lip is at the far end.
			dirt.CFrame = new CFrame(scene.place({ x, z: z - run / 2 }, y + rise / 2)).mul(
				CFrame.Angles(0, math.pi, 0),
			);
			const under = new Instance("Part");
			under.Size = new Vector3(width, math.max(y, 0.05), run);
			under.CFrame = new CFrame(scene.place({ x, z: z - run / 2 }, y / 2));
			for (const part of [dirt, under]) {
				part.Name = "Bank";
				part.Anchored = true;
				part.Color = DIRT;
				part.Material = Enum.Material.Ground;
				part.Parent = level;
			}
			z -= run;
			y += rise;
		}
		// A painted edge that lies along the last slope.
		const last = BANK_SLOPES[BANK_SLOPES.size() - 1];
		const steep = math.atan(last.rise / last.run);
		const edge = scene.place({ x, z: BANK.lip + math.cos(steep) }, BANK.height - math.sin(steep) + 0.05);
		const lip = box(
			"BankLip",
			new Vector3(width, 0.15, 2),
			new Vector3(),
			{ color: Color3.fromRGB(244, 190, 40) },
			level,
		);
		lip.CFrame = new CFrame(edge).mul(CFrame.Angles(steep, 0, 0));
		lip.CanCollide = false;
		lip.CanQuery = false;
		const size = new Vector3(1.2, SHUTTER_TOP, SHUTTER.z1 - SHUTTER.z0);
		this.shutter = box(
			"Shutter",
			size,
			new Vector3(),
			{ color: STEEL, material: Enum.Material.CorrodedMetal },
			level,
		);
		this.shutter.CanCollide = true;
		box(
			"ShutterHood",
			new Vector3(3, 2, SHUTTER.z1 - SHUTTER.z0 + 2),
			scene.place({ x: 61, z: (SHUTTER.z0 + SHUTTER.z1) / 2 }, SHUTTER_TOP + 1),
			{ color: Color3.fromRGB(196, 72, 60) },
			level,
		);
		box(
			"Winch",
			new Vector3(2.6, 3.4, 2.6),
			scene.place({ x: 58, z: WINCH.z }, 1.7),
			{ color: Color3.fromRGB(244, 190, 40) },
			level,
		);
		this.gate = this.stand(EXTRA.gate);
		this.side = this.stand(EXTRA.sideShut);
		this.hang();
	}

	public begin(): void {
		this.scene.say(
			ROSA_NAME,
			"She's by the office, keys in the visor. The old man locks up any minute, so don't dawdle!",
		);
	}

	protected started(): void {
		this.startedAt = os.clock();
		const { scene } = this;
		scene.say("The yard speaker", "Main gate closing. Main gate closing.");
		this.later(1.5, () => {
			scene.say(
				ROSA_NAME,
				"Forget the gate! Over the dirt bank on your left, or under the side shutter on your right!",
			);
		});
	}

	/** Where the shutter and the gate hang now. */
	private hang(): void {
		const { scene } = this;
		this.shutter.Position = scene.place({ x: 61, z: (SHUTTER.z0 + SHUTTER.z1) / 2 }, this.height + SHUTTER_TOP / 2);
		const middle = (SIDE_GATE.z0 + SIDE_GATE.z1) / 2;
		this.side.Position = scene.place({ x: (SIDE_GATE.x0 + SIDE_GATE.x1) / 2, z: middle }, this.sideHeight + 4.5);
		this.gate.Position = scene.place({ x: 0, z: (GATE.z0 + GATE.z1) / 2 }, this.gateHeight + 4);
	}

	protected frame(seconds: number): void {
		if (this.startedAt === undefined) return;
		const at = this.car.where();
		const under = inRect(SHUTTER, at, 7);
		if (this.wound) this.height = math.min(SHUTTER_TOP, this.height + RISES * seconds);
		// It stops on whatever is in the way.
		else if (!under || this.height > SALOON_HEIGHT + 0.6) {
			this.height = math.min(this.height, shutterHeight(os.clock() - this.startedAt));
		}
		if (!inRect(GATE, at, 8)) this.gateHeight = math.max(0, this.gateHeight - GATE_DROPS * seconds);
		if (inRect({ x0: BANK.x[0], x1: BANK.x[1], z0: -128, z1: -112 }, at) && this.car.speed() > 30) this.flew = true;
		if (this.serviceOpen) this.sideHeight = math.min(SIDE_LIFTS, this.sideHeight + RISES * seconds);
		else if (this.isShut() && !this.done && !isOut(at)) this.openService();
		this.hang();
	}

	/** Rosa has the key to the back way. */
	private openService(): void {
		this.serviceOpen = true;
		this.scene.say(ROSA_NAME, "Missed it? Follow the service road, by the left fence. Same pay, just more road!");
	}

	private isShut(): boolean {
		return !this.wound && this.height < SALOON_HEIGHT;
	}

	private wind(): void {
		if (this.wound) return;
		this.wound = true;
		this.scene.say("The shutter", "Clack, clack, clack. Up it goes, and there it stays.");
	}

	protected atTheWheel(): Chore | undefined {
		return undefined;
	}

	protected onFoot(here: Spot): Chore | undefined {
		if (!this.isShut() || !this.scene.near(here, WINCH, WINCH_REACH)) return undefined;
		return { key: "winch", label: "Wind the shutter up", seconds: 1.2, done: () => this.wind() };
	}

	public pointed(recruit: Body, at: Spot): string | undefined {
		if (!this.is(recruit, "fixer") || this.wound || !this.scene.near(at, SHUTTER_SPOT, NEAR_SHUTTER))
			return undefined;
		this.later(FIXER_SECONDS, () => this.wind());
		return "That winch? Give me two seconds.";
	}

	protected cheer(): void {
		const line = this.flew
			? "You JUMPED her? I heard it from here! Get over here, both of you!"
			: "Not a scratch on her. Well, not a new one. Pull up by the lights!";
		this.scene.say(ROSA_NAME, line);
	}

	protected driving(): string {
		if (this.isShut()) return "Missed the jump? Follow the service road";
		return "Jump the bank, or slide under the shutter";
	}

	protected route(): Goal {
		if (!this.car.isDriven() && this.isShut()) return { at: WINCH, label: "Winch" };
		if (this.serviceOpen && !this.wound) return { at: SERVICE_ROAD, label: "Service road" };
		const { x } = this.car.where();
		if (x > 14) return { at: { x: 61, z: SHUTTER_SPOT.z }, label: "Shutter" };
		return { at: { x: (BANK.x[0] + BANK.x[1]) / 2, z: BANK.lip }, label: "Dirt bank" };
	}
}
