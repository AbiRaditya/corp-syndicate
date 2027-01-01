/** Try-out: a fight on a train that stands still while the city goes past. Nobody gets here in the real game. */

import { buildTrain, TRUCK_X, TRUCK_Z } from "server/proto/trainSet";
import { Goal, Scenario, Scene } from "server/jobs/scene";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { applyDamage, isUp } from "shared/combat/combatRules";
import { isExposed } from "shared/combat/melee";
import { Glide } from "shared/glide";
import { RemoteName } from "shared/remotes";
import { Rng } from "shared/rng";
import { FighterAttribute } from "shared/tags";
import { Line, nextBridge, planLine, underBridge } from "shared/train/line";
import { behindBy, DUCK, FLAT, LET_GO, RIDE_STARTED, TRAIN_CONTEXT } from "shared/train/marks";
import {
	GRACE,
	heeds,
	isHit,
	ladderFor,
	MIDDLE,
	OFF_TRAIN,
	PADS,
	padAt,
	stepTo,
	WAGONS,
	WARNS,
} from "shared/train/wagons";
import { Spot } from "shared/world/districtLayout";

const Players = game.GetService("Players");
const RunService = game.GetService("RunService");

const RIDE = 300;
/** One at a time: the next one comes when the last is down, or has had this long. */
const NEXT_AFTER = 24;
const RIVALS = [
	{ name: "Brakes", at: { x: 2, z: -40, y: -8 }, walksTo: { x: 2, z: -16 }, jacket: Color3.fromRGB(70, 74, 84) },
	{ name: "Coupling", at: { x: 0, z: -68, y: 0 }, walksTo: { x: 0, z: -94 }, jacket: Color3.fromRGB(96, 70, 58) },
	{ name: "Whistles", at: { x: 0, z: 60, y: 0 }, walksTo: { x: 0, z: 10 }, jacket: Color3.fromRGB(62, 84, 96) },
] as const;
/** From grabbing the ladder to standing at the top of it. */
const CLIMBS = 1.5;
const LIES_AFTER = 0.3;
const LIES_ANYWAY = 1.1;
/** What a beam costs the Boss. Anybody else has had enough. */
const BEAM_HURTS = 22;
const SPRAWLS = 1.2;
const PIN: Spot = { x: 0, z: 35.5 };
const PIN_REACH = 5;

interface Rider {
	/** Flat until then. */
	flatUntil: number;
	/** The bridge they were under while standing, and since when. */
	struck: { readonly bridge: number; readonly at: number } | undefined;
	/** The last bridge that is settled, one way or the other. */
	settled: number;
	/** How jumpy somebody is about this bridge, from 0 to 1. Drawn again for each one. */
	nerve: number;
	about: number;
	busy: boolean;
	goal: { readonly to: Spot; readonly at: number } | undefined;
	jumpedAt: number;
	/** Where the jump they are in is meant to end. */
	lands: Spot | undefined;
}

export class TrainTryOut implements Scenario {
	public readonly start: Spot = { x: TRUCK_X - 0.5, z: TRUCK_Z };
	public readonly facing: Spot = { x: -1, z: 0 };
	public readonly leave = "Climb down at the next station";
	private line!: Line;
	private set!: ReturnType<typeof buildTrain>;
	private readonly riders = new Map<string, Rider>();
	private beat: RBXScriptConnection | undefined;
	private readonly rng: Rng;
	private aboardAt: number | undefined;
	private letGoAt: number | undefined;
	private readonly hauled = new Set<string>();
	private whistledFor = -1;
	private readonly taken = new Map<string, Spot>();
	private context: InputContext | undefined;
	/** How many of them have joined in, and when the last one did. */
	private joined = 0;
	private joinedAt = 0;
	public readonly log = new Array<string>();
	public readonly counts = { fell: 0, beamBoss: 0, beamRivals: 0, jumps: 0 };
	public spent = 0;

	constructor(private readonly scene: Scene) {
		this.rng = new Rng(scene.rng.nextInteger(1, 1e6));
	}

