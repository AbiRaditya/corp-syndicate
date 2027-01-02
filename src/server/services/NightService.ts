/**
 * Whole nights out, from the door to the morning. The rules are in
 * shared/night, and what is played on the way is a part for the job service.
 * This knows what comes after what, where everybody stands meanwhile, and
 * when it is saved. In between people stand by their car on a street of their
 * own: that is the same after a stop and after coming back from a lost
 * connection, and the last place can go before the next one is built.
 */

import { makeScenario } from "server/jobs/scenarios";
import { Part, PartEnding } from "server/jobs/part";
import { makeRaid, RaidScenario } from "server/night/raids";
import { buildRoadside } from "server/night/roadside";
import { Services } from "server/jobs/scene";
import { bossId } from "server/services/CrewService";
import { Family } from "server/services/FamilyService";
import { JobService } from "server/services/JobService";
import { Stage } from "server/services/StageService";
import { leadsFor } from "shared/campaign/next";
import { findRecruit, isHealthy } from "shared/family/familyRules";
import { lineupOf } from "shared/family/operations";
import { releasedVersions } from "shared/jobs/catalog";
import { noteVisit } from "shared/jobs/rotation";
import { bookNight, NightEnding } from "shared/night/booking";
import {
	ableCrew,
	beginNight,
	BOSS_KEY,
	comeBack,
	DRIVE_SECONDS,
	endRaid,
	endStop,
	isFirstRaid,
	Night,
	Offer,
	rivalLock,
	setOut,
	spareAll,
	startRaid,
	stepBack,
	StopEnd,
	takeTrick,
} from "shared/night/night";
import { NightRequest } from "shared/night/requests";
import { RivalId, RIVALS } from "shared/night/rivals";
import { DANGERS, STOPS } from "shared/night/stops";
import { BESIDE_CAR } from "shared/places/roadside";
import { Goods } from "shared/raid/raidRules";
import { RemoteName } from "shared/remotes";
import { Rng } from "shared/rng";
import { roadSite, SITES } from "shared/world/sites";
import { toWorld } from "shared/world/worldMap";
import { nerveOf, wordOf } from "shared/watch/nerve";

const HttpService = game.GetService("HttpService");
const Workspace = game.GetService("Workspace");
const SEEDS = 1e6;
/** From the car to the street. */
const TOWARDS = new Vector3(0, 0, 1);

interface RaidNews {
	readonly raided: boolean;
	readonly beaten: boolean;
}

/** Who is out together, while they are on this server. What has to last is in the save of each of them. */
interface Trip {
	/** All of them have the same night before them: the same rival, seed, stops and tricks. The first one's is asked. */
	readonly families: Set<Family>;
	/** The street they stand in between two stops. */
	stage: Stage | undefined;
	/** They are being taken to it, and the last place may still be there. */
	moving: boolean;
}

/** The night of somebody who is out. */
function nightOf({ state }: Family): Night {
	return state.night!;
}

function hostOf(trip: Trip): Family {
	return [...trip.families][0];
}

export class NightService {
	private readonly trips = new Map<number, Trip>();
	private readonly rng = new Rng(os.time() + 23);
	private runs = 0;

	constructor(
		private readonly on: Services,
		private readonly jobs: JobService,
	) {}

	// ── What a Boss can ask for ────────────────────────────────────────────

	/** Returns why not. */
	public ask(family: Family, request: NightRequest): string | undefined {
		if (request.kind === "begin") return this.begin(family, request.rival, request.crew);
		const trip = this.trips.get(family.id);
		if (trip === undefined || nightOf(family).phase !== "choose") return undefined;
		if (request.kind === "home") {
			this.goHome(trip, "home");
			return undefined;
		}
		if (request.kind !== "trick" && nightOf(family).found !== undefined) return "Pick one of the two first";
		for (const each of trip.families) {
			const night = nightOf(each);
			if (request.kind === "trick") takeTrick(night, request.trick);
			else if (request.kind === "stop") setOut(night, request.offer);
			else if (!startRaid(night)) return "Do something on the way first";
		}
		this.keep(trip);
		const { now, phase } = nightOf(family);
		if (phase === "stop" && now !== undefined) task.spawn(() => this.visit(trip, now));
		else if (phase === "raid") task.spawn(() => this.raid(trip));
		return undefined;
	}

	private begin(family: Family, rival: RivalId, crew: ReadonlyArray<number>): string | undefined {
		const { state } = family;
		const waits = state.pendingRaid ?? state.pendingRescue ?? state.night;
		if (family.activity !== undefined || waits !== undefined) return "You're busy";
		const locked = rivalLock(state.rivals, rival);
		if (locked !== undefined) return locked;
		const ready = crew.every((id) => {
			const recruit = findRecruit(state, id);
			return recruit !== undefined && isHealthy(recruit) && recruit.assignment === "field";
		});
		if (!ready) return "Pick up to two healthy people from your field crew";
		state.night = beginNight({
			id: `night:${HttpService.GenerateGUID(false)}`,
			rival,
			seed: this.rng.nextInteger(1, SEEDS),
			lineup: { ...lineupOf(state, "field"), crew: [...crew] },
			first: !state.opened,
		});
		state.works.extra = undefined;
		// Nobody has to go anywhere to choose the first stop. They plan it where they are.
		this.keep(this.setUp(family));
		return undefined;
	}

