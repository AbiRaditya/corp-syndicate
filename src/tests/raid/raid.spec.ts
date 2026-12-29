import { beforeEach, describe, expect, it } from "../framework";
import {
	RAID_PREPARE_SECONDS,
	RAID_SECONDS,
	REPEAT_SECONDS,
	REVENGE_SECONDS,
	SHIELD_SECONDS,
} from "shared/config/balance";
import {
	addUp,
	atRisk,
	Contender,
	matchRivals,
	newRecord,
	planLoot,
	raidBlocked,
	rememberDefense,
	rememberRaid,
	startClock,
	tickClock,
	Treasury,
} from "shared/raid/raidRules";

function family(id: number, changes: Partial<Contender> = {}): Contender {
	return { id, record: newRecord(), areas: 5, busy: false, offline: false, empty: false, ...changes };
}

describe("What a raid can take", () => {
	it("matches the GDD's odd balances: $1,003 and 14 crates", () => {
		const piles = planLoot({ cash: 1003, crates: 14 }, ["garage", "pool hall"], true);
		expect(piles.map((each) => each.amount)).toEqual([90, 90, 60, 60, 1, 1, 1, 1]);
		expect(addUp(piles)).toEqual({ cash: 300, crates: 3, jewelry: 1 });
	});

	it("matches the $100,000 family: two $9,000 bags and two $6,000 tills", () => {
		const piles = planLoot({ cash: 100000, crates: 0 }, ["garage", "pool hall"], false);
		expect(piles.map((each) => each.amount)).toEqual([9000, 9000, 6000, 6000]);
	});

	it("never exceeds the caps and always adds up, for any amount", () => {
		for (let cash = 0; cash <= 2000; cash += 7) {
			const owned = { cash, crates: math.floor(cash / 50) };
			for (const staffed of [[], ["garage" as const], ["garage" as const, "pool hall" as const]]) {
				const sum = addUp(planLoot(owned, staffed, false));
				expect({ cash: sum.cash, crates: sum.crates }).toEqual(atRisk(owned));
				expect(sum.cash).toBeLessThanOrEqual(owned.cash * 0.3 + 0.001);
				expect(sum.crates).toBeLessThanOrEqual(3);
			}
		}
	});

	it("leaves the other 70% spendable during the raid", () => {
		const treasury = new Treasury({ cash: 1000, crates: 4 });
		treasury.setAside(atRisk(treasury.total()));
		expect(treasury.spend({ cash: 701, crates: 0 })).toBe(false);
		expect(treasury.spend({ cash: 700, crates: 3 })).toBe(true);
		treasury.release();
		expect(treasury.spendable()).toEqual({ cash: 300, crates: 1 });
	});
});

describe("Who can be raided", () => {
	let me: Contender;
	let them: Contender;
	beforeEach(() => {
		me = family(1);
		them = family(2);
	});

	it("needs both families to hold all five areas, whatever else they have done", () => {
		expect(raidBlocked(me, them, 0)).toBeUndefined();
		const four = family(3, { areas: 4 });
		four.record.paidJobs = 10;
		four.record.revengeOn["2"] = math.huge;
		expect(raidBlocked(four, them, 0)).toContain("4 of 5");
		expect(raidBlocked(me, four, 0)).toContain("whole district");
	});

	it("shields a raided family from everyone for ten minutes", () => {
		rememberDefense(them.record, 1, false, false, 100);
		expect(raidBlocked(family(3), them, 100 + SHIELD_SECONDS - 1)).toContain("Shielded");
		expect(raidBlocked(family(3), them, 100 + SHIELD_SECONDS)).toBeUndefined();
	});

	it("makes the same attacker wait thirty minutes, then forgets it", () => {
		rememberRaid(me.record, 2, 0);
		expect(raidBlocked(me, them, REPEAT_SECONDS - 1)).toContain("again in");
		expect(raidBlocked(me, them, REPEAT_SECONDS)).toBeUndefined();
		rememberRaid(me.record, 3, REPEAT_SECONDS + 1);
		expect(me.record.lastRaided["2"]).toBeUndefined();
	});

	it("gives revenge for a day that ignores only the shield", () => {
		rememberDefense(them.record, 1, false, false, 0);
		me.record.shieldUntil = REVENGE_SECONDS * 2;
		expect(raidBlocked(them, me, REVENGE_SECONDS - 1)).toBeUndefined();
		expect(raidBlocked(them, me, REVENGE_SECONDS)).toContain("Shielded");
		expect(raidBlocked(them, { ...me, busy: true }, 1)).toBe("Busy right now");
		expect(raidBlocked(them, { ...me, empty: true }, 1)).toContain("Nothing");
		rememberDefense(me.record, 2, true, false, 5);
		expect(me.record.revengeOn["2"]).toBeUndefined();
	});

	it("allows one raid per absence", () => {
		rememberDefense(them.record, 1, false, true, 0);
		const later = SHIELD_SECONDS + 1;
		expect(raidBlocked(family(3), { ...them, offline: true }, later)).toContain("while they were away");
		expect(raidBlocked(family(3), them, later)).toBeUndefined();
	});

	it("offers the three closest in strength, and anyone at all when nobody is close", () => {
		const rivals = [90, 45, 30, 20, 60].map((strength) => ({ strength }));
		expect(matchRivals(40, rivals).map((each) => each.strength)).toEqual([45, 30, 20]);
		expect(matchRivals(10, [{ strength: 50 }], true).size()).toBe(1);
		// Friends who are testing see everyone, not only three of them.
		expect(matchRivals(40, [...rivals, ...rivals], true).size()).toBe(rivals.size() * 2);
	});
});

describe("The raid clock", () => {
	it("prepares for 20 seconds, then raids for three minutes", () => {
		const clock = startClock(0);
		expect(tickClock(clock, RAID_PREPARE_SECONDS - 0.1, true, true)).toBeUndefined();
		expect(tickClock(clock, RAID_PREPARE_SECONDS, true, true)).toBe("raid");
		expect(RAID_SECONDS).toBe(180);
		expect(tickClock(clock, RAID_PREPARE_SECONDS + RAID_SECONDS, true, true)).toBe("over");
		expect(clock.ending).toBe("time");
		expect(tickClock(clock, 9999, true, true)).toBeUndefined();
	});

	it("ends early when everything is taken or the attacker leaves", () => {
		const taken = startClock(0);
		tickClock(taken, 20, true, true);
		expect(tickClock(taken, 21, true, false)).toBe("over");
		expect(taken.ending).toBe("everything taken");
		const left = startClock(0);
		expect(tickClock(left, 1, false, true)).toBe("over");
		expect(left.ending).toBe("attacker left");
	});
});
