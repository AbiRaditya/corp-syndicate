/**
 * What one version of a job is to the job service, and what the service lends
 * it. A scenario knows its own place, steps and way to win. Everything jobs
 * share, from the crew to the pay, stays with the service.
 */

import { boardUp } from "server/jobs/dangers/boards";
import { Company } from "server/jobs/dangers/company";
import { LightsOut } from "server/jobs/dangers/lightsOut";
import { RoomSetup } from "server/props/Room";
import { PropService } from "server/props/PropService";
import { CarryService } from "server/services/CarryService";
import { CinematicService } from "server/services/CinematicService";
import { CombatService } from "server/services/CombatService";
import { bossId, CrewService } from "server/services/CrewService";
import { Family, FamilyService } from "server/services/FamilyService";
import { Body, FighterService, Loadout } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { Stage, StageService } from "server/services/StageService";
import { WatchService } from "server/services/WatchService";
import { Watch } from "server/watch/Watch";
import { distance } from "shared/carry/carryRules";
import { GunId, GUNS, WeaponId } from "shared/combat/weapons";
import { Skills, skilledStats } from "shared/family/crewTraits";
import { clearTrack, frameOn, writeTrack } from "shared/jobs/moving";
import { onTrack, Track } from "shared/jobs/track";
import { RemoteName } from "shared/remotes";
import { DangerId } from "shared/night/stops";
import { withArmedChief, withMoreGuards } from "shared/watch/more";
import { withNerve } from "shared/watch/nerve";
import { At } from "shared/watch/senses";
import { WatchPlan } from "shared/watch/plan";
import { Rng } from "shared/rng";
import { RAIN_TAG } from "shared/places/weather";
import { Aftermath } from "shared/jobs/deeds";
import { High } from "shared/places/place";
import { Placed } from "shared/props/kinds";
import { Post, Rect, Spot } from "shared/world/districtLayout";
import { SITES } from "shared/world/sites";
import { ModelId } from "shared/world/models";
import { Placement, toWorld } from "shared/world/worldMap";

const Workspace = game.GetService("Workspace");
/** What is in a gun somebody brings who belongs to a family. */
const BROUGHT = 2;
const GREY = Color3.fromRGB(84, 88, 98);
const REACH = 7;

/** Where to go next, drawn on the Boss's screen. */
export interface Goal {
	readonly at: Spot;
	readonly label: string;
	/** How high up it is, for a place with more than one floor. */
	readonly height?: number;
}

export interface Scenario {
	/** How far its place reaches, when it is not the size of the old works. */
	readonly bounds?: Rect;
	/** Where the Boss and crew arrive, and which way they look. */
	readonly start: Spot;
	readonly facing: Spot;
	/** Nobody fights here, so weapons stay away. */
	readonly peaceful?: boolean;
	/** On the button at the exit once the goal is met. */
	readonly leave: string;
	/** The same, when it changes with what is in the car. */
	leaves?(): string;
	build(): Instance;
	/** Everyone is in place. */
	begin(): void;
	/** Where the Boss leaves from. The wounded are brought here too. */
	exit(): Spot;
	/** How near that is near enough, when it takes more room than usual. */
	exitReach?(): number | undefined;
	/** What to do now, in a few words. */
	task(): string;
	/** How many times over it pays if they leave now. 0 until the goal is met. */
	units(): number;
	goal?(): Goal | undefined;
	choreFor?(boss: Body, here: Spot): Chore | undefined;
	/** The same with their hands full, where it is more than putting it down. */
	whileHolding?(boss: Body): Chore | undefined;
	step?(): void;
	delivered?(itemId: number): void;
	hasRoom?(person: boolean): boolean;
	/** A free recruit may fetch the cases here once the Boss has begun. Elsewhere the crew has parts of its own. */
	readonly crewFetches?: boolean;
	/** How far from the Boss they go for that just now. Anywhere when missing. */
	fetchesWithin?(): number | undefined;
	/** Where the next case is about to land. */
	arriving?(): Spot | undefined;
	/** A shutter that is stuck, and where to stand to free it. */
	stuckShutter?(): Spot | undefined;
	/** A recruit was pointed at this spot. Returns what they answer when it means something special. */
	pointed?(recruit: Body, at: Spot): string | undefined;
	/** A recruit was told something new, or called back. Whatever they were sent to do is off. */
	reordered?(recruit: Body): void;
	/** A short look at the place before anybody can do anything. Calls back once, also when it was skipped. */
	overture?(over: () => void): void;
	/** The Boss can move now. */
	onStage?(): void;
	/** The last look, with the goal met and everybody in the car. */
	finale?(over: () => void): void;
	/** Everybody went down, for the first time. Where they begin again, and everything else is put back by then. */
	secondChance?(): Comeback | undefined;
	/** Somebody was carried to the car. True when they are on their feet again right there, and stay in it. */
	tends?(fighterId: string): boolean;
	/** What is left of it afterwards. */
	aftermath?(): Aftermath;
	/** Why the job is lost, once it is. */
	lost?(): string | undefined;
	close?(): void;
}

