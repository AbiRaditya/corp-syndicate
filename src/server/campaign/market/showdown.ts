/** Face Celia: two gates, one van, and a whistle that turns everybody round. */

import { Showdown } from "server/campaign/showdown";
import { Goal } from "server/jobs/scene";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { buildLowLever, lightSwitch } from "server/world/JobProps";
import { BuiltDistrict } from "server/world/WorldBuilder";
import { SHUTTER_SECONDS } from "shared/config/balance";
import {
	CELIA_ROUNDS,
	CONVOY_COMPANY,
	CONVOY_FEAR,
	CONVOY_SPEED,
	convoyAt,
	CORRIDOR,
	FRONT_POSTS,
	GATE_LOCK,
	HALFWAY,
	MARKET_START,
	PADDLE,
	SENTRY_ROUNDS,
	SERVICE_GATE,
	SQUARE,
	TURNED_ROUNDS,
} from "shared/campaign/marketSquare";
import { distance } from "shared/carry/carryRules";
import { Spot } from "shared/world/districtLayout";
import { buildClinicVan, CELIA, CELIA_JACKET, placeVan } from "server/campaign/market/celia";

const PADDLE_SECONDS = 1.2;

export class MarketShowdown extends Showdown {
	public readonly start = MARKET_START;
	private gate: Part | undefined;
	private van: Part | undefined;
	private paddle: Model | undefined;
	private travelled = 0;
	private lastStep = 0;
	private waved = false;
	private whistled = false;

	public furnish(district: BuiltDistrict): void {
		const { scene, tactic } = this;
		const { folder } = district;
		[this.gate] = this.put([SERVICE_GATE], folder);
		this.van = buildClinicVan(scene, folder);
		placeVan(scene, this.van, 0);
		this.paddle = buildLowLever("PADDLE", scene.place(PADDLE), folder);
		this.put(tactic === "square" ? SQUARE : CORRIDOR, folder);
	}

	public begin(): void {
		const front = this.tactic === "square";
		const [from, to] = CELIA_ROUNDS;
		this.hire([
			{ name: CELIA, weapon: "fists", at: { ...from, y: 0 }, walksTo: to, jacket: CELIA_JACKET },
			...SENTRY_ROUNDS.map((round, i) => ({
				name: i === 0 ? "Stallholder" : "Porter",
				weapon: i === 0 ? ("bat" as const) : ("crowbar" as const),
				at: { ...(front ? FRONT_POSTS[i] : round[0]), y: 0 },
				walksTo: front ? undefined : round[1],
			})),
		]);
	}

	public step(seconds: number): void {
		const passed = seconds - this.lastStep;
		this.lastStep = seconds;
		this.helpWithGate();
		const { van, scene } = this;
		if (van === undefined || this.gate !== undefined) return;
		if (this.travelled >= HALFWAY && !this.waved) {
			if (!this.whistled) this.whistle();
			return;
		}
		if (!this.escorted(van)) return;
		this.travelled += CONVOY_SPEED * passed;
		if (!this.waved) this.travelled = math.min(this.travelled, HALFWAY);
		placeVan(scene, van, this.travelled);
		if (convoyAt(this.travelled).arrived) this.win();
	}

	/** Somebody walks with it, and nobody is close enough to stop it. */
	private escorted(van: Part): boolean {
		const { originX, originZ } = this.scene.placement;
		const at = { x: van.Position.X - originX, z: van.Position.Z - originZ };
		const company = this.ours().some((body) => distance(this.scene.spotOf(body), at) <= CONVOY_COMPANY);
		if (!company) return false;
		return this.scene.rivals.every((_, i) => {
			const body = this.rival(i);
			return body === undefined || distance(this.scene.spotOf(body), at) > CONVOY_FEAR;
		});
	}

	private whistle(): void {
		this.whistled = true;
		this.scene.say(CELIA, "Fweeet! Right arm up: everybody watches the other alley!");
		TURNED_ROUNDS.forEach(([from, to], i) => this.post(i, from, to));
	}

	private openGate(): void {
		this.gate?.Destroy();
		this.gate = undefined;
	}

	/** A Fixer beside the gate gets to work without being asked. */
	private helpWithGate(): void {
		if (this.gate === undefined) return;
		for (const body of this.scene.crew()) {
			if (body.stats.shutterSeconds >= SHUTTER_SECONDS || !this.near(this.scene.spotOf(body), GATE_LOCK))
				continue;
			this.openGate();
			this.scene.tell(`${body.setup.name} got the gate open`);
			return;
		}
	}

	public choreFor(_boss: Body, here: Spot): Chore | undefined {
		if (this.gate !== undefined) {
			if (!this.near(here, GATE_LOCK)) return undefined;
			return { key: "gate", label: "Open the gate", seconds: SHUTTER_SECONDS, done: () => this.openGate() };
		}
		if (this.waved || this.travelled < HALFWAY || !this.near(here, PADDLE)) return undefined;
		const done = () => {
			this.waved = true;
			if (this.paddle !== undefined) lightSwitch(this.paddle, true);
			this.scene.say("Clinic driver", "Paddle's turned! Coming through!");
		};
		return { key: "paddle", label: "Turn it and wave", seconds: PADDLE_SECONDS, done };
	}

	public task(): string {
		if (this.gate !== undefined) return "Open the gate at the end of the lane";
		if (this.travelled < HALFWAY) return "Walk with the van";
		return this.waved ? "Stay with the van to the clinic" : "Turn the paddle and wave the van on";
	}

	public goal(): Goal {
		if (this.gate !== undefined) return { at: GATE_LOCK, label: "Gate" };
		if (this.travelled >= HALFWAY && !this.waved) return { at: PADDLE, label: "Paddle" };
		return { at: convoyAt(this.travelled).at, label: "Van" };
	}
}
