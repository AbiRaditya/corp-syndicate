/** Fights on paper: two people who think alike, and only one of them makes use of the room. */

import { describe, expect, it } from "../framework";
import { DuelView, newMind, think } from "shared/crew/meleeBrain";
import {
	finishStrike,
	jolt,
	meet,
	meetShield,
	newStance,
	PLAIN_SKILL,
	setGuard,
	settle,
	Stance,
	startHurl,
	startStrike,
	stun,
	trySidestep,
} from "shared/combat/melee";
import { MELEE, MeleeId, Strike, strikeDamage } from "shared/combat/weapons";
import { HELD, HELD_IDS, HeldId } from "shared/props/held";
import { HURL_RECOVERS, HURL_WARNING } from "shared/props/choose";
import { USED_LATELY } from "shared/props/tastes";
import { Rng } from "shared/rng";

interface Side {
	readonly stance: Stance;
	readonly mind: ReturnType<typeof newMind>;
	health: number;
	struck: number;
	lands: number | undefined;
	strike: Strike;
	weapon: MeleeId;
	/** Blows that are left in what they hold, and when they look for the next. */
	left: number;
	again: number;
	hurls: { readonly leaves: number; readonly there: number; readonly busy: number } | undefined;
	held: number;
}

const STEP = 0.05;
/** Going there and bending down, a few steps away from the other one. */
const FETCHES = 1.4;
const THROWN_FROM = 10;

function newSide(again: number): Side {
	return {
		stance: newStance(),
		mind: newMind(),
		health: 100,
		struck: -99,
		lands: undefined,
		strike: "light",
		weapon: "bat",
		left: 0,
		again,
		hurls: undefined,
		held: 0,
	};
}

/** Returns whether the first one wins, how long it took, and the share of time the second was held up. */
function fight(rng: Rng, things: ReadonlyArray<HeldId>, throws: number) {
	const [a, b] = [newSide(things.size() > 0 ? 1 + rng.nextNumber() * 3 : math.huge), newSide(math.huge)];
	let now = 0;
	let apartTill = 0;
	// Neither of them always thinks first.
	const order =
		rng.nextNumber() < 0.5
			? ([
					[a, b],
					[b, a],
				] as const)
			: ([
					[b, a],
					[a, b],
				] as const);
	while (a.health > 0 && b.health > 0 && now < 90) {
		now += STEP;
		for (const [me, them] of order) {
			settle(me.stance, now);
			if (me.stance.phase === "recover") me.held += STEP;
			const takes = (damage: number) => {
				them.health -= damage;
				them.struck = now;
			};
			const { hurls } = me;
			if (hurls !== undefined && now >= hurls.there) {
				me.hurls = undefined;
				const thing = me.weapon as HeldId;
				const { holds, hurts } = HELD[thing].thrown;
				if (hurls.busy === me.stance.until || me.stance.phase === "ready") {
					me.weapon = "bat";
					if (meet(them.stance, "light", true, now, PLAIN_SKILL, thing) === "hit") {
						takes(hurts);
						jolt(them.stance, holds, now);
					}
				}
			}
			if (me.lands !== undefined && now >= me.lands) {
				me.lands = undefined;
				if (me.stance.phase === me.strike) {
					finishStrike(me.stance, me.weapon, true, now, PLAIN_SKILL);
					const lid = them.weapon === "lid" && them.stance.phase === "guard";
					const contact = lid
						? meetShield(them.stance, me.strike, now, PLAIN_SKILL)
						: meet(them.stance, me.strike, true, now, PLAIN_SKILL, me.weapon);
					if (lid) them.left -= 1;
					if (contact === "hit") {
						takes(strikeDamage(me.weapon, me.strike));
						stun(them.stance, me.weapon, me.strike, now);
					}
					if (me.weapon !== "bat") me.left -= me.strike === "heavy" ? 2 : 1;
				}
			}
			if (me.weapon !== "bat" && me.left <= 0 && me.hurls === undefined) me.weapon = "bat";
			if (now >= me.again && me.stance.phase === "ready") {
				me.again = now + USED_LATELY;
				me.weapon = things[rng.nextInteger(0, things.size() - 1)];
				me.left = HELD[me.weapon as HeldId].blows;
				// While they fetch it they neither strike nor guard.
				me.mind.nextAt = now + FETCHES;
				apartTill = now + FETCHES;
				me.mind.guardUntil = 0;
				if (rng.nextNumber() < throws) {
					const leaves = startHurl(me.stance, now, FETCHES + HURL_WARNING, HURL_RECOVERS);
					const there = leaves! + THROWN_FROM / HELD[me.weapon as HeldId].thrown.speed;
					apartTill = there;
					me.hurls = { leaves: leaves!, there, busy: me.stance.until };
				}
			}
			if (me.hurls !== undefined) continue;
			const view: DuelView = {
				now,
				gap: now < apartTill ? THROWN_FROM : 3.7,
				reach: MELEE[me.weapon].reach - 0.4,
				theirReach: MELEE[them.weapon].reach,
				me: me.stance,
				them: them.stance,
				facingMe: true,
				reaction: 0.45,
				struckAgo: now - me.struck,
				patience: 1,
				shielded: me.weapon === "lid",
				roll: () => rng.nextNumber(),
			};
			const move = think(me.mind, view);
			if (move.guard !== me.stance.guarding) setGuard(me.stance, move.guard, now, PLAIN_SKILL);
			if (move.step === true) trySidestep(me.stance, now);
			if (move.strike !== undefined) {
				me.strike = move.strike;
				me.lands = startStrike(me.stance, me.weapon, move.strike, now, 0.28);
			}
		}
	}
	return { won: b.health <= 0, seconds: now, held: b.held / now };
}

function play(things: ReadonlyArray<HeldId>, throws: number, seed = 11, rounds = 500) {
	const rng = new Rng(seed);
	let [won, seconds, held] = [0, 0, 0];
	for (let i = 0; i < rounds; i++) {
		const result = fight(rng, things, throws);
		if (result.won) won += 1;
		seconds += result.seconds;
		held += result.held;
	}
	return { won: won / rounds, seconds: seconds / rounds, held: held / rounds };
}

describe("A fight with the room in it", () => {
	const plain = play([], 0);

	it("is fair when nobody uses anything", () => {
		if (plain.won < 0.42 || plain.won > 0.58) throw `${plain.won} of them`;
	});

	it("is a little better for whoever does, and never decided by it", () => {
		const all = play(HELD_IDS, 0.5);
		const note = `${all.won} instead of ${plain.won}, in ${all.seconds} instead of ${plain.seconds} seconds`;
		if (all.won < plain.won - 0.08 || all.won > 0.66) throw note;
		if (math.abs(all.seconds - plain.seconds) > plain.seconds * 0.3) throw note;
	});

	it("has no single thing that wins it", () => {
		const out = new Array<string>();
		let wrong = false;
		for (const id of HELD_IDS) {
			const { held, won } = play([id], 0.5, 23, 400);
			out.push(`${id} ${math.round(won * 100)}% held ${math.round(held * 100)}%`);
			// A newspaper is allowed to lose.
			if (won > 0.7 || (won < 0.36 && id !== "newspaper")) wrong = true;
		}
		if (wrong) throw out.join(", ");
	});

	it("goes on hurting less per second than a bat does, blow for blow", () => {
		for (const id of HELD_IDS) {
			const { interval, light } = MELEE[id];
			if (light / interval > (MELEE.bat.light / MELEE.bat.interval) * 1.02) throw id;
			expect(strikeDamage(id, "heavy") < strikeDamage("bat", "heavy")).toBe(true);
		}
	});
});
