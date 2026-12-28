/** Out through the side: over the bank before you think about it, or under the shutter before it is down. */

import {
	BANK,
	BANK_LAUNCH,
	BANK_TRIM,
	EXTRA,
	GATE,
	inRect,
	SHUTTER,
	SHUTTER_SPOT,
	SHUTTER_TOP,
	WINCH,
	WINCH_REACH,
} from "shared/jobs/towLayout";
import { ROSA_NAME, TowJob } from "server/jobs/tow/yard";
import { Goal, Scene } from "server/jobs/scene";
import { box } from "server/world/JobProps";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { FIXER_SECONDS, SALOON_HEIGHT, shutterHeight } from "shared/jobs/towRules";
import { LAUNCH } from "shared/sim/driving";
import { Spot } from "shared/world/districtLayout";

const DIRT = Color3.fromRGB(116, 86, 60);
const STEEL = Color3.fromRGB(150, 156, 164);
const RISES = 9;
const GATE_DROPS = 7;
const NEAR_SHUTTER = 24;

export class SideJob extends TowJob {
	private shutter!: Part;
	private gate!: Part;
	private height = SHUTTER_TOP;
	private gateHeight = 12;
	private startedAt: number | undefined;
	/** Somebody wound it up again, and it stays. */
	private wound = false;
	private flew = false;

	constructor(scene: Scene) {
		super(scene, [EXTRA.sideShut, EXTRA.scrapLine, ...EXTRA.bankSide], BANK_TRIM);
	}

	protected furnish(): void {
		const { scene, level } = this;
		const width = BANK.x[1] - BANK.x[0];
		const run = BANK.from - BANK.lip;
		const middle = scene.place({ x: (BANK.x[0] + BANK.x[1]) / 2, z: (BANK.from + BANK.lip) / 2 }, BANK.height / 2);
		const dirt = new Instance("WedgePart");
		dirt.Name = "Bank";
		dirt.Anchored = true;
		dirt.Size = new Vector3(width, BANK.height, run);
		// A wedge is tall at its back, and the lip is at the far end.
		dirt.CFrame = new CFrame(middle).mul(CFrame.Angles(0, math.pi, 0));
		dirt.Color = DIRT;
		dirt.Material = Enum.Material.Ground;
		dirt.Parent = level;
		const lip = box(
			"BankLip",
			new Vector3(width, 0.3, 3),
			scene.place({ x: (BANK.x[0] + BANK.x[1]) / 2, z: BANK.lip + 1.5 }, BANK.height - 0.1),
			{ color: Color3.fromRGB(244, 190, 40) },
			level,
		);
		lip.CanCollide = true;
		lip.CanQuery = true;
		lip.SetAttribute(LAUNCH, BANK_LAUNCH);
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
		this.hang();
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
		if (this.isShut()) return "Take the bank, or get out and use the winch";
		return "Over the bank or under the shutter";
	}

	protected route(): Goal {
		if (!this.car.isDriven() && this.isShut()) return { at: WINCH, label: "Winch" };
		const { x } = this.car.where();
		if (x > 14) return { at: { x: 61, z: SHUTTER_SPOT.z }, label: "Shutter" };
		return { at: { x: (BANK.x[0] + BANK.x[1]) / 2, z: BANK.lip }, label: "Dirt bank" };
	}
}
