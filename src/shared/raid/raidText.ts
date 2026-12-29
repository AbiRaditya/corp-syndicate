/**
 * What the raid screens say, and the sums behind it, with no engine calls.
 * Prices come from the same quote the server charges, so the two cannot disagree.
 */

import { ALL_AREAS, RESCUE_SECONDS } from "shared/config/balance";
import { jewelInCase, RivalCard } from "shared/defense/sheet";
import { areasHeld, dollars, openAreas, REVIVE_COST, REVIVE_SECONDS } from "shared/family/familyRules";
import { listNames, plural } from "shared/family/familyText";
import { FamilyState, Jewel, Keepsake } from "shared/family/familyTypes";
import { Fate } from "shared/raid/casualties";
import { CRATE_VALUE, CrewSize, Haul, JEWELRY_VALUE, Quote, quoteFor, valueOf } from "shared/raid/raidEconomy";
import { RaidOutcome, RaidReport } from "shared/raid/settlement";
import { firedText } from "shared/family/operations";
import { Target } from "shared/campaign/chapters";
import { AREA_INFO } from "shared/world/campaign";

const REVIVE_HOURS = REVIVE_SECONDS / 3600;
export const NPC_LABEL = "NPC block: free, small, nobody can die";

/** One line of a price list or a result. */
export interface Figure {
	readonly label: string;
	readonly amount: string;
	readonly tone?: "good" | "bad";
	/** What the other lines come to. */
	readonly sum?: boolean;
}

// ── Words ──────────────────────────────────────────────────────────────────

/** "$90, 3 crates and a piece of jewelry", or "nothing" */
export function haulText(haul: Haul): string {
	const parts = new Array<string>();
	if (haul.cash > 0) parts.push(dollars(haul.cash));
	if (haul.crates > 0) parts.push(plural(haul.crates, "crate"));
	if (haul.jewelry > 0) parts.push(haul.jewelry === 1 ? "a piece of jewelry" : `${haul.jewelry} pieces of jewelry`);
	const count = parts.size();
	if (count === 0) return "nothing";
	if (count === 1) return parts[0];
	return `${parts.filter((_, index) => index < count - 1).join(", ")} and ${parts[count - 1]}`;
}

/** "+$90", "-$38", "$0" */
export function signedDollars(amount: number): string {
	if (amount === 0) return dollars(0);
	return amount > 0 ? `+${dollars(amount)}` : `-${dollars(-amount)}`;
}

/** Seconds into the fight: "0:07", "2:31" */
export function clockText(seconds: number): string {
	const whole = math.max(0, math.floor(seconds));
	const rest = whole % 60;
	return `${math.floor(whole / 60)}:${rest < 10 ? "0" : ""}${rest}`;
}

function signed(label: string, amount: number, sum?: boolean): Figure {
	const tone = amount > 0 ? "good" : amount < 0 ? "bad" : undefined;
	return { label, amount: signedDollars(amount), tone, sum };
}

// ── Before the district is complete ────────────────────────────────────────

export interface RaidGoal {
	/** "4 of 5 areas" */
	readonly progress: string;
	readonly step: string;
}

/** How far this family is from raiding, and what to do about it. */
export function raidGoal(state: FamilyState): RaidGoal {
	const progress = `${areasHeld(state)} of ${ALL_AREAS} areas`;
	if (!state.opened) return { progress, step: "Finish your first Payroll Run. Then you can start taking areas." };
	if (state.freeHires > 0)
		return { progress, step: "Hire your free recruits first. Then you can start taking areas." };
	const open = openAreas(state).map((area) => AREA_INFO[area as Target]);
	if (open.size() === 1) return { progress, step: `Next is ${open[0].title}. ${open[0].goal}.` };
	return { progress, step: `Next is ${open.map((area) => area.title).join(" or ")}, in any order.` };
}

// ── Choosing a target ──────────────────────────────────────────────────────

/** How far apart two strengths can be and still make a fair fight. */
const CLOSE_STRENGTH = 10;

export function strengthText(theirs: number, mine: number): string {
	const gap = math.abs(theirs - mine);
	const side = theirs > mine ? "stronger" : "weaker";
	const words = gap === 0 ? "evenly matched" : gap <= CLOSE_STRENGTH ? `a little ${side}` : `much ${side}`;
	return `Strength ${theirs} against your ${mine}, ${words}`;
}

/** The most a raid could bring home. Goods come with an estimate of what everything is worth together. */
export function lootText(haul: Haul): string {
	const value = valueOf(haul);
	if (value === 0) return "Nothing to take";
	const goods = haul.crates + haul.jewelry > 0 ? `, worth about ${dollars(value)} in all` : "";
	return `Up to ${haulText(haul)}${goods}`;
}

export function guardText({ guards }: Pick<RivalCard, "guards">): string {
	return guards === 0 ? "No guards" : plural(guards, "guard");
}

