/**
 * Who does what. First what is possible, then what the Boss said, then people
 * who are down, then whoever is in danger, then the objective, and whoever is
 * left stays near the Boss. The same situation always gives the same answer.
 */

import { distance, Point } from "shared/carry/carryRules";
import { CrewOrder, sameOrder } from "shared/crew/orders";
import {
	Cargo,
	Helper,
	lootClaim,
	personClaim,
	Reason,
	shutterClaim,
	Situation,
	Task,
	Threat,
} from "shared/crew/tasks";
import { CHARACTERS, leanOf, Urge, Work } from "shared/crew/traits";
import { TraitId } from "shared/family/familyTypes";

/** A rival this close to somebody who cannot defend themselves is a threat to them. */
export const THREAT_REACH = 20;
/** Whoever is already dealing with a rival keeps at it until they are this much farther away. */
const LETS_GO = 7;
/** A rival this close to the Boss, or to somebody with full hands, is worth stopping. */
const NEAR_US = 20;
/** One who is only beside themselves is, too, as long as that is this close to the Boss. */
const STAYS_WITHIN = 26;
/** Nobody runs farther than this to protect somebody. */
const PROTECT_REACH = 45;
/** Whoever fits the work best gets it, if they are at most this much later than the quickest. */
const FIT_SECONDS = 3;
/** How far from the Boss somebody goes because they feel like it. */
const URGE_REACH = 32;
/** A grudge goes a little farther. */
const GRUDGE_REACH = 40;
/** Room for a hit or a detour on the way to somebody whose time is running out. */
const SPARE_SECONDS = 1.5;

/** Somebody with full hands, or on their way to fill them. */
interface Ward {
	readonly id: string;
	readonly at: Point;
	/** Where they are going. Whoever stands there is a danger too. */
	readonly goal?: Point;
}

interface Fit {
	readonly specialty?: Helper["specialty"];
	readonly habit?: Helper["habit"];
	readonly work?: Work;
}

const PROTECTS: Fit = { specialty: "enforcer", habit: "watch", work: "protect" };
const FETCHES: Fit = { specialty: "driver", habit: "courier", work: "fetch" };
const SAVES: Fit = { habit: "responder", work: "save" };
const HELPS: Fit = { habit: "responder", work: "help" };
const REPAIRS: Fit = { specialty: "fixer" };
const STOPS: Fit = { specialty: "enforcer", work: "stop" };

function suits(helper: Helper, fit: Fit): number {
	// Being trained for it counts most, then what they have learned, then who they are.
	const trained = fit.specialty !== undefined && helper.specialty === fit.specialty ? 4 : 0;
	const learned = fit.habit !== undefined && helper.habit === fit.habit ? 2 : 0;
	return trained + learned + leanOf(helper.trait, fit.work);
}

/** Who somebody goes for because of who they are, if there is anybody. */
function urgeOf(urge: Urge, { boss, threats }: Situation, helper: Helper, handled: Set<string>): Threat | undefined {
	const already = helper.current?.order.targetId;
	const reach = urge === "grudge" ? GRUDGE_REACH : urge === "boss" ? THREAT_REACH : URGE_REACH;
	let best: Threat | undefined;
	let least = math.huge;
	for (const threat of threats) {
		if (handled.has(threat.id)) continue;
		const mine = threat.id === already;
		const far = distance(threat.at, boss.at);
		if (far > reach + (mine ? LETS_GO : 0)) continue;
		if (urge === "grudge" && threat.wronged !== true) continue;
		if (urge === "copy" && boss.fighting === undefined) continue;
		// Somebody else's fight, unless there is no other.
		const busy = threat.id === boss.fighting;
		if (busy && urge === "spare") continue;
		const cost = (urge === "boss" ? far : distance(threat.at, helper.at)) + (busy ? 100 : 0) - (mine ? LETS_GO : 0);
		if (cost < least) [best, least] = [threat, cost];
	}
	return best;
}

