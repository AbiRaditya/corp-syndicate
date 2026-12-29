/**
 * Raids with no engine calls: what is at risk, who may be raided, and what
 * changes hands. Time always comes in as an argument, in seconds.
 */

import { Allied, peaceWith } from "shared/family/community/alliance";
import {
	ALL_AREAS,
	MOST_CRATES,
	RAID_PREPARE_SECONDS,
	RAID_SECONDS,
	RAID_SHARE,
	REPEAT_SECONDS,
	REVENGE_SECONDS,
	SHIELD_SECONDS,
	TILL_SHARE,
} from "shared/config/balance";
import { Haul } from "shared/raid/raidEconomy";
import { Business } from "shared/world/districtLayout";

// ── Money ──────────────────────────────────────────────────────────────────

export interface Goods {
	readonly cash: number;
	readonly crates: number;
}

/** What a family owns. Goods set aside for a raid stay theirs but cannot be spent. */
export class Treasury {
	private held: Goods = { cash: 0, crates: 0 };

	/** The purse is the family's own saved record, changed in place. */
	constructor(private readonly purse: { cash: number; crates: number }) {}

	public total(): Goods {
		return { cash: this.purse.cash, crates: this.purse.crates };
	}

	public spendable(): Goods {
		return { cash: this.purse.cash - this.held.cash, crates: this.purse.crates - this.held.crates };
	}

	public setAside(goods: Goods): void {
		this.held = goods;
	}

	/** What was set aside can be spent again. Settling a raid changes the purse itself. */
	public release(): void {
		this.held = { cash: 0, crates: 0 };
	}

	/** Pay for something, or change nothing when it is not affordable. */
	public spend(cost: Goods): boolean {
		const free = this.spendable();
		if (free.cash < cost.cash || free.crates < cost.crates) return false;
		this.purse.cash -= cost.cash;
		this.purse.crates -= cost.crates;
		return true;
	}
}

export type LootPlace = "safe" | "warehouse" | "jewelry case" | Business;

export interface LootPile {
	readonly place: LootPlace;
	readonly kind: "cash" | "crate" | "jewel";
	/** Dollars. Crates and jewels are always one each. */
	readonly amount: number;
}

export function atRisk(owned: Goods): Goods {
	return {
		cash: math.floor(owned.cash * RAID_SHARE + 1e-6),
		crates: math.min(MOST_CRATES, math.floor(owned.crates * RAID_SHARE + 1e-6)),
	};
}

/**
 * Everything a raid can take, as things to pick up. Tills share 40% of the
 * cash, rounded down. The safe holds the rest in two bags, the odd dollar in
 * the first.
 */
export function planLoot(owned: Goods, staffed: ReadonlyArray<Business>, jewel: boolean): Array<LootPile> {
	const risk = atRisk(owned);
	const till = staffed.size() > 0 ? math.floor((risk.cash * TILL_SHARE) / staffed.size() + 1e-6) : 0;
	const safe = risk.cash - till * staffed.size();
	const piles = new Array<LootPile>();
	piles.push({ place: "safe", kind: "cash", amount: math.ceil(safe / 2) });
	piles.push({ place: "safe", kind: "cash", amount: math.floor(safe / 2) });
	for (const place of staffed) piles.push({ place, kind: "cash", amount: till });
	for (let i = 0; i < risk.crates; i++) piles.push({ place: "warehouse", kind: "crate", amount: 1 });
	if (jewel) piles.push({ place: "jewelry case", kind: "jewel", amount: 1 });
	return piles.filter((pile) => pile.amount > 0);
}

export function addUp(piles: ReadonlyArray<LootPile>): Haul {
	let cash = 0;
	let crates = 0;
	let jewelry = 0;
	for (const pile of piles) {
		if (pile.kind === "cash") cash += pile.amount;
		else if (pile.kind === "crate") crates += pile.amount;
		else jewelry += pile.amount;
	}
	return { cash, crates, jewelry };
}

// ── Who can be raided ──────────────────────────────────────────────────────

export interface RaidRecord {
	paidJobs: number;
	shieldUntil: number;
	/** When this family last raided each other one, by id. Plain records, so they can be saved. */
	readonly lastRaided: Record<string, number>;
	/** Until when this family may still take revenge on each attacker. */
	readonly revengeOn: Record<string, number>;
	/** Raided while away, and the Boss has not seen the report yet. */
	offlineSpent: boolean;
}

export function newRecord(): RaidRecord {
	return { paidJobs: 0, shieldUntil: 0, lastRaided: {}, revengeOn: {}, offlineSpent: false };
}

export interface Contender {
	readonly id: number;
	readonly record: RaidRecord;
	/** How many of the five areas they hold. */
	readonly areas: number;
	/** In a raid, on a job, or not settled in yet. */
	readonly busy: boolean;
	/** Nobody is home. */
	readonly offline: boolean;
	/** Nothing worth taking. */
	readonly empty: boolean;
	/** Allies, and those who were until yesterday. */
	readonly ties?: { readonly allied?: Allied; readonly apart: Record<string, number> };
}