	private setUp(family: Family): Trip {
		const trip: Trip = { families: new Set([family]), stage: undefined, moving: false };
		this.trips.set(family.id, trip);
		family.activity = "night";
		this.bringAlong(family);
		return trip;
	}

	/** Whoever is not along, or not any more, is not out on the street either. */
	private bringAlong(family: Family): void {
		family.along = ableCrew(nightOf(family));
		this.on.families.syncCrew(family);
	}

	/** At every choice: on their screens, and in the save. */
	private keep(trip: Trip): void {
		for (const family of trip.families) {
			this.on.families.publish(family);
			family.save.saveNow();
		}
	}

	private isOut(trip: Trip): boolean {
		return trip.families.size() > 0;
	}

	// ── On the way ─────────────────────────────────────────────────────────

	private visit(trip: Trip, { dangers, seed, stop, twist }: Offer): void {
		const [version] = releasedVersions(stop, true);
		const isNew = noteVisit(hostOf(trip).state, stop, version.id);
		const host = hostOf(trip);
		const night = nightOf(host);
		const { done } = night;
		const nerve = nerveOf({
			base: STOPS[stop].nerve,
			done: done.size(),
			dangers: dangers.size(),
			first: this.isFirst(host),
			alone: trip.families.size() === 1 && ableCrew(night).size() === 0,
		});
		const tonight = dangers.map((id) => DANGERS[id].title).join("  ·  ");
		this.play(trip, {
			title: STOPS[stop].title,
			card: isNew ? undefined : { place: STOPS[stop].title, tonight: tonight !== "" ? tonight : "All quiet" },
			setup: { version: version.id, seed, twist, dangers, nerve },
			word: wordOf(nerve, done.size()),
			make: (scene) => makeScenario(stop, version.id, scene)!,
			over: (how, ends) => this.stopOver(trip, how, ends),
		});
	}

	private raid(trip: Trip): void {
		const { rival, seed, tricks } = nightOf(hostOf(trip));
		const first = isFirstRaid(hostOf(trip).state.rivals);
		let raid: RaidScenario;
		this.play(trip, {
			title: RIVALS[rival].title,
			card: { place: RIVALS[rival].title, tonight: RIVALS[rival].boss },
			setup: { version: rival, seed },
			make: (scene) => (raid = makeRaid(scene, { rival, tricks, first })),
			over: (how, ends) => this.raidOver(trip, how, ends, raid.taken()),
		});
	}

	/** Yields while they are still on their way to the car. */
	private play(trip: Trip, part: Pick<Part, "title" | "card" | "setup" | "word" | "make" | "over">): void {
		const arrivesAt = os.clock() + DRIVE_SECONDS;
		while (trip.moving) task.wait();
		if (!this.isOut(trip)) return;
		const host = hostOf(trip);
		const { done, id, pickedUp } = nightOf(host);
		this.jobs.play(host, {
			...part,
			id: `${id}:${done.size() + 1}:${++this.runs}`,
			first: this.isFirst(host),
			conditionsOf: (family) => nightOf(family).conditions,
			pickedUp,
			arrivesAt,
			arrived: () => this.leaveStreet(trip),
			failed: () => this.turnBack(trip),
		});
	}

	/** They never got in. It has cost them nothing but the drive. */
	private turnBack(trip: Trip): void {
		for (const family of trip.families) {
			stepBack(nightOf(family));
			this.tell(family, "No way through tonight. You're back where you were, and nothing is lost");
		}
		if (trip.stage === undefined && this.isOut(trip)) this.goOn(trip);
		else this.keep(trip);
	}

	/** The very first thing a new family does: nobody is lost, and it can be tried as often as it takes. */
	private isFirst(family: Family): boolean {
		return !family.state.opened && nightOf(family).done.size() === 0;
	}

	// ── It is over, one way or another ─────────────────────────────────────

	private stopOver(trip: Trip, how: PartEnding, ends: ReadonlyMap<Family, StopEnd>): void {
		if (how === "dropped") {
			this.forget(trip);
			return;
		}
		let caught = how === "beaten";
		for (const [family, ending] of ends) {
			const first = this.isFirst(family);
			if (first && ending.units === 0) {
				caught = false;
				stepBack(nightOf(family));
				this.tell(family, "Nobody got hurt for real. Try that one again");
			} else endStop(nightOf(family), first ? spareAll(ending) : ending);
		}
		if (caught) this.goHome(trip, "caught");
		else this.goOn(trip);
	}