export function assign(situation: Situation): Map<string, Task> {
	const { helpers, boss, threats, heldBy } = situation;
	const tasks = new Map<string, Task>();
	const taken = new Set<string>();
	let free = new Array<Helper>();

	const give = (helper: Helper, order: CrewOrder, reason: Reason, claim?: string, trait?: TraitId, line?: string) => {
		const { current } = helper;
		// The very same order stays the very same object, so a route is never thrown away for nothing.
		const same = current !== undefined && current.reason === reason && sameOrder(current.order, order);
		tasks.set(helper.id, same ? current : { order, reason, claim, trait, line });
		if (claim !== undefined) taken.add(claim);
		free = free.filter((each) => each !== helper);
	};
	const isOpen = (claim: string, helper?: Helper) => {
		if (taken.has(claim) || helper?.givenUp?.has(claim) === true) return false;
		const holder = heldBy(claim);
		return holder === undefined || helpers.some((each) => each.id === holder);
	};
	/** The best of those who are free, or nobody. `seconds` is undefined when they cannot do it at all. */
	const pick = (fit: Fit, seconds: (helper: Helper) => number | undefined, claim?: string): Helper | undefined => {
		let quickest = math.huge;
		const able = new Array<{ readonly helper: Helper; readonly seconds: number }>();
		for (const helper of free) {
			if (claim !== undefined && !isOpen(claim, helper)) continue;
			let needs = seconds(helper);
			if (needs === undefined) continue;
			if (claim !== undefined && helper.current?.claim === claim) needs -= CHARACTERS[helper.trait].keeps;
			quickest = math.min(quickest, needs);
			able.push({ helper, seconds: needs });
		}
		const keeper = able.find((each) => claim !== undefined && each.helper.current?.claim === claim);
		if (keeper !== undefined && keeper.seconds <= quickest) return keeper.helper;
		const close = able.filter((each) => each.seconds <= quickest + FIT_SECONDS);
		const rank = (each: { readonly helper: Helper }) => suits(each.helper, fit);
		close.sort((a, b) => {
			const [mine, theirs] = [rank(a), rank(b)];
			if (mine !== theirs) return mine > theirs;
			return a.seconds !== b.seconds ? a.seconds < b.seconds : a.helper.slot < b.helper.slot;
		});
		return close[0]?.helper;
	};
	const walk = (helper: Helper, to: Point) => distance(helper.at, to) / helper.pace;
	/** The trait that made them the one for this, if it did. */
	const because = ({ trait }: Helper, work: Work) => (leanOf(trait, work) > 0 ? trait : undefined);

	// ── What is already settled ────────────────────────────────────────────
	for (const helper of helpers) {
		const { given, current, holding } = helper;
		if (given !== undefined) {
			const claim =
				given.lootId !== undefined
					? lootClaim(given.lootId)
					: given.kind === "rescue" && given.allyId !== undefined
						? personClaim(given.allyId)
						: undefined;
			give(helper, given, "order", claim);
		} else if (holding !== "nothing") {
			// Full hands: this trip comes first, whoever they are.
			const carries = current?.order.kind === (holding === "loot" ? "collect" : "rescue");
			const order: CrewOrder = carries
				? current!.order
				: { kind: holding === "loot" ? "collect" : "rescue", point: helper.at };
			give(helper, order, "carry", carries ? current!.claim : undefined);
		} else free.push(helper);
	}

	// ── People who are down ────────────────────────────────────────────────
	const down = [...situation.casualties].filter((each) => !each.carried);
	down.sort((a, b) => {
		// Getting the Boss up gives everybody their orders back.
		if ((a.id === boss.id) !== (b.id === boss.id)) return a.id === boss.id;
		return (a.left ?? math.huge) < (b.left ?? math.huge);
	});
	for (const casualty of down) {
		const claim = personClaim(casualty.id);
		if (!isOpen(claim)) continue;
		const { to } = casualty;
		const rescuer = pick(
			casualty.id === boss.id ? HELPS : SAVES,
			(helper) => {
				const carrying = to !== undefined ? distance(casualty.at, to) / helper.allyPace : 0;
				const needs = walk(helper, casualty.at) + helper.liftSeconds + carrying;
				return casualty.left !== undefined && needs + SPARE_SECONDS >= casualty.left ? undefined : needs;
			},
			claim,
		);
		if (rescuer !== undefined)
			give(rescuer, { kind: "rescue", point: casualty.at, allyId: casualty.id }, "emergency", claim);
	}

	const nearestTo = (at: Point, reach: number, skip?: Set<string>): Threat | undefined => {
		let best: Threat | undefined;
		for (const threat of threats) {
			const gap = distance(threat.at, at);
			if (gap > reach || skip?.has(threat.id) === true) continue;
			if (best === undefined || gap < distance(best.at, at)) best = threat;
		}
		return best;
	};
	const handled = new Set<string>();
	const isOn = (claim: string) => free.some((helper) => helper.current?.claim === claim);

	const wards = new Array<Ward>();
	const goFor = (runner: Helper, cargo: Cargo, line?: string) => {
		const trait = line !== undefined ? runner.trait : because(runner, "fetch");
		const order: CrewOrder = { kind: "collect", point: cargo.at, lootId: cargo.id };
		give(runner, order, "objective", lootClaim(cargo.id), trait, line);
		wards.push({ id: runner.id, at: runner.at, goal: cargo.at });
	};
	const fetches = (cargo: Cargo) => {
		const claim = lootClaim(cargo.id);
		if (!isOpen(claim)) return;
		const runner = pick(FETCHES, (helper) => walk(helper, cargo.at) + helper.pickupSeconds, claim);
		if (runner !== undefined) goFor(runner, cargo);
	};
	// Whoever is on their way stays on it. A rival beside the route is for their partner,
	// or the two would trade places at every step.
	for (const cargo of situation.cargo) {
		if (free.some((helper) => helper.current?.claim === lootClaim(cargo.id))) fetches(cargo);
	}

	// ── What some people do before anybody asks ────────────────────────────
	for (const helper of [...free]) {
		const { urge, line } = CHARACTERS[helper.trait];
		if (urge === undefined) continue;
		const target = urgeOf(urge, situation, helper, handled);
		if (target !== undefined && isOpen(`stop ${target.id}`, helper)) {
			handled.add(target.id);
			// Beside the Boss means between them and whoever comes. The others go and get their rival.
			const order: CrewOrder =
				urge === "boss"
					? { kind: "protect", point: boss.at, allyId: boss.id, targetId: target.id }
					: { kind: "intercept", point: target.at, targetId: target.id };
			give(helper, order, "protect", `stop ${target.id}`, helper.trait, line);
			continue;
		}
		if (urge !== "copy" || !boss.holding) continue;
		const [cargo] = situation.cargo.filter((each) => isOpen(lootClaim(each.id), helper));
		if (cargo !== undefined) goFor(helper, cargo, line);
	}

	// ── Whoever cannot defend themselves ───────────────────────────────────
	if (boss.up && boss.holding) wards.push({ id: boss.id, at: boss.at });
	for (const helper of helpers) {
		const order = tasks.get(helper.id)?.order;
		if (wards.some((ward) => ward.id === helper.id)) continue;
		if (helper.holding !== "nothing") wards.push({ id: helper.id, at: helper.at });
		else if (order?.kind === "rescue" || order?.kind === "collect")
			wards.push({ id: helper.id, at: helper.at, goal: order.point });
	}
	const protect = (ward: Ward) => {
		const claim = `protect ${ward.id}`;
		const reach = THREAT_REACH + (isOn(claim) ? LETS_GO : 0);
		const waiting = ward.goal !== undefined ? nearestTo(ward.goal, reach, handled) : undefined;
		const threat = nearestTo(ward.at, reach, handled) ?? waiting;
		if (threat === undefined) return;
		const guard = pick(
			PROTECTS,
			(helper) =>
				helper.id !== ward.id && distance(helper.at, ward.at) <= PROTECT_REACH
					? walk(helper, ward.at)
					: undefined,
			claim,
		);
		if (guard === undefined) return;
		handled.add(threat.id);
		give(
			guard,
			{ kind: "protect", point: ward.at, allyId: ward.id, targetId: threat.id },
			"protect",
			claim,
			because(guard, "protect"),
		);
	};
	for (const ward of wards) protect(ward);

	// ── Rivals on top of us ────────────────────────────────────────────────
	// One each and no more: somebody always stays free for the rest of the work.
	for (const threat of threats) {
		if (handled.has(threat.id) || free.size() === 0) continue;
		// The Boss's own fight, unless it is the only one or goes badly.
		if (threat.id === boss.fighting && threats.size() > 1 && boss.hurt !== true) continue;
		const claim = `stop ${threat.id}`;
		const slack = isOn(claim) ? LETS_GO : 0;
		const near = NEAR_US + slack;
		// Never after a rival who leads them away from everybody else.
		const matters = (helper: Helper) =>
			distance(boss.at, threat.at) <= STAYS_WITHIN + slack ||
			wards.some((ward) => ward.id !== helper.id && distance(ward.at, threat.at) <= near);
		const fighter = pick(
			STOPS,
			(helper) =>
				distance(helper.at, threat.at) <= near && matters(helper) ? walk(helper, threat.at) : undefined,
			claim,
		);
		if (fighter === undefined) continue;
		handled.add(threat.id);
		give(
			fighter,
			{ kind: "intercept", point: threat.at, targetId: threat.id },
			"protect",
			claim,
			because(fighter, "stop"),
		);
	}

	// ── The objective ──────────────────────────────────────────────────────
	// With rivals about, the last one free looks after whoever is carrying.
	const isSpoken = () => free.size() === 0 || (wards.size() > 0 && free.size() === 1 && threats.size() > 0);
	for (const helper of [...free]) {
		if (CHARACTERS[helper.trait].greedy !== true || isSpoken()) continue;
		let best: Cargo | undefined;
		for (const cargo of situation.cargo) {
			if (!isOpen(lootClaim(cargo.id), helper)) continue;
			if (best === undefined || (cargo.worth ?? 0) > (best.worth ?? 0)) best = cargo;
		}
		// With a single thing to fetch it goes to whoever suits it, as always.
		if (best !== undefined && situation.cargo.size() > 1) goFor(helper, best);
	}
	for (const cargo of situation.cargo) {
		if (isSpoken()) break;
		fetches(cargo);
	}
	for (const shutter of situation.shutters) {
		const claim = shutterClaim(shutter.id);
		if (!isOpen(claim)) continue;
		const fixer = pick(REPAIRS, (helper) => walk(helper, shutter.at) + helper.shutterSeconds, claim);
		if (fixer !== undefined) give(fixer, { kind: "repair", point: shutter.at }, "objective", claim);
	}
	if (situation.arriving !== undefined) {
		const claim = "arriving";
		const { arriving } = situation;
		const catcher = pick({}, (h) => (CHARACTERS[h.trait].catches === true ? walk(h, arriving) : undefined), claim);
		if (catcher !== undefined) give(catcher, { kind: "watch", point: arriving }, "objective", claim, catcher.trait);
	}

	// ── Support ────────────────────────────────────────────────────────────
	for (const ward of wards) {
		if (ward.id === boss.id || free.size() === 0) continue;
		const claim = `escort ${ward.id}`;
		const escort = pick(PROTECTS, (helper) => (helper.id !== ward.id ? walk(helper, ward.at) : undefined), claim);
		if (escort === undefined) continue;
		const order: CrewOrder = { kind: "cover", point: ward.at, allyId: ward.id };
		give(escort, order, "support", claim, because(escort, "protect"));
	}
	for (const helper of [...free]) give(helper, { kind: "regroup", point: boss.at }, "support");
	return tasks;
}
