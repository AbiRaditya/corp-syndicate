import { beforeEach, describe, expect, it } from "../framework";
import { knownFamily } from "../people";
import { RESCUE_SECONDS, SHIELD_SECONDS } from "shared/config/balance";
import { cardFor, jewelInCase, sheetOf } from "shared/defense/sheet";
import { FamilyState } from "shared/family/familyTypes";
import { applyOutcome, lineupOf } from "shared/family/operations";
import { AREAS, assign, hire } from "shared/family/familyRules";
import { Fate, RescueBoard } from "shared/raid/casualties";
import { attackStrength, collectionFor, Haul, quoteFor, valueOf } from "shared/raid/raidEconomy";
import { isUntouchable, keepsakeFor, RaidOutcome, settleRaid } from "shared/raid/settlement";
import { Rng } from "shared/rng";

const rng = new Rng(5);
let kings: FamilyState;
let vales: FamilyState;

/** The GDD's repeatable playtest: $500 and two Soldiers against $1,003, 14 crates, a watch and two Veterans. */
function setTheTable(): void {
	const grown = (name: string): FamilyState => {
		const state = knownFamily(name, 0);
		const job = { title: "Payroll Run", minutes: 2, pay: { cash: 300, crates: 1 }, hurt: [], rescuers: [], now: 0 };
		applyOutcome(state, { ...job, id: `${name}-1`, progress: "paid", lineup: lineupOf(state, "field") }, rng);
		for (let i = 0; i < 2; i++) hire(state, 0, () => true, 0);
		for (const area of AREAS) state.areas[area] = true;
		return state;
	};
	kings = grown("Kings");
	vales = grown("Vales");
	kings.cash = 500;
	kings.crates = 0;
	for (const each of kings.recruits) each.level = 2;
	vales.cash = 1003;
	vales.crates = 14;
	vales.jewelry = [{ id: "w1", kind: "watch", origin: "Vales", madeAt: 0 }];
	vales.built.garage = true;
	vales.recruits.forEach((each, index) => {
		each.level = index < 2 ? 4 : 1;
		each.assignment = "reserve";
		assign(vales, each.id, index < 2 ? "guard" : index === 2 ? "pool hall" : "garage");
	});
}

function outcome(taken: Haul, changes: Partial<RaidOutcome> = {}): RaidOutcome {
	const sheet = sheetOf(2, vales);
	const attack = attackStrength([2, 2]);
	const stopped = valueOf(taken) === 0;
	return {
		id: "raid-1",
		at: 1000,
		attackerId: 1,
		attackerName: "Kings",
		defenderId: 2,
		defenderName: "Vales",
		offline: false,
		revenge: false,
		quote: quoteFor(sheet.haul, 2),
		exposed: sheet.haul,
		taken,
		jewel: sheet.jewel,
		attackers: kings.recruits
			.filter((_, index) => index < 2)
			.map((each) => ({ id: each.id, name: each.name, fate: "fine" as Fate, rescuer: false })),
		guards: sheet.guards.map(({ recruit }) => ({
			id: recruit.id,
			name: recruit.name,
			fate: "fine" as Fate,
			rescuer: false,
		})),
		attackStrength: attack,
		districtStrength: sheet.strength,
		collection: stopped ? collectionFor(valueOf(sheet.haul), attack, sheet.strength, 2) : undefined,
		keepsake: stopped ? keepsakeFor([], "Vales", 1000) : undefined,
		recovered: 0,
		log: [],
		...changes,
	};
}

describe("What a raid faces", () => {
	beforeEach(setTheTable);

	it("matches the GDD's $850 haul with 6, 7 and 8 pickups", () => {
		expect(valueOf(sheetOf(2, vales).haul)).toBe(850);
		expect(sheetOf(2, vales).piles.size()).toBe(8);
		assign(vales, vales.recruits[3].id, "reserve");
		const seven = sheetOf(2, vales);
		expect(seven.piles.size()).toBe(7);
		expect(seven.piles.find((pile) => pile.place === "pool hall")?.amount).toBe(120);
		assign(vales, vales.recruits[2].id, "reserve");
		const six = sheetOf(2, vales);
		expect(six.piles.filter((pile) => pile.place === "safe").map((pile) => pile.amount)).toEqual([150, 150]);
		expect([six.piles.size(), valueOf(six.haul), valueOf(seven.haul)]).toEqual([6, 850, 850]);
	});

	it("seals the scouting card, so a moved till asks for a fresh yes", () => {
		const about = { npc: false, offline: true, revenge: false };
		const before = cardFor(sheetOf(2, vales), about);
		expect(before.soloFee).toBe(85);
		assign(vales, vales.recruits[3].id, "reserve");
		const after = cardFor(sheetOf(2, vales), about);
		expect(after.soloFee).toBe(85);
		expect(after.seal === before.seal).toBe(false);
	});

	it("shows only the newest piece outside the vault, or the Boss's pick", () => {
		vales.jewelry.push({ id: "r1", kind: "ring", origin: "Vales", madeAt: 5 });
		expect(jewelInCase(vales)?.id).toBe("r1");
		vales.shown = "w1";
		expect(jewelInCase(vales)?.id).toBe("w1");
		vales.vaulted = "w1";
		expect(jewelInCase(vales)?.id).toBe("r1");
	});
});