export interface Bill {
	readonly quote: Quote;
	/** What the first and second recruit add, chosen or not. */
	readonly seats: readonly [number, number];
	/** How much is missing, or nothing. */
	readonly short: number;
	readonly lines: ReadonlyArray<Figure>;
}

/** The outfitter's price list for this target and this many recruits. The NPC block costs nothing. */
export function billFor(card: Pick<RivalCard, "npc" | "haul">, crew: CrewSize, cash: number): Bill {
	const maximum = valueOf(card.haul);
	const full = quoteFor(card.haul, 2);
	const seats: readonly [number, number] = card.npc ? [0, 0] : [full.slots[0], full.slots[1]];
	const free: Quote = {
		maximum,
		vehicle: 0,
		slots: seats.filter((_, index) => index < crew),
		total: 0,
		bestGain: maximum,
	};
	const quote = card.npc ? free : quoteFor(card.haul, crew);
	const seat = (index: number) => (index < crew ? dollars(seats[index]) : "Nobody");
	return {
		quote,
		seats,
		short: math.max(0, quote.total - cash),
		lines: [
			{ label: "Vehicle and cases", amount: dollars(quote.vehicle) },
			{ label: "First recruit", amount: seat(0) },
			{ label: "Second recruit", amount: seat(1) },
			{ label: "Total", amount: dollars(quote.total), sum: true },
			{ label: "Cash left", amount: dollars(math.max(0, cash - quote.total)) },
			{ label: "Best possible gain", amount: dollars(quote.bestGain), tone: "good" },
		],
	};
}

export function shortText(bill: Bill, crew: CrewSize, cash: number): string {
	const smaller = crew > 0 && cash >= bill.quote.vehicle ? "Bring fewer people, pick" : "Pick";
	return `You're ${dollars(bill.short)} short. ${smaller} a smaller target or do a job first.`;
}

/** What could happen to the people who come along, said before anything is paid. */
export function riskText(npc: boolean, names: ReadonlyArray<string>): string {
	if (npc) return "Nobody can die here, but anyone who goes down can get hurt.";
	if (names.size() === 0) return "You're going alone, so none of your people are at risk.";
	return `${listNames(names)} can die on this raid if they go down and nobody carries them out within ${RESCUE_SECONDS} seconds. You would then have ${REVIVE_HOURS} hours to bring them back for ${dollars(REVIVE_COST)}.`;
}

/** What this side fired and what that costs to replace. Nothing is bought automatically. */
export function shotsLine(report: RaidReport): string | undefined {
	const fired = report.role === "attacker" ? report.fired?.attacker : report.fired?.defender;
	return fired !== undefined && fired.rounds > 0
		? `${firedText(fired.gun, fired.rounds)}. Not part of the cash above.`
		: undefined;
}

// ── How it ended ───────────────────────────────────────────────────────────

export interface Verdict {
	readonly title: string;
	readonly reason: string;
}

export function verdictOf(report: RaidReport): Verdict {
	const { role, won, taken, quote, offline } = report;
	const away = offline ? " while you were away" : "";
	if (role === "attacker") {
		if (!won) {
			return {
				title: `${report.defenderName} held you off`,
				reason: "Nothing reached your van, and the outfitter keeps the fee.",
			};
		}
		const cost = valueOf(taken) < quote.total ? `, but the trip cost ${dollars(quote.total)}` : "";
		return {
			title: `You won the raid on ${report.defenderName}`,
			reason: `You got ${haulText(taken)} out${cost}.`,
		};
	}
	if (won) {
		return {
			title: `You held off ${report.attackerName}`,
			reason: `Nothing reached their van${away}, so you kept everything.`,
		};
	}
	return { title: `${report.attackerName} won the raid on you`, reason: `They got ${haulText(taken)} out${away}.` };
}

/** Whose plan was tried is only said when it was somebody else's. */
export function practiceText(outcome: Pick<RaidOutcome, "taken" | "exposed">, owner?: string): string {
	if (valueOf(outcome.taken) === 0) {
		return `Nothing got out. ${owner !== undefined ? `${owner}'s` : "Your"} plan held.`;
	}
	return `The attack got ${haulText(outcome.taken)} out. There was ${haulText(outcome.exposed)} to take.`;
}

/** Everything that moved this family's cash, one thing at a time. The last line is the sum. */
export function moneyLines(report: RaidReport): Array<Figure> {
	const { role, quote, taken, collection, net } = report;
	const lines = new Array<Figure>();
	if (role === "attacker") {
		lines.push(signed("Vehicle and cases", -quote.vehicle));
		quote.slots.forEach((price, index) =>
			lines.push(signed(index === 0 ? "First recruit" : "Second recruit", -price)),
		);
		lines.push(signed("Cash taken", taken.cash));
	} else {
		lines.push(signed("Cash lost", -taken.cash));
		lines.push(signed("Neighbors' collection", collection?.total ?? 0));
	}
	lines.push(signed("Net change in cash", net, true));
	return lines;
}