function minutes(seconds: number): string {
	const whole = math.max(1, math.ceil(seconds / 60));
	return whole === 1 ? "1 minute" : `${whole} minutes`;
}

export function hasRevenge(attacker: Contender, target: Contender, now: number): boolean {
	return (attacker.record.revengeOn[tostring(target.id)] ?? 0) > now;
}

/** Why this raid is not allowed, in words for the player, or undefined when it is. */
export function raidBlocked(attacker: Contender, target: Contender, now: number): string | undefined {
	if (attacker.id === target.id) return "That's your own district";
	if (attacker.areas < ALL_AREAS) return `You hold ${attacker.areas} of ${ALL_AREAS} areas. Take them all first`;
	if (target.areas < ALL_AREAS) return "They don't hold their whole district yet";
	const peace =
		(attacker.ties && peaceWith(attacker.ties, target.id, now)) ??
		(target.ties && peaceWith(target.ties, attacker.id, now));
	if (peace !== undefined) return peace;
	if (attacker.busy) return "You're busy";
	if (target.busy) return "Busy right now";
	if (target.empty) return "Nothing worth taking";
	if (target.offline && target.record.offlineSpent) return "Already raided while they were away";
	const again = (attacker.record.lastRaided[tostring(target.id)] ?? -math.huge) + REPEAT_SECONDS;
	if (again > now) return `You can raid them again in ${minutes(again - now)}`;
	if (hasRevenge(attacker, target, now)) return undefined;
	if (target.record.shieldUntil > now) return `Shielded for ${minutes(target.record.shieldUntil - now)}`;
	return undefined;
}

/** Old entries stop nobody and this is saved, so let them go. */
function forget(times: Record<string, number>, before: number): void {
	for (const [id, at] of pairs(times)) if (at <= before) delete times[id];
}

export function rememberRaid(attacker: RaidRecord, targetId: number, now: number): void {
	forget(attacker.lastRaided, now - REPEAT_SECONDS);
	attacker.lastRaided[tostring(targetId)] = now;
}

export function rememberDefense(
	target: RaidRecord,
	attackerId: number,
	revenge: boolean,
	offline: boolean,
	now: number,
): void {
	target.shieldUntil = now + SHIELD_SECONDS;
	if (offline) target.offlineSpent = true;
	forget(target.revengeOn, now);
	// A revenge raid does not earn revenge back.
	if (!revenge) target.revengeOn[tostring(attackerId)] = now + REVENGE_SECONDS;
}

/** A fair fight is within this many strength points, and still acceptable within the second. */
const BANDS = [10, 20] as const;

/**
 * Up to three rivals, the closest in strength first. A family owed revenge is
 * always on the list, and so is one they can pay for when there is any. `anyone` is for the friends' round, so they always find
 * each other.
 */
export function matchRivals<
	T extends { readonly strength: number; readonly revenge?: boolean; readonly soloFee?: number },
>(mine: number, rivals: ReadonlyArray<T>, anyone = false, budget = math.huge): Array<T> {
	const within = (band: number) =>
		rivals.filter((each) => each.revenge === true || math.abs(each.strength - mine) <= band);
	const [close, wide] = [within(BANDS[0]), within(BANDS[1])];
	const near = anyone ? [...rivals] : close.size() > 0 ? close : wide;
	near.sort((a, b) => math.abs(a.strength - mine) < math.abs(b.strength - mine));
	// While friends are testing they can always find each other, however many there are.
	if (anyone) return near;
	const shown = near.filter((_, index) => index < 3);
	const canPay = (each: T) => (each.soloFee ?? 0) <= budget;
	const cheaper = shown.some(canPay) ? undefined : near.find(canPay);
	if (cheaper !== undefined) shown[shown.size() - 1] = cheaper;
	return shown;
}

// ── The clock ──────────────────────────────────────────────────────────────

export type RaidPhase = "prepare" | "raid" | "over";
export type RaidEnding = "time" | "everything taken" | "drove off" | "attacker left";

export interface RaidClock {
	phase: RaidPhase;
	endsAt: number;
	ending: RaidEnding | undefined;
}

export function startClock(now: number): RaidClock {
	return { phase: "prepare", endsAt: now + RAID_PREPARE_SECONDS, ending: undefined };
}

/** Move the raid on. Returns the phase it has just entered, if it changed. */
export function tickClock(
	clock: RaidClock,
	now: number,
	attackerHere: boolean,
	/** Loot still to take, or someone still to carry out. */
	workLeft: boolean,
): RaidPhase | undefined {
	if (clock.phase === "over") return undefined;
	const finish = (ending: RaidEnding): RaidPhase => {
		clock.phase = "over";
		clock.ending = ending;
		return "over";
	};
	if (!attackerHere) return finish("attacker left");
	if (clock.phase === "raid" && !workLeft) return finish("everything taken");
	if (now < clock.endsAt) return undefined;
	if (clock.phase === "raid") return finish("time");
	clock.phase = "raid";
	clock.endsAt = now + RAID_SECONDS;
	return "raid";
}