	private raidOver(trip: Trip, how: PartEnding, ends: ReadonlyMap<Family, StopEnd>, taken: Goods): void {
		if (how === "dropped") {
			this.forget(trip);
			return;
		}
		let beaten = how === "left";
		for (const [family, ending] of ends) beaten = endRaid(nightOf(family), { ...ending, taken }) && beaten;
		this.goHome(trip, how === "beaten" ? "caught" : "home", { raided: true, beaten });
	}

	/** Back to where there is something to choose. Yields until they stand there. */
	private goOn(trip: Trip): void {
		const { families, stages } = this.on;
		trip.moving = true;
		for (const family of trip.families) {
			this.bringAlong(family);
			families.clearPassing(family);
		}
		this.keep(trip);
		const host = hostOf(trip);
		if (host.gone) {
			// They left during the last scene, and find it all as it is now.
			this.forget(trip);
			return;
		}
		const site = roadSite(host.home);
		const at = toWorld(SITES[site], BESIDE_CAR[0]);
		const stage = stages.open(site, host, () => buildRoadside(SITES[site], host.state), at);
		for (const family of trip.families) families.muster(family, at);
		trip.stage = stage;
		this.standByCar(trip, stage);
		trip.moving = false;
		// They may have left, or gone home, while they were on their way.
		if (!this.isOut(trip)) this.leaveStreet(trip);
	}

	private standByCar({ families: all }: Trip, stage: Stage): void {
		const { families, fighters, stages } = this.on;
		const street = SITES[stage.site];
		let place = 0;
		for (const family of all)
			for (const id of [bossId(family.id), ...families.fieldCrew(family)]) {
				const at = toWorld(street, BESIDE_CAR[place++ % BESIDE_CAR.size()]);
				const who = families.recruitOf(family, id)?.id;
				const as = nightOf(family).conditions[who !== undefined ? tostring(who) : BOSS_KEY];
				stages.enter(stage, id, { at, facing: TOWARDS, returnTo: at, rescueAt: at, returns: true, as });
				fighters.draw(id, false);
			}
	}

	private leaveStreet(trip: Trip): void {
		if (trip.stage !== undefined) this.on.stages.close(trip.stage, []);
		trip.stage = undefined;
	}

	private forget(trip: Trip): void {
		for (const family of trip.families) this.trips.delete(family.id);
		trip.families.clear();
		this.leaveStreet(trip);
	}

	/** Once for the whole night. */
	private goHome(trip: Trip, ending: NightEnding, raid: RaidNews = { raided: false, beaten: false }): void {
		const all = [...trip.families];
		for (const family of all) {
			family.along = undefined;
			family.activity = undefined;
			this.on.families.bringHome(family, true);
		}
		this.forget(trip);
		for (const family of all) this.book(family, ending, raid);
	}

	private book(family: Family, ending: NightEnding, raid: RaidNews): void {
		// Open on another server by now: it goes on from the last choice there.
		if (!family.save.isOpen()) return;
		const { state } = family;
		const night = nightOf(family);
		const about = { ...raid, now: Workspace.GetServerTimeNow() };
		// Called off before anything was done: that was no night at all.
		const report = night.done.size() > 0 ? bookNight(state, night, ending, about, this.rng) : undefined;
		state.night = undefined;
		this.on.families.settled(family);
		if (report === undefined || family.gone) return;
		const lead = leadsFor(state).main;
		this.on.remotes.get(RemoteName.Report)!.FireClient(family.player, { ...report, next: lead });
	}

	// ── Coming and going ───────────────────────────────────────────────────

	/** They were out when this family was last saved. */
	public resume(family: Family): void {
		const { night } = family.state;
		if (night === undefined) return;
		const how = comeBack(night);
		const trip = this.setUp(family);
		if (how === "caught") {
			this.tell(family, "The connection dropped again, and the night is over. Nobody was left behind for it");
			this.goHome(trip, "caught");
			return;
		}
		if (how === "again") this.tell(family, "You lost the connection. You're back where you were before");
		task.spawn(() => this.goOn(trip));
	}

	/** Call it once the job service has heard. `waits` is whether a part is kept for them. */
	public bossLeft(family: Family, waits: boolean): void {
		const trip = this.trips.get(family.id);
		if (trip === undefined || waits) return;
		// Nothing had begun yet, so nobody has lost the connection in the middle of it.
		stepBack(nightOf(family));
		this.trips.delete(family.id);
		trip.families.delete(family);
		if (!this.isOut(trip)) this.leaveStreet(trip);
	}

	/** The server closes under somebody who is playing. That is not their fault, so it does not count as leaving. */
	public serverCloses({ gone, state }: Family): void {
		if (!gone && state.night !== undefined) stepBack(state.night);
	}

	private tell(family: Family, message: string): void {
		if (!family.gone) this.on.remotes.get(RemoteName.Notice)!.FireClient(family.player, message);
	}
}