describe("Settling a raid", () => {
	beforeEach(setTheTable);

	it("ends one stolen bag as in the GDD: down $38, and $913 kept", () => {
		const result = outcome({ cash: 90, crates: 0, jewelry: 0 });
		kings.cash -= result.quote.total;
		const attack = settleRaid(kings, "attacker", result, rng)!;
		const defense = settleRaid(vales, "defender", result, rng)!;
		expect(result.quote.total).toBe(128);
		expect(attack.net).toBe(-38);
		expect(kings.cash).toBe(500 - 38);
		expect([vales.cash, vales.crates, vales.jewelry.size()]).toEqual([913, 14, 1]);
		expect([attack.won, defense.won]).toEqual([true, false]);
		expect(vales.album.size()).toBe(0);
	});

	it("thanks a family that lost nothing: $28 and one keepsake", () => {
		const result = outcome({ cash: 0, crates: 0, jewelry: 0 });
		const defense = settleRaid(vales, "defender", result, rng)!;
		expect(vales.cash).toBe(1003 + 28);
		expect(defense.net).toBe(28);
		expect(vales.album.map((each) => each.kind)).toEqual(["block photograph"]);
	});

	it("makes a family untouchable once five different rivals got nothing", () => {
		const nothing = { cash: 0, crates: 0, jewelry: 0 };
		const stop = (attackerId: number, raid: string, taken: Haul = nothing) =>
			settleRaid(vales, "defender", outcome(taken, { id: raid, attackerId }), rng);
		for (let rival = 11; rival <= 14; rival++) stop(rival, `first ${rival}`);
		// The same rival again, a result heard twice, and a raid that got something out.
		stop(11, "again");
		stop(15, "again");
		stop(16, "lost", { cash: 1, crates: 0, jewelry: 0 });
		expect(vales.stopped).toEqual([11, 12, 13, 14]);
		expect(isUntouchable(vales)).toBe(false);
		stop(-2, "fifth");
		stop(17, "sixth");
		expect(isUntouchable(vales)).toBe(true);
		expect(vales.stopped.size()).toBe(5);
		settleRaid(kings, "attacker", outcome(nothing), rng);
		expect(kings.stopped.size()).toBe(0);
	});

	it("moves a jewel once, and applies every result once", () => {
		const result = outcome({ cash: 300, crates: 3, jewelry: 1 });
		for (let i = 0; i < 2; i++) {
			settleRaid(kings, "attacker", result, rng);
			settleRaid(vales, "defender", result, rng);
		}
		expect([kings.crates, vales.crates]).toEqual([3, 11]);
		expect([kings.jewelry.size(), vales.jewelry.size()]).toEqual([1, 0]);
		expect(kings.jewelry[0].origin).toBe("Vales");
		expect([kings.reports.size(), kings.unread]).toEqual([1, 1]);
	});

	it("gives the raided family a shield, revenge for a day, and one raid per absence", () => {
		settleRaid(vales, "defender", outcome({ cash: 90, crates: 0, jewelry: 0 }, { offline: true }), rng);
		expect(vales.raid.shieldUntil).toBe(1000 + SHIELD_SECONDS);
		expect(vales.raid.revengeOn["1"]).toBe(1000 + 86400);
		expect(vales.raid.offlineSpent).toBe(true);
	});

	it("hurts, buries and promotes the right people", () => {
		const [frankie, lou] = kings.recruits;
		const base = outcome({ cash: 90, crates: 0, jewelry: 0 });
		const attackers = [
			{ ...base.attackers[0], fate: "fallen" as Fate },
			{ ...base.attackers[1], fate: "rescued" as Fate },
		];
		settleRaid(kings, "attacker", { ...base, attackers }, rng);
		expect(frankie.fellAt).toBe(1000);
		expect(frankie.level).toBe(2);
		expect(lou.level).toBe(3);
		expect(lou.injury).toBe(1);
	});

	it("picks the gift that fits what happened", () => {
		const crate = { kind: "crate" as const, hero: "Lou Kowal" };
		expect(keepsakeFor([{ kind: "cash" }, crate], "Vales", 0).kind).toBe("ignition key");
		expect(keepsakeFor([{ kind: "cash" }, crate], "Vales", 0).note).toContain("Lou Kowal");
		expect(keepsakeFor([{ kind: "cash" }, { kind: "jewel" }], "Vales", 0).kind).toBe("pocket watch");
		expect(keepsakeFor([{ kind: "cash" }], "Vales", 0).kind).toBe("framed receipt");
	});
});

describe("Rescues", () => {
	const deadly = () => true;

	it("counts a rescue only before the time is up", () => {
		const board = new RescueBoard();
		expect(board.down("a", "attacker", 1, 0)).toBe(RESCUE_SECONDS);
		expect(board.expire(RESCUE_SECONDS - 0.1, deadly)).toEqual([]);
		expect(board.rescue("a")).toBe(true);
		expect(board.expire(999, deadly)).toEqual([]);
		expect(board.fateOf("a")).toBe("rescued");
	});

	it("takes at most one from each family, in the order of their places", () => {
		const board = new RescueBoard();
		board.down("second", "attacker", 2, 0);
		board.down("first", "attacker", 1, 0);
		board.down("guard", "defender", 1, 0);
		board.expire(RESCUE_SECONDS, deadly);
		expect(["first", "second", "guard"].map((id) => board.fateOf(id))).toEqual(["fallen", "hurt", "fallen"]);
		expect(board.rescue("first")).toBe(false);
	});

	it("never kills a guard whose Boss is away, nor anyone still waiting at the end", () => {
		const board = new RescueBoard();
		board.down("guard", "defender", 1, 0);
		board.expire(RESCUE_SECONDS, (side) => side === "attacker");
		expect(board.fateOf("guard")).toBe("hurt");
		board.down("late", "attacker", 1, 100);
		expect(board.fateOf("late")).toBe("hurt");
		expect(board.fateOf("nobody")).toBe("fine");
	});
});
