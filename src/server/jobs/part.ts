/**
 * A job that is one part of something bigger, such as a stop of a night. It
 * is played like any contract, but nobody is paid and nobody goes home
 * afterwards: whoever asked for it hears how it went, and goes on from there.
 */

import { Scenario, Scene, Services } from "server/jobs/scene";
import { bossId } from "server/services/CrewService";
import { Family } from "server/services/FamilyService";
import { Shape } from "server/services/FighterService";
import { Rescue } from "shared/family/home/settle";
import { Fired } from "shared/family/operations";
import { Heavy } from "shared/family/people/history";
import { Setup } from "shared/jobs/rotation";
import { BOSS_KEY, Condition, StopEnd } from "shared/night/night";
import { isUp } from "shared/combat/combatRules";

/** "dropped": the Boss lost the connection and did not come back, so nothing of it counts. */
export type PartEnding = "left" | "beaten" | "dropped";

export interface ArrivalCard {
	readonly place: string;
	readonly tonight: string;
}

export interface Part {
	/** Never the same twice. Somebody hired for it who is late is not mistaken for anybody of the next one. */
	readonly id: string;
	readonly title: string;
	readonly setup: Setup;
	readonly make: (scene: Scene) => Scenario;
	/** The first thing a new family ever does. */
	readonly first: boolean;
	/** How everybody of a family is by now. Whoever is missing is fine. */
	readonly conditionsOf: (family: Family) => Readonly<Record<string, Condition>>;
	/** Everybody has been picked up once already. */
	readonly pickedUp: boolean;
	/** What it says on the way in. Missing for whoever has never been there: they get to see all of it. */
	readonly card?: ArrivalCard;
	/** Somebody in the crew says it on the way in. */
	readonly word?: string;
	/** Nobody gets there before this, by os.clock(). */
	readonly arrivesAt: number;
	readonly arrived: () => void;
	/** The place could not be put together. Everybody is where they were before, or has nowhere to stand. */
	readonly failed: () => void;
	/**
	 * Told once, for every family that was there. They are still standing in the place, and all the others are gone. May
	 * yield until they have been taken somewhere else. Then the place is taken down.
	 */
	readonly over: (how: PartEnding, ends: ReadonlyMap<Family, StopEnd>) => void;
}

export interface Absent {
	readonly shape: Shape;
	readonly fired: Fired | undefined;
}

interface Happened extends Pick<StopEnd, "units" | "pickedUp" | "caught" | "aftermath"> {
	/** Carried to the exit, and down without that, by body. */
	readonly saved: ReadonlySet<string>;
	readonly left: ReadonlyArray<string>;
	readonly rescuers: ReadonlySet<number>;
	readonly rescues: ReadonlyArray<Rescue>;
	/** How the Boss was when the connection dropped, for one who is not here. */
	readonly absent: Absent | undefined;
}

/** What is written down at the end, while everybody can still be asked. */
export function endOf({ families, fighters }: Services, family: Family, happened: Happened): StopEnd {
	const { absent, aftermath, caught, left, pickedUp, rescuers, rescues, saved, units } = happened;
	const conditions: Record<string, Condition> = {};
	const inCar = new Array<number>();
	const lost = new Array<number>();
	const heavy = new Array<Heavy>();
	const theirs = fighters.shapeOf(bossId(family.id)) ?? absent?.shape;
	if (theirs !== undefined) conditions[BOSS_KEY] = { health: theirs.health, armor: theirs.armor };
	for (const body of families.fieldCrew(family)) {
		const recruit = families.recruitOf(family, body);
		const known = fighters.get(body);
		if (recruit === undefined || known === undefined) continue;
		const { id } = recruit;
		const { health, armor } = known.fighter;
		if (saved.has(body)) inCar.push(id);
		else if (left.includes(body)) lost.push(id);
		else if (isUp(known.fighter)) conditions[tostring(id)] = { health, armor };
		if (saved.has(body) || left.includes(body)) heavy.push({ id, doing: known.doing });
	}
	return {
		units,
		conditions,
		saved: inCar,
		left: lost,
		pickedUp,
		caught,
		notes: {
			practiced: families.practiceOf(family),
			proofs: families.proofsOf(family),
			heavy,
			rescues: [...rescues],
			rescuers: [...rescuers],
			fired: families.firedBy(family) ?? absent?.fired,
		},
		aftermath,
	};
}