	public build(): Instance {
		const { scene } = this;
		const seed = scene.rng.nextInteger(1, 1e6);
		const { originX, originZ } = scene.placement;
		this.set = buildTrain(new Vector3(originX, 0, originZ), seed, RIDE);
		const { folder } = this.set;
		this.line = { startedAt: folder.GetAttribute(RIDE_STARTED) as number, things: planLine(seed, RIDE) };
		return folder;
	}

	public begin(): void {
		const { scene } = this;
		// The ride only begins once somebody is there to see it.
		const now = scene.now();
		this.set.folder.SetAttribute(RIDE_STARTED, now);
		this.line = { ...this.line, startedAt: now };
		this.giveButton(scene.family.player);
		scene.on.crew.guides.set(scene.site, (body, goal) => {
			const { originX, originZ } = scene.placement;
			this.riderOf(body).goal = { to: { x: goal.x - originX, z: goal.z - originZ }, at: os.clock() };
		});
		for (const body of [scene.boss(), ...scene.crew()]) {
			if (body === undefined) continue;
			const at = scene.spotOf(body);
			scene.on.fighters.place(
				body.setup.id,
				scene.world({ x: TRUCK_X - 0.5, z: math.clamp(at.z, TRUCK_Z - 7, TRUCK_Z + 7) }),
				-8,
				new Vector3(-1, 0, 0),
			);
		}
		scene.hire(RIVALS.map((each) => ({ ...each, weapon: "bat" as const })));
		scene.keepCalm();
		scene.say("Frankie", "I'll hold her steady. Jump across, Boss!");
		this.beat = RunService.Heartbeat.Connect(() => this.frame());
	}

	private giveButton(player: Player): void {
		const context = new Instance("InputContext");
		context.Name = TRAIN_CONTEXT;
		const action = new Instance("InputAction");
		action.Name = DUCK;
		action.Type = Enum.InputActionType.Bool;
		for (const key of [Enum.KeyCode.LeftControl, Enum.KeyCode.X]) {
			const binding = new Instance("InputBinding");
			binding.KeyCode = key;
			binding.Parent = action;
		}
		action.Parent = context;
		context.Parent = player;
		this.context = context;
	}

	private riderOf({ setup }: Body): Rider {
		const known = this.riders.get(setup.id);
		if (known !== undefined) return known;
		const rider: Rider = {
			flatUntil: 0,
			struck: undefined,
			settled: -1,
			nerve: 0.5,
			about: -1,
			busy: false,
			goal: undefined,
			jumpedAt: 0,
			lands: undefined,
		};
		this.riders.set(setup.id, rider);
		return rider;
	}

	// ── Every frame ────────────────────────────────────────────────────────

	private frame(): void {
		const began = os.clock();
		const { scene } = this;
		const now = scene.now();
		for (const id of scene.stage.people) {
			const body = scene.on.fighters.get(id);
			if (body === undefined || body.root.Parent === undefined || this.hauled.has(id) || this.taken.has(id))
				continue;
			if (!isUp(body.fighter)) continue;
			const rider = this.riderOf(body);
			this.duck(body, rider, now);
			this.beam(body, rider, now);
			if (!body.setup.isPlayer) this.legs(body, rider);
			if (body.root.Position.Y < OFF_TRAIN) this.fell(body);
		}
		this.whistle(now);
		this.fallBehind(now);
		this.spent += os.clock() - began;
	}

	private whistle(now: number): void {
		const boss = this.scene.boss();
		if (boss === undefined) return;
		const { z } = this.scene.spotOf(boss);
		const bridge = nextBridge(this.line, z, now, WARNS);
		if (bridge === undefined || bridge.seconds < 0.5 || bridge.which === this.whistledFor) return;
		this.whistledFor = bridge.which;
		this.scene.say("Lou", "LOW BRIDGE! Get DOWN!");
	}

	// ── Lying flat ─────────────────────────────────────────────────────────

