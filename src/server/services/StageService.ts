/**
 * A private place for one fight: a job, a takeover, practice or a raid. It is
 * built when needed, far from the city, and taken away afterwards. Knows who
 * is on it, but not what they are there for.
 */

import { CarryService } from "server/services/CarryService";
import { dressOf } from "shared/family/people/looks";
import { bossId, CrewService, CrewSetup } from "server/services/CrewService";
import { Family, FamilyService, GUARD_SLOTS, streamTo } from "server/services/FamilyService";
import { FighterService, Shape } from "server/services/FighterService";
import { Point } from "shared/carry/carryRules";
import { CORNERS, postOf } from "shared/defense/layout";
import { DefenseSheet, usablePost } from "shared/defense/sheet";
import { statsOf } from "shared/family/crewTraits";
import { LOOK_COLORS } from "shared/family/looks";
import { mannerOf } from "shared/family/home/signature";
import { SITES } from "shared/world/sites";
import { toWorld } from "shared/world/worldMap";

export interface Stage {
	readonly site: number;
	readonly encounter: number;
	/** Everyone brought in or hired. */
	readonly people: Set<string>;
	readonly hired: Set<string>;
	place: Instance | undefined;
	/** Whether people here can hurt each other yet. */
	live: boolean;
	closed: boolean;
	/** Who was kept out of the fight when everything stopped, such as people sitting in a car. */
	aside?: ReadonlySet<string>;
}

export interface Entrance {
	readonly at: Point;
	readonly facing?: Vector3;
	/** Where a Boss who was knocked out gets up. */
	readonly returnTo: Point;
	/** Where their wounded are carried. */
	readonly rescueAt: Point;
	/** A Boss gets up alone after a moment. Otherwise somebody has to help. */
	readonly returns: boolean;
	/** In the middle of a night: nobody is armed or healed again on the way in. */
	readonly as?: Shape;
}

export class StageService {
	constructor(
		private readonly fighters: FighterService,
		private readonly carry: CarryService,
		private readonly crew: CrewService,
		private readonly families: FamilyService,
	) {}

	/** Yields while the place is built and sent to the Boss's screen. */
	public open(site: number, family: Family, build: () => Instance, arrival: Point): Stage {
		const stage: Stage = {
			site,
			encounter: this.fighters.newEncounter(),
			people: new Set<string>(),
			hired: new Set<string>(),
			place: build(),
			live: false,
			closed: false,
		};
		streamTo(family.player, arrival);
		return stage;
	}

	/** Bring in someone who already has a body: a Boss, or crew from home. */
	public enter(stage: Stage, id: string, entrance: Entrance): void {
		const body = this.fighters.get(id);
		if (body === undefined || stage.closed) return;
		stage.people.add(id);
		body.site = stage.site;
		body.returnTo = entrance.returnTo;
		body.rescueAt = entrance.rescueAt;
		body.returns = entrance.returns;
		this.carry.forceDrop(body);
		this.fighters.arm(id, entrance.as);
		if (!body.setup.isPlayer) this.crew.station(id, entrance.at, undefined, false);
		this.families.dress(id, "field");
		this.fighters.place(id, entrance.at, 0, entrance.facing);
		this.fighters.draw(id, true);
		this.fighters.root(id, !stage.live);
		this.fighters.setEncounter(id, stage.live ? stage.encounter : 0);
	}

	/** Someone who exists only here. Their body takes a moment to load. */
	public hire(
		stage: Stage,
		setup: CrewSetup,
		about: { rescueAt: Point; defending: boolean; ready?: () => void },
	): void {
		stage.people.add(setup.id);
		stage.hired.add(setup.id);
		task.spawn(() => {
			this.crew.hire(setup);
			const body = this.fighters.get(setup.id);
			if (body === undefined) return;
			if (stage.closed) {
				this.crew.dismiss(setup.id);
				return;
			}
			body.site = stage.site;
			body.rescueAt = about.rescueAt;
			body.returns = false;
			this.fighters.arm(setup.id);
			this.crew.station(setup.id, setup.at, setup.post, about.defending, setup.patrolTo);
			this.fighters.draw(setup.id, true);
			this.fighters.root(setup.id, !stage.live);
			this.fighters.setEncounter(setup.id, stage.live ? stage.encounter : 0);
			about.ready?.();
		});
	}