export interface Comeback {
	readonly at: High;
	readonly facing: Spot;
}

export interface Services {
	readonly fighters: FighterService;
	readonly carry: CarryService;
	readonly combat: CombatService;
	readonly crew: CrewService;
	readonly families: FamilyService;
	readonly stages: StageService;
	readonly remotes: Map<RemoteName, RemoteEvent>;
	readonly cinematics: CinematicService;
	readonly watches: WatchService;
	readonly props: PropService;
}

/** On a first job, rivals leave more time between attacks. */
const EASY_PATIENCE = 1.8;
/** With this many parts of town in hand, rivals come two at a time sooner. */
const TOUGH_FROM = 3;

export interface Rival {
	readonly name: string;
	readonly weapon: WeaponId;
	/** Somebody else's people, who are on nobody's side but their own. */
	readonly team?: string;
	readonly at: Post;
	readonly walksTo?: Spot;
	readonly jacket?: Color3;
	/** Less than usual for someone who isn't here to fight. */
	readonly health?: number;
	/** As good as somebody with a file, instead of one of a kind. */
	readonly skills?: Skills;
	/** Where they carry what they take. Without one they only defend their post. */
	readonly van?: Spot;
	/** They have a body now, and are where they belong. */
	readonly ready?: (id: string) => void;
}

function armsOf(gun: GunId, rounds = GUNS[gun].magazine * BROUGHT): Loadout {
	return { gun, rounds, policy: "will" };
}

interface Moving {
	readonly mover: PVInstance;
	readonly track: Track;
	readonly arrived?: () => void;
}

export class Scene {
	public readonly placement: Placement;
	/** Decides a version's details. The same setup always plays out the same way. */
	public readonly rng: Rng;
	/** Carried to the exit, by body. */
	public readonly saved = new Set<string>();
	public readonly rivals = new Array<string>();
	private readonly moving = new Map<PVInstance, Moving>();
	private calm = false;
	/** Set by the job service as soon as the place stands. */
	public stage!: Stage;
	/** People on watch who notice, and everything to get past them quietly. Missing where nobody asked for it. */
	public watch: Watch | undefined;
	/** The way in that is shut tonight, by its name. */
	public shut: string | undefined;
	/** What one can see from outside, for somebody to say once it begins. */
	public readonly hints = new Array<string>();
	private lightsOut: LightsOut | undefined;
	private company: Company | undefined;

	constructor(
		public readonly on: Services,
		public readonly family: Family,
		public readonly site: number,
		private readonly seed: number,
		/** A Boss alone, or a family's very first job. */
		public readonly easy: boolean,
		public readonly tutorial: boolean,
		/** Which of the three things that can go wrong does so today. */
		public readonly twist = 0,
		/** What makes it harder tonight. Extra guards and rain are seen to here and on watch, the rest is the job's own. */
		public readonly dangers: ReadonlyArray<DangerId> = [],
		/** How good whoever fights here is tonight. Whoever the job hires later goes through steeled() as well. */
		public readonly nerve = 0,
		/** What the id of everybody hired here begins with. */
		private readonly hires = `job:${family.id}`,
	) {
		this.placement = SITES[site];
		this.rng = new Rng(seed);
	}

	public now(): number {
		return Workspace.GetServerTimeNow();
	}

	public world(spot: Spot): Spot {
		return toWorld(this.placement, spot);
	}

	public place(spot: Spot, y = 0): Vector3 {
		const at = this.world(spot);
		return new Vector3(at.x, y, at.z);
	}

	/** Where someone is, in this place's own studs. */
	public spotOf(body: Body): Spot {
		const at = this.on.fighters.pointOf(body);
		return { x: at.x - this.placement.originX, z: at.z - this.placement.originZ };
	}

