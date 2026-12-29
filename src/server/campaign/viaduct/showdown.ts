/** The last stand: ninety seconds, one ledger, and a man who looks for the door nobody watches. */

import { Showdown } from "server/campaign/showdown";
import { Goal } from "server/jobs/scene";
import { box } from "server/world/JobProps";
import { BuiltDistrict } from "server/world/WorldBuilder";
import {
	BELL_MARK_SECONDS,
	FIRST_PAIR,
	LEDGER_SPOT,
	LIGHT_AT,
	SCREENS,
	SECOND_PAIR,
	SECOND_PAIR_AT,
	silasGoes,
	STAND_START,
} from "shared/campaign/lastStand";
import { isUp } from "shared/combat/combatRules";
import { FighterAttribute } from "shared/tags";
import { HOME, Spot, VAN_DROP } from "shared/world/districtLayout";

const SILAS = "Silas";
const SILAS_JACKET = Color3.fromRGB(186, 178, 160);
const TOLLMEN = Color3.fromRGB(46, 44, 50);
const LIGHT = Color3.fromRGB(255, 214, 120);
const FLASHES = 10;
/** Who picks things up. The others keep people off them. */
const RUNNERS: ReadonlyArray<number> = [0, 3];
const SILAS_INDEX = 2;

export class LastStandShowdown extends Showdown {
	public readonly start = STAND_START;
	public readonly atHome = true;
	private ledger = 0;
	private taken = false;
	private marked = false;
	private flashed = false;
	private arrived = false;
	private light: Part | undefined;
	private goes: Spot = SCREENS.lane;

	public furnish(district: BuiltDistrict): void {
		const at = this.scene.place({ x: -50, z: -74.6 }, 13);
		this.light = box(
			"GarageLight",
			new Vector3(5, 1.2, 0.6),
			at,
			{ color: Color3.fromRGB(90, 84, 76) },
			district.folder,
		);
	}

	public begin(): void {
		const { scene } = this;
		const { carry } = scene.on;
		const pile = { place: "safe", kind: "cash", amount: 1 } as const;
		this.ledger = carry.put(scene.site, pile, scene.world(LEDGER_SPOT), scene.world(VAN_DROP), "the ledger");
		carry.allow(scene.site, `job:${scene.family.id}`);
		this.hire([
			{ name: "Runner", weapon: "fists", at: { ...FIRST_PAIR[0], y: 0 }, jacket: TOLLMEN, van: VAN_DROP },
			{ name: "Tollman", weapon: "bat", at: { ...FIRST_PAIR[1], y: 0 }, jacket: TOLLMEN, van: VAN_DROP },
		]);
		scene.say(SILAS, "Ninety seconds. That's all your little ledger is worth to me.");
	}

	public delivered(itemId: number): void {
		if (itemId === this.ledger) this.taken = true;
	}

	public lost(): string | undefined {
		return this.taken ? "Silas has your ledger. Look at the way he took, and try again" : undefined;
	}

	public step(seconds: number): void {
		if (this.tactic === "light" && !this.flashed && seconds >= LIGHT_AT) this.flash();
		if (!this.arrived && seconds >= SECOND_PAIR_AT) this.sendSecondPair();
		this.direct();
		if (this.tactic === "bell" && !this.marked) this.markCarrier();
	}

	private flash(): void {
		this.flashed = true;
		const { light, scene } = this;
		scene.say("Bell Street", "The garage light! They're in the service lane!");
		if (light === undefined) return;
		for (let i = 0; i < FLASHES; i++) {
			task.delay(i * 0.5, () => {
				const on = i % 2 === 0;
				light.Color = on ? LIGHT : Color3.fromRGB(90, 84, 76);
				light.Material = on ? Enum.Material.Neon : Enum.Material.SmoothPlastic;
			});
		}
	}

	private sendSecondPair(): void {
		this.arrived = true;
		const { scene } = this;
		this.hire([
			{ name: SILAS, weapon: "crowbar", at: { ...SECOND_PAIR[0], y: 0 }, jacket: SILAS_JACKET, van: VAN_DROP },
			{ name: "Runner", weapon: "fists", at: { ...SECOND_PAIR[1], y: 0 }, jacket: TOLLMEN, van: VAN_DROP },
		]);
		const guards = new Array<Spot>();
		for (const id of scene.on.families.guards(scene.family)) {
			const body = scene.on.fighters.get(id);
			if (body !== undefined && isUp(body.fighter)) guards.push(scene.spotOf(body));
		}
		const way = silasGoes(guards);
		this.goes = SCREENS[way];
		const where = way === "road" ? "the main road" : way === "lane" ? "the back door" : "the safe";
		scene.say(SILAS, `Nobody's watching ${where}. I knew you'd leave a gap.`);
	}

	/** One runner goes for the ledger. The rest stay close to whoever has it, or hold a way open. */
	private direct(): void {
		const { crew, carry, fighters } = this.scene.on;
		const item = carry.board.get(this.ledger);
		if (item === undefined || item.state === "delivered") return;
		const carrier = item.carrier !== undefined ? fighters.get(item.carrier) : undefined;
		this.scene.rivals.forEach((id, index) => {
			const runs = RUNNERS.includes(index);
			if (carrier === undefined ? runs : item.carrier === id) crew.fetch(id, item.id, item.position);
			else if (carrier !== undefined) crew.goHold(id, fighters.pointOf(carrier));
			else if (index === SILAS_INDEX) this.send(index, this.goes);
			else this.send(index, SCREENS.road);
		});
	}

	/** The shop bell gives away where the first of them picked it up. */
	private markCarrier(): void {
		const { scene } = this;
		const item = scene.on.carry.board.get(this.ledger);
		const body = item?.carrier !== undefined ? scene.on.fighters.get(item.carrier) : undefined;
		if (body === undefined) return;
		this.marked = true;
		body.record.SetAttribute(FighterAttribute.MarkOwner, scene.family.id);
		body.record.SetAttribute(FighterAttribute.MarkUntil, scene.now() + BELL_MARK_SECONDS);
		body.record.SetAttribute(FighterAttribute.MarkAt, body.root.Position);
		scene.say("Bell Street", "Ding ding ding! Somebody's got your ledger!");
	}

	public task(): string {
		return "Keep the ledger in the district";
	}

	public goal(): Goal {
		const item = this.scene.on.carry.board.get(this.ledger);
		if (item === undefined) return { at: HOME, label: "Ledger" };
		const { originX, originZ } = this.scene.placement;
		// Whoever has it has to be found by looking.
		if (item.carrier !== undefined) return { at: VAN_DROP, label: "Their van" };
		return { at: { x: item.position.x - originX, z: item.position.z - originZ }, label: "Ledger" };
	}
}
