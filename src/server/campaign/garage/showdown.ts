/** Face Bruno: his keys, his shutter, and a man who believes every clock. */

import { BRUNO, BRUNO_JACKET, buildClock, Lift, ringBell } from "server/campaign/garage/bruno";
import { Showdown } from "server/campaign/showdown";
import { Goal } from "server/jobs/scene";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { box } from "server/world/JobProps";
import { BuiltDistrict } from "server/world/WorldBuilder";
import {
	AT_THE_CLOCK,
	BELL_AT,
	BRUNO_POST,
	CLOCK_SECONDS,
	DIRECT_WAY,
	FORECOURT,
	FORECOURT_CAR,
	GARAGE_LOCK,
	KEYS_SPOT,
	SENTRY_POST,
	SHOWDOWN_START,
} from "shared/campaign/garageRow";
import { SHUTTER_SECONDS } from "shared/config/balance";
import { Spot } from "shared/world/districtLayout";

const KEYS_SECONDS = 1.5;
const GOLD = Color3.fromRGB(255, 196, 60);

export class GarageShowdown extends Showdown {
	public readonly start = SHOWDOWN_START;
	private hasKeys = false;
	private bell: Part | undefined;
	private keys: Part | undefined;
	private rang = false;
	private backAt: number | undefined;

	public furnish(district: BuiltDistrict): void {
		const { scene, tactic } = this;
		const { folder } = district;
		this.put([...FORECOURT, FORECOURT_CAR], folder);
		this.bell = buildClock(scene, folder);
		const lift = new Lift(scene, folder);
		if (tactic === "lift") lift.raise(true);
		this.keys = box(
			"KeyRing",
			new Vector3(0.4, 1.8, 1.4),
			scene.place({ x: KEYS_SPOT.x - 2.6, z: KEYS_SPOT.z }, 5),
			{ color: GOLD, material: Enum.Material.Neon },
			folder,
		);
	}

	public begin(): void {
		this.hire([
			{ name: BRUNO, weapon: "crowbar", at: BRUNO_POST, jacket: BRUNO_JACKET },
			{ name: "Mechanic", weapon: "bat", at: SENTRY_POST },
		]);
		if (this.tactic === "lift") this.scene.say("Rosa", "The lift is up. The aisle behind the cages is open.");
	}

	public step(seconds: number): void {
		const { scene } = this;
		if (this.tactic === "bell" && !this.rang && seconds >= BELL_AT) {
			this.rang = true;
			if (this.bell !== undefined) ringBell(scene, this.bell);
			scene.say(BRUNO, "Shift change? Nobody moves till I've checked that clock.");
			this.backAt = seconds + CLOCK_SECONDS;
			this.post(0, AT_THE_CLOCK);
			// They always trade places at the bell.
			this.post(1, { x: SENTRY_POST.x - 6, z: SENTRY_POST.z + 4 });
		}
		if (this.backAt !== undefined && seconds >= this.backAt && !this.hasKeys) {
			this.backAt = undefined;
			this.post(0, BRUNO_POST);
		}
	}

	public choreFor(_boss: Body, here: Spot): Chore | undefined {
		if (!this.hasKeys && this.near(here, KEYS_SPOT)) {
			return { key: "keys", label: "Take the keys", seconds: KEYS_SECONDS, done: () => this.takeKeys() };
		}
		if (!this.hasKeys || !this.near(here, GARAGE_LOCK)) return undefined;
		return { key: "garage", label: "Open the garage", seconds: SHUTTER_SECONDS, done: () => this.win() };
	}

	private takeKeys(): void {
		this.hasKeys = true;
		this.backAt = undefined;
		this.keys?.Destroy();
		this.post(0, DIRECT_WAY);
		const away = this.tactic === "lift" ? "Take the aisle!" : "Lead him round that car!";
		this.scene.say(BRUNO, "My keys! Nobody gets past me to that shutter.");
		task.delay(2.4, () => {
			if (!this.isWon()) this.scene.say("Rosa", `He's blocking the short way. ${away}`);
		});
	}

	public task(): string {
		return this.hasKeys ? "Open the main shutter" : "Take the keys from the far booth";
	}

	public goal(): Goal {
		return this.hasKeys ? { at: GARAGE_LOCK, label: "Shutter" } : { at: KEYS_SPOT, label: "Keys" };
	}
}