	public near(here: Spot, spot: Spot, reach = REACH): boolean {
		return distance(here, spot) <= reach;
	}

	public boss(): Body | undefined {
		return this.on.fighters.get(bossId(this.family.id));
	}

	public crew(): Array<Body> {
		const out = new Array<Body>();
		for (const id of this.on.families.fieldCrew(this.family)) {
			const body = this.on.fighters.get(id);
			if (body !== undefined && body.fighter.downSince === undefined) out.push(body);
		}
		return out;
	}

	/** Something for this Boss's crew to carry to the exit. */
	public putCase(at: Spot, exit: Spot, title = "the case", look?: ModelId): number {
		const pile = { place: "safe", kind: "cash", amount: 1 } as const;
		const id = this.on.carry.put(this.site, pile, this.world(at), this.world(exit), title, look);
		this.on.carry.allow(this.site, this.family.team);
		return id;
	}

	/** Somebody else picks it up again. */
	public takeBack(itemId: number): void {
		this.on.carry.remove(itemId);
	}

	/** Hold back every rival until somebody gives an order. */
	public keepCalm(): void {
		this.calm = true;
	}

	public isCalm(): boolean {
		return this.calm;
	}

	/** Everything a fight can use here. Call it once the place stands, and after the watch if there is one. */
	public furnish(things: ReadonlyArray<Placed>, more: Pick<RoomSetup, "clear" | "pipes"> = {}): void {
		const { placement, site, stage } = this;
		if (stage.place === undefined) return;
		this.on.props.open({
			...more,
			site,
			placement,
			things,
			level: stage.place,
			isOver: () => stage.closed,
			hears: (kind, at) => this.watch?.noise(kind, at),
			bumps: (id) => this.watch?.bump(id),
			isQuiet: () => this.watch?.isLoud() === false,
		});
	}

	/** Under a lamp that is out, somewhere in the world. Only ever on a night when half of them are. */
	public isUnlit(at: At): boolean {
		return this.lightsOut?.isUnlit(at) === true;
	}

	/** Whatever makes it harder tonight that is the same everywhere. Call it a few times a second. */
	public stepDangers(): void {
		this.lightsOut?.step();
		this.company?.step();
	}

	/** From now on people here walk their rounds, and it stays quiet until one of them raises the alarm. */
	public watchOver(plan: WatchPlan): Watch {
		const { dangers, stage } = this;
		const more = dangers.includes("guards") ? withMoreGuards(plan) : plan;
		const good = withNerve(more, this.nerve);
		const watch = this.on.watches.open(this, dangers.includes("foreman") ? withArmedChief(good) : good);
		this.watch = watch;
		const level = stage.place;
		if (level === undefined) return watch;
		if (dangers.includes("dark")) this.lightsOut = new LightsOut(level, watch);
		if (dangers.includes("rain")) level.AddTag(RAIN_TAG);
		if (dangers.includes("locked") && plan.ways !== undefined) {
			const shut = plan.ways[this.seed % plan.ways.size()];
			boardUp(this, level, shut);
			this.shut = shut.name;
			this.hints.push(shut.says);
		}
		if (dangers.includes("crew") && plan.company !== undefined) this.company = new Company(this, plan.company);
		return watch;
	}

	public wakeUp(): void {
		if (!this.calm) return;
		this.calm = false;
		const { stage } = this;
		if (!stage.live) return;
		for (const id of this.rivals) this.on.fighters.setEncounter(id, stage.encounter);
	}

	/** Returns their ids. Their bodies take a moment longer. */
	public hire(rivals: ReadonlyArray<Rival>): Array<string> {
		const hired = new Array<string>();
		for (const { name, weapon, at, walksTo, jacket, health, skills, team, van, ready } of rivals) {
			const id = `${this.hires}:${this.rivals.size()}`;
			this.rivals.push(id);
			hired.push(id);
			const post = { ...this.world(at), floor: at.y };
			this.on.stages.hire(
				this.stage,
				{
					id,
					name,
					team: team ?? `job:${this.family.id}`,
					home: this.family.home,
					owner: 0,
					slot: this.rivals.size(),
					weapon,
					stats: skills !== undefined ? skilledStats(skills) : undefined,
					themselves: skills !== undefined,
					arms: skills?.gun !== undefined ? armsOf(skills.gun, skills.rounds) : undefined,
					jacket: jacket ?? GREY,
					at: post,
					post,
					patrolTo: walksTo !== undefined ? this.world(walksTo) : undefined,
					patience: this.easy ? EASY_PATIENCE : 1,
					// Whoever is nearest on the first job teaches the guard.
					teaches: this.tutorial,
					tough: !this.easy && (skills !== undefined || this.holds() >= TOUGH_FROM),
				},
				{
					rescueAt: van !== undefined ? this.world(van) : post,
					defending: true,
					ready: () => {
						if (health !== undefined) this.weaken(id, health);
						if (this.calm) this.on.fighters.setEncounter(id, 0);
						ready?.(id);
					},
				},
			);
		}
		return hired;
	}