/** Things that changed hands and are not cash, with what they would be worth. */
export function goodsLines(outcome: Pick<RaidOutcome, "taken" | "jewel">): Array<Figure> {
	const { taken, jewel } = outcome;
	const lines = new Array<Figure>();
	if (taken.crates > 0) {
		lines.push({
			label: plural(taken.crates, "crate"),
			amount: `about ${dollars(taken.crates * CRATE_VALUE)}`,
		});
	}
	if (taken.jewelry > 0) {
		lines.push({
			label: jewel !== undefined ? `A ${jewel.kind}, first earned by ${jewel.origin}` : "A piece of jewelry",
			amount: `about ${dollars(taken.jewelry * JEWELRY_VALUE)}`,
		});
	}
	return lines;
}

/** How someone came out of it. A practice hurts nobody, so it only says what happened. */
export function fateText(fate: Fate, practice: boolean, treated = false): string {
	if (fate === "fine") return "Fine";
	if (practice)
		return fate === "rescued" ? "Went down and was carried out" : "Went down, and nobody got there in time";
	if (fate === "rescued") return "Carried out. Misses one operation";
	if (fate === "fallen") return "Fallen";
	return treated ? "Badly hurt, but treated. Misses one operation" : "Badly hurt. Misses two operations";
}

/** What can still be done for someone who fell, given their deadline in the player's own time. */
export function revivalText(deadline: string | undefined): string {
	if (deadline === undefined) return `The ${REVIVE_HOURS} hours to bring them back are over.`;
	return `You have ${REVIVE_HOURS} hours from the raid to bring them back: until ${deadline}, for ${dollars(REVIVE_COST)} in the Family tab. The clock keeps running while you're offline.`;
}

/** "half as strong as", "75% as strong as", "25% stronger than" */
export function shareText(attack: number, district: number): string {
	const percent = math.floor((attack / district) * 100 + 0.5);
	if (percent === 100) return "just as strong as";
	if (percent > 100) return `${percent - 100}% stronger than`;
	return percent === 50 ? "half as strong as" : `${percent}% as strong as`;
}

/** How the neighbors arrived at their collection, or why there was none. */
export function collectionText(report: Pick<RaidReport, "collection" | "attackStrength" | "districtStrength">): string {
	const { collection, attackStrength, districtStrength } = report;
	if (collection === undefined) {
		return "There was no collection, because the neighbors only chip in when nothing at all gets out.";
	}
	const { base, threat, guards, total } = collection;
	if (total === 0) {
		return "There was too little at stake for a cash collection this time, but the thank-you is still yours.";
	}
	// The same rounding as the total, so the two parts always add up to it.
	const plain = math.floor(base * threat + 1e-6);
	const standing = guards === 2 ? "both guards" : "one guard";
	const bonus = total > plain ? `, plus ${dollars(total - plain)} for keeping ${standing} standing` : "";
	return `Your neighbors start from ${dollars(base)} for what you kept safe, and this crew was ${shareText(attackStrength, districtStrength)} your family, so they gave ${dollars(plain)}${bonus}.`;
}

// ── Looking back ───────────────────────────────────────────────────────────

export function giftTitle({ kind, hero }: Pick<Keepsake, "kind" | "hero">): string {
	if (kind === "ignition key") {
		return `A brass ignition key on a wooden plaque${hero !== undefined ? `, engraved with ${hero}'s name` : ""}`;
	}
	if (kind === "pocket watch") return "A silver pocket watch for the mantel";
	if (kind === "framed receipt") return "A framed receipt, signed by the shop owners";
	return "A framed photograph of the block, with messages on the back";
}

/** One raid in one line. */
export function raidLine(report: RaidReport): string {
	const { role, won, taken, net } = report;
	const cash = `${signedDollars(net)} cash`;
	if (role === "attacker") {
		return `${won ? "Won" : "Lost"} the raid on ${report.defenderName} · took ${haulText(taken)} · ${cash}`;
	}
	if (won) return `Held off ${report.attackerName} · lost nothing · ${cash}`;
	return `Raided by ${report.attackerName} · lost ${haulText(taken)} · ${cash}`;
}

export type JewelPlace = "case" | "vault" | "storage";

/** Only the piece in the case is ever at stake. */
export function jewelPlace(state: FamilyState, jewel: Jewel): JewelPlace {
	if (state.vaulted === jewel.id) return "vault";
	return jewelInCase(state)?.id === jewel.id ? "case" : "storage";
}

export function jewelTitle(jewel: Jewel): string {
	return `${jewel.kind.sub(1, 1).upper()}${jewel.kind.sub(2)}`;
}

export function jewelStory(jewel: Jewel, family: string): string {
	const own = jewel.origin === family;
	const first = own ? "Earned by your own family" : `First earned by ${jewel.origin}`;
	if (jewel.takenAt === undefined) return first;
	return `${first}, and ${own ? "won back" : "taken"} in a raid`;
}
