/** What recruits and rivals make of the room they fight in. Now and then, by who they are, and never all at once. */

import { Room } from "server/props/Room";
import { Thing } from "server/props/Thing";
import { CombatService } from "server/services/CombatService";
import { Body } from "server/services/FighterService";
import { Point } from "shared/carry/carryRules";
import { isGun } from "shared/combat/weapons";
import { isInReach } from "shared/props/choose";
import { HELD, isHeld } from "shared/props/held";
import { fancies, SIDE_WAITS, tasteOf, THINKS_AGAIN, USED_LATELY } from "shared/props/tastes";

const FLAT = new Vector3(1, 0, 1);
const FEET = new Vector3(0, -3, 0);
/** With somebody this close nobody turns away for something that is not right beside them. */
const IN_THEIR_FACE = 5;
const RIGHT_HERE = 9;
/** They give up on it after this, or when they are hit on the way with somebody right behind them. */
const ON_THE_WAY = 3;
/** The first idea comes a moment into the fight. */
const SETTLES_IN = 2;
/** Too near to throw at anybody. */
const THROWS_FROM = 4.6;
const HOLDS_ON = 7;
/** Nobody gets a chair thrown at them the moment after a punch. */
const BREATHES = 1.2;

export interface May {
	/** It is their turn to attack. */
	readonly turn: boolean;
	/** Nobody has told them to be anywhere. */
	readonly roam: boolean;
}

interface Idea {
	nextAt: number;
	going: { readonly thing: Thing; readonly since: number } | undefined;
	grabbedAt: number;
	/** What they have made up their mind to do with it. */
	throws: boolean;
}

export class PropMind {
	private readonly ideas = new Map<Body, Idea>();
	private readonly sides = new Map<string, number>();

	constructor(private readonly combat: CombatService) {}

	/** Returns where they have to go for it, as long as they are on their way to something. */
	public think(room: Room, body: Body, foe: Body, { roam, turn }: May): Point | undefined {
		const now = os.clock();
		const idea = this.ideaOf(body, now);
		const taste = tasteOf(body.stats.nature?.trait);
		const held = room.holds(body);
		// Whoever waits may throw something in between, as long as nobody else has just hit them or thrown anything.
		const between = now > (this.sides.get(body.setup.team) ?? 0) && now - foe.struckAt > BREATHES;
		const may = turn || between;
		const gap = foe.root.Position.sub(body.root.Position).mul(FLAT).Magnitude;
		if (held !== undefined) {
			idea.going = undefined;
			const { far } = HELD[held].thrown;
			const inRange = gap > THROWS_FROM && gap < far * 0.9;
			const tired = now - idea.grabbedAt > HOLDS_ON && gap > THROWS_FROM;
			if (may && inRange && (idea.throws || tired) && this.sees(body, foe) && room.hurl(body, foe)) {
				idea.nextAt = now + USED_LATELY;
				this.sides.set(body.setup.team, now + SIDE_WAITS);
			}
			return undefined;
		}
		const { going } = idea;
		if (going !== undefined) {
			const caught = body.struckAt > going.since && gap < IN_THEIR_FACE + 2;
			const lost = now - going.since > ON_THE_WAY || caught;
			if (lost || !room.things.has(going.thing) || !room.isUsable(going.thing, body)) {
				idea.going = undefined;
				idea.nextAt = now + THINKS_AGAIN;
				return undefined;
			}
			const { at } = going.thing;
			if (!isInReach(body.root.Position.add(FEET), going.thing)) return { x: at.X, z: at.Z };
			idea.going = undefined;
			// By now they may have walked away from where it would go, or it is somebody else's turn.
			if (!room.wouldMeet(going.thing, body, foe) || (!may && !isHeld(going.thing.id))) return undefined;
			if (room.use(body, going.thing)) {
				idea.grabbedAt = now;
				idea.throws = math.random() < taste.throws;
				idea.nextAt = now + USED_LATELY * (0.8 + math.random() * 0.5);
				this.sides.set(body.setup.team, now + SIDE_WAITS);
			}
			return undefined;
		}
		if (now < idea.nextAt || isGun(body.fighter.weapon)) return undefined;
		idea.nextAt = now + THINKS_AGAIN;
		if (now < (this.sides.get(body.setup.team) ?? 0) || math.random() > taste.eager) return undefined;
		const close = gap < IN_THEIR_FACE || !roam;
		const feet = body.root.Position.add(FEET);
		const options = new Array<Thing>();
		for (const thing of room.things) {
			const walk = thing.at.sub(feet);
			if (math.abs(walk.Y) > 4 || walk.Magnitude > (close ? RIGHT_HERE : 16)) continue;
			// Whoever waits for their turn has time to look for something. Setting something off is an attack.
			if ((may || isHeld(thing.id)) && room.isUsable(thing, body)) options.push(thing);
		}
		const pick = fancies(
			taste,
			options.map((thing) => ({
				id: thing.id,
				walk: thing.at.sub(feet).Magnitude,
				worthwhile: room.wouldMeet(thing, body, foe),
			})),
			room.last,
		);
		if (pick < 0) return undefined;
		idea.going = { thing: options[pick], since: now };
		const { at } = options[pick];
		return { x: at.X, z: at.Z };
	}

	private ideaOf(body: Body, now: number): Idea {
		const known = this.ideas.get(body);
		if (known !== undefined) return known;
		if (this.ideas.size() > 40)
			for (const [other] of this.ideas) if (other.root.Parent === undefined) this.ideas.delete(other);
		const idea: Idea = {
			nextAt: now + SETTLES_IN + math.random() * 3,
			going: undefined,
			grabbedAt: 0,
			throws: false,
		};
		this.ideas.set(body, idea);
		return idea;
	}

	private sees(body: Body, foe: Body): boolean {
		return this.combat.clearLine(body.root.Position, foe.root.Position);
	}
}