	private duck(body: Body, rider: Rider, now: number): void {
		const { z } = this.scene.spotOf(body);
		const bridge = nextBridge(this.line, z, now, WARNS);
		const seconds = bridge?.seconds;
		const over = seconds !== undefined ? now + seconds + LIES_AFTER : now + LIES_ANYWAY;
		const wasFlat = now < rider.flatUntil;
		if (body.setup.isPlayer) {
			const player = Players.GetPlayerFromCharacter(body.model);
			const action = player?.FindFirstChild(TRAIN_CONTEXT)?.FindFirstChild(DUCK) as InputAction | undefined;
			// One press lasts until the bridge is gone. Nobody has to hold anything.
			if ((action?.GetState() as unknown) === true && seconds !== undefined && seconds < 1.6)
				rider.flatUntil = over;
			else if ((action?.GetState() as unknown) === true && !wasFlat) rider.flatUntil = now + 0.6;
		} else if (bridge !== undefined && seconds !== undefined && !wasFlat && this.stands(body)) {
			if (rider.about !== bridge.which && seconds > 1) {
				rider.about = bridge.which;
				rider.nerve = this.rng.nextNumber();
				rider.busy = now - body.metAt < 3 || body.fighter.stance.phase !== "ready";
			}
			const helpless = isExposed(body.fighter.stance) || body.fighter.stance.phase === "broken";
			if (!helpless && heeds(seconds, rider.busy, rider.nerve)) rider.flatUntil = over;
		}
		const flat = now < rider.flatUntil;
		if (flat === (body.record.GetAttribute(FLAT) === true)) return;
		body.record.SetAttribute(FLAT, flat);
		body.record.SetAttribute(FighterAttribute.Mood, flat ? "flat" : "");
		this.scene.on.fighters.root(body.setup.id, flat);
	}

	/** High enough for a beam to matter. */
	private stands(body: Body): boolean {
		return isHit(body.root.Position.Y, false);
	}

	private beam(body: Body, rider: Rider, now: number): void {
		const { z } = this.scene.spotOf(body);
		const bridge = underBridge(this.line, z, now);
		const flat = now < rider.flatUntil;
		if (bridge !== undefined && bridge !== rider.settled && rider.struck === undefined) {
			if (isHit(body.root.Position.Y, flat)) rider.struck = { bridge, at: now };
			else if (flat) rider.settled = bridge;
		}
		const { struck } = rider;
		if (struck === undefined) return;
		if (flat) {
			// Down in time on their own screen.
			rider.settled = struck.bridge;
			rider.struck = undefined;
		} else if (now - struck.at >= GRACE || !body.setup.isPlayer) {
			rider.settled = struck.bridge;
			rider.struck = undefined;
			this.swept(body);
		}
	}

	/** The beam wins. */
	private swept(body: Body): void {
		const { scene } = this;
		const { fighters } = scene.on;
		const { id, name, isPlayer } = body.setup;
		this.log.push(string.format("%.1f beam %s", scene.now() - this.line.startedAt, name));
		if (!isPlayer) {
			this.counts.beamRivals += 1;
			applyDamage(body.fighter, 1000, os.clock());
			const way = fighters.dropAt(id, new Vector3(0, 12, 20), "bat", true);
			fighters.knock(id, way, 40);
			fighters.refresh(id);
			if (body.setup.owner === 0) scene.say("Lou", `And ${name} did NOT get down!`);
			return;
		}
		this.counts.beamBoss += 1;
		applyDamage(body.fighter, math.min(BEAM_HURTS, body.fighter.health - 1), os.clock());
		// Flat on their back, and nobody kicks them while they are there.
		const { humanoid, root } = body;
		fighters.root(id, true);
		fighters.setEncounter(id, 0);
		humanoid.PlatformStand = true;
		root.AssemblyLinearVelocity = new Vector3(0, 16, 15);
		root.AssemblyAngularVelocity = root.CFrame.RightVector.mul(6);
		task.delay(SPRAWLS, () => {
			if (body.root.Parent === undefined) return;
			humanoid.PlatformStand = false;
			const { x, z } = scene.spotOf(body);
			const pad = PADS[padAt(z)];
			if (body.root.Position.Y > OFF_TRAIN) {
				const spot = { x: math.clamp(x, -pad.wide, pad.wide), z: math.clamp(z, pad.z0 + 1, pad.z1 - 1) };
				fighters.place(id, scene.world(spot), pad.top, root.CFrame.LookVector.mul(new Vector3(1, 0, 1)));
			}
			fighters.root(id, false);
			fighters.setEncounter(id, scene.stage.encounter);
		});
	}