	private holds(): number {
		let held = 0;
		for (const [, mine] of pairs(this.family.state.areas)) if (mine) held += 1;
		return held;
	}

	private weaken(id: string, health: number): void {
		const fighter = this.on.fighters.get(id)?.fighter;
		if (fighter === undefined) return;
		fighter.maxHealth = health;
		fighter.health = health;
		this.on.fighters.refresh(id);
	}

	/** Rivals hear something here and come to look. */
	public alert(at: Spot): void {
		this.wakeUp();
		this.on.crew.alert(this.rivals, this.world(at));
	}

	// ── Moving things ──────────────────────────────────────────────────────

	/** Send something along a route of local spots. The server only moves it for real when people can touch it. */
	public send(
		mover: PVInstance,
		points: ReadonlyArray<Vector3>,
		speed: number,
		extra: { readonly shuttle?: boolean; readonly arrived?: () => void } = {},
	): Track {
		const { originX, originZ } = this.placement;
		const track: Track = {
			points: points.map((point) => point.add(new Vector3(originX, 0, originZ))),
			speed,
			startedAt: this.now(),
			shuttle: extra.shuttle,
		};
		writeTrack(mover, track);
		this.moving.set(mover, { mover, track, arrived: extra.arrived });
		return track;
	}

	/** Stop it where it is now. */
	public halt(mover: PVInstance): void {
		const moving = this.moving.get(mover);
		if (moving === undefined) return;
		const { at, ahead } = onTrack(moving.track, this.now());
		this.moving.delete(mover);
		clearTrack(mover);
		mover.PivotTo(frameOn(at, ahead));
	}

	/** Hold it where it is. Returns how to send it on from there, or nothing if it was not moving. */
	public pause(mover: PVInstance): (() => void) | undefined {
		const moving = this.moving.get(mover);
		if (moving === undefined) return undefined;
		const { at } = onTrack(moving.track, this.now());
		const { points, speed } = moving.track;
		// Everything it has not come past yet.
		let gone = 0;
		const ahead = new Array<Vector3>();
		const travelled = (this.now() - moving.track.startedAt) * speed;
		for (let i = 1; i < points.size(); i++) {
			gone += points[i].sub(points[i - 1]).Magnitude;
			if (gone > travelled) ahead.push(points[i]);
		}
		this.halt(mover);
		const { originX, originZ } = this.placement;
		const rest = [at, ...ahead].map((point) => point.sub(new Vector3(originX, 0, originZ)));
		return () => this.send(mover, rest, speed, { arrived: moving.arrived });
	}

	public whereIs(mover: PVInstance): Spot | undefined {
		const moving = this.moving.get(mover);
		if (moving === undefined) return undefined;
		const { at } = onTrack(moving.track, this.now());
		return { x: at.X - this.placement.originX, z: at.Z - this.placement.originZ };
	}

	public moveAll(): void {
		const now = this.now();
		for (const [mover, moving] of this.moving) {
			const { at, ahead, arrived } = onTrack(moving.track, now);
			mover.PivotTo(frameOn(at, ahead));
			if (!arrived) continue;
			this.moving.delete(mover);
			moving.arrived?.();
		}
	}

	// ── Talking ────────────────────────────────────────────────────────────

	public tell(message: string): void {
		if (!this.family.gone) this.on.remotes.get(RemoteName.Notice)!.FireClient(this.family.player, message);
	}

	/** Someone speaks, or something can be heard. Always written out, so nothing depends on sound. */
	public say(who: string, line: string): void {
		if (!this.family.gone) this.on.remotes.get(RemoteName.Caption)!.FireClient(this.family.player, who, line);
	}
}