	/** Put a family's guards where their plan says, with their own names, weapons and skills. */
	public postGuards(
		stage: Stage,
		sheet: DefenseSheet,
		about: { readonly team: string; readonly owner: number; readonly home: number; readonly rescueAt: Point },
		bodyFor: (index: number) => string,
	): void {
		const placement = SITES[stage.site];
		sheet.guards.forEach(({ recruit, plan, gear, arms }, index) => {
			const { order } = plan;
			const patrol = order.kind === "patrol";
			const spot = patrol
				? { ...CORNERS[order.from], y: 0 }
				: postOf(sheet.plan, usablePost(order.post, sheet.built));
			const at = { ...toWorld(placement, spot), floor: spot.y };
			this.hire(
				stage,
				{
					id: bodyFor(index),
					name: recruit.name.split(" ")[0],
					team: about.team,
					home: about.home,
					owner: about.owner,
					slot: GUARD_SLOTS[index],
					weapon: recruit.weapon,
					jacket: Color3.fromRGB(...LOOK_COLORS[recruit.look % LOOK_COLORS.size()]),
					dress: dressOf(recruit, "field"),
					manner: mannerOf(recruit),
					stats: statsOf(recruit, gear),
					arms,
					at,
					post: at,
					patrolTo: patrol ? toWorld(placement, CORNERS[order.to]) : undefined,
					rescues: plan.rescues,
					savable: true,
				},
				{ rescueAt: about.rescueAt, defending: true },
			);
		});
	}

	/** Let everyone fight, or hold them all still and safe. Whoever was kept out of it before stays out of it. */
	public setLive(stage: Stage, live: boolean): void {
		if (!live && stage.live) stage.aside = this.keptOut(stage);
		const aside = live ? stage.aside : undefined;
		if (live) stage.aside = undefined;
		stage.live = live;
		for (const id of stage.people) {
			if (aside?.has(id) === true) continue;
			this.fighters.root(id, !live);
			this.fighters.setEncounter(id, live ? stage.encounter : 0);
		}
	}

	/** A Boss is never among them: one who comes back stands on their own feet. */
	private keptOut(stage: Stage): ReadonlySet<string> {
		const out = new Set<string>();
		for (const id of stage.people) {
			const body = this.fighters.get(id);
			if (body !== undefined && !body.setup.isPlayer && body.fighter.encounter === 0) out.add(id);
		}
		return out;
	}

	/** Everyone on this side who is still on their feet. */
	public standing(stage: Stage, team: string): number {
		let count = 0;
		for (const id of stage.people) {
			const body = this.fighters.get(id);
			if (body === undefined || body.setup.team !== team) continue;
			if (body.fighter.downSince === undefined && !body.fighter.sittingOut) count += 1;
		}
		return count;
	}

	/** It is over here: everything is put down and the hired hands are sent away. Visitors stay where they are. */
	public empty(stage: Stage): void {
		if (stage.closed) return;
		stage.closed = true;
		this.carry.watch(stage.site, undefined);
		for (const id of stage.people) {
			const body = this.fighters.get(id);
			if (body !== undefined) this.carry.forceDrop(body);
		}
		this.carry.clear(stage.site);
		for (const id of stage.hired) this.crew.dismiss(id);
	}

	/** Send the hired hands away, bring the visitors home and take the place down. */
	public close(stage: Stage, visitors: ReadonlyArray<Family>): void {
		this.empty(stage);
		for (const family of visitors) this.families.bringHome(family, stage.people.has(bossId(family.id)));
		stage.place?.Destroy();
		stage.place = undefined;
	}
}