	// ── Over the gaps ──────────────────────────────────────────────────────

	private legs({ humanoid, root }: Body, rider: Rider): void {
		const { goal } = rider;
		if (goal === undefined || os.clock() - goal.at > 0.6) return;
		const { originX, originZ } = this.scene.placement;
		const here = { x: root.Position.X - originX, z: root.Position.Z - originZ };
		const inAir = humanoid.FloorMaterial === Enum.Material.Air;
		if (!inAir && os.clock() - rider.jumpedAt > 0.15) rider.lands = undefined;
		// Still on the truck: across first, like the Boss.
		const waits = here.x > 7;
		const step = waits
			? { to: this.aboardAt !== undefined ? { x: 2.5, z: here.z } : here, jump: here.x < TRUCK_X - 2.6 }
			: stepTo(here, root.Position.Y, goal.to);
		const to = rider.lands ?? step.to;
		humanoid.MoveTo(new Vector3(originX + to.x, root.Position.Y, originZ + to.z));
		if (!step.jump || inAir || os.clock() - rider.jumpedAt < 0.5) return;
		rider.jumpedAt = os.clock();
		rider.lands = step.to;
		this.counts.jumps += 1;
		humanoid.Jump = true;
	}

	/** Nobody falls off for good. They catch the last ladder, and climb. */
	private fell(body: Body): void {
		const { scene } = this;
		const { id, name } = body.setup;
		const { root, humanoid } = body;
		const { z } = scene.spotOf(body);
		const { hang, top, height } = ladderFor(z);
		this.counts.fell += 1;
		this.log.push(string.format("%.1f fell %s at %.0f", scene.now() - this.line.startedAt, name, z));
		this.hauled.add(id);
		scene.on.fighters.root(id, true);
		root.Anchored = true;
		const from = scene.place(hang, math.max(OFF_TRAIN + 1, height - 8));
		const up = scene.place(hang, height + 2);
		const over = scene.place(top, height + MIDDLE + 0.2);
		const facing = new Vector3(-math.sign(hang.x), 0, 0);
		humanoid.ChangeState(Enum.HumanoidStateType.Climbing);
		task.spawn(() => {
			const began = os.clock();
			for (;;) {
				const share = math.min(1, (os.clock() - began) / CLIMBS);
				const at = share < 0.82 ? from.Lerp(up, share / 0.82) : up.Lerp(over, (share - 0.82) / 0.18);
				if (root.Parent === undefined) break;
				body.model.PivotTo(CFrame.lookAt(at, at.add(facing)));
				if (share >= 1) break;
				task.wait();
			}
			root.Anchored = false;
			this.hauled.delete(id);
			scene.on.fighters.root(id, false);
		});
	}

	// ── The last wagon ─────────────────────────────────────────────────────

	private letGo(): void {
		if (this.letGoAt !== undefined) return;
		const { scene, set } = this;
		this.letGoAt = scene.now();
		set.folder.SetAttribute(LET_GO, this.letGoAt);
		set.lever.Color = Color3.fromRGB(90, 200, 120);
		for (const part of set.last) part.CanCollide = false;
		const { z0 } = WAGONS[3];
		for (const id of scene.rivals) {
			const body = scene.on.fighters.get(id);
			if (body === undefined) continue;
			const at = scene.spotOf(body);
			if (at.z < z0 - 1) continue;
			body.root.Anchored = true;
			scene.on.fighters.root(id, true);
			scene.on.fighters.setEncounter(id, 0);
			this.taken.set(id, at);
			if (isUp(body.fighter)) scene.say(body.setup.name, "Hey. HEY! Come BACK here!");
		}
		// Everybody on it goes along, drawn smoothly on the screen.
		const glides = new Array<Glide>();
		for (const [id] of this.taken) {
			const model = scene.on.fighters.get(id)!.model;
			const from = model.GetPivot();
			for (let step = 0; step < 16; step++) {
				const [a, b] = [behindBy(step * 0.5), behindBy((step + 1) * 0.5)];
				glides.push({
					thing: model,
					after: step * 0.5,
					seconds: 0.5,
					way: [from.add(new Vector3(0, 0, a)), from.add(new Vector3(0, 0, b))],
					slows: false,
				});
			}
		}
		scene.on.remotes.get(RemoteName.Glide)!.FireClient(scene.family.player, glides);
		scene.say("Frankie", "There goes the caboose! Wave, everybody!");
	}

	private fallBehind(now: number): void {
		const { letGoAt, scene } = this;
		if (letGoAt === undefined || now - letGoAt < 8.2 || this.taken.size() === 0) return;
		for (const [id] of this.taken) scene.on.crew.dismiss(id);
		this.taken.clear();
	}

	// ── What the job service asks ──────────────────────────────────────────

	public step(): void {
		const { scene } = this;
		this.sendNext();
		const boss = scene.boss();
		if (boss === undefined || this.aboardAt !== undefined) return;
		if (scene.spotOf(boss).x > 6) return;
		this.aboardAt = scene.now();
		scene.say("Frankie", "You're on! I'll meet you at the crossing.");
		const { seen, solid } = this.set.truck;
		for (const part of solid) part.CanCollide = false;
		const from = seen.GetPivot();
		const way = [from, from.add(new Vector3(2, 0, 30)), from.add(new Vector3(5, 0, 190))];
		scene.on.remotes
			.get(RemoteName.Glide)!
			.FireClient(scene.family.player, [{ thing: seen, after: 0.8, seconds: 7, way, slows: false }]);
		task.delay(8, () => seen.Destroy());
	}

	private sendNext(): void {
		const { scene, aboardAt } = this;
		if (aboardAt === undefined || this.joined >= scene.rivals.size()) return;
		const now = scene.now();
		const last = scene.on.fighters.get(scene.rivals[this.joined - 1] ?? "")?.fighter;
		const waits = this.joined > 0 && last !== undefined && isUp(last) && now - this.joinedAt < NEXT_AFTER;
		if (waits || now - aboardAt < 0.6) return;
		const id = scene.rivals[this.joined];
		this.joined += 1;
		this.joinedAt = now;
		if (this.taken.has(id)) return;
		scene.on.fighters.setEncounter(id, scene.stage.encounter);
		const boss = scene.boss();
		if (boss !== undefined) scene.on.crew.alert([id], scene.on.fighters.pointOf(boss));
		if (this.joined > 1) scene.say("Lou", "Here comes another one!");
	}

	private standing(): number {
		const { fighters } = this.scene.on;
		return this.scene.rivals
			.filter((id) => {
				const fighter = fighters.get(id)?.fighter;
				return fighter !== undefined && isUp(fighter) && !this.taken.has(id);
			})
			.size();
	}

	public choreFor(_boss: Body, here: Spot): Chore | undefined {
		if (this.letGoAt !== undefined || !this.scene.near(here, PIN, PIN_REACH) || here.z > 40) return undefined;
		return { key: "pin", label: "Pull the pin", seconds: 1, done: () => this.letGo() };
	}
	public exit(): Spot {
		return { x: 0, z: -95 };
	}
	public task(): string {
		if (this.aboardAt === undefined) return "Jump onto the flatcar";
		if (this.letGoAt === undefined)
			return this.standing() > 0 ? "Clear the train, or cut the caboose loose" : "Pull the pin on the caboose";
		return this.standing() > 0 ? "Clear the train" : "To the front of the train";
	}
	public units(): number {
		return this.letGoAt !== undefined && this.standing() === 0 ? 1 : 0;
	}
	public goal(): Goal | undefined {
		if (this.aboardAt === undefined) return { at: { x: 2, z: -28 }, label: "The train" };
		if (this.letGoAt === undefined) return { at: PIN, label: "Coupling" };
		return this.standing() === 0 ? { at: this.exit(), label: "Front" } : undefined;
	}
	public close(): void {
		this.beat?.Disconnect();
		this.context?.Destroy();
		this.scene.on.crew.guides.delete(this.scene.site);
		for (const [id] of this.riders) {
			const body = this.scene.on.fighters.get(id);
			body?.record.SetAttribute(FLAT, undefined);
			body?.record.SetAttribute(FighterAttribute.Mood, "");
		}
	}
}
