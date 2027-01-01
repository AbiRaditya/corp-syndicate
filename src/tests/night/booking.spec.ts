import { describe, expect, it } from "../framework";
import { newFamily, SAVE_VERSION } from "shared/family/familyRules";
import { FamilyState } from "shared/family/familyTypes";
import { lineupOf } from "shared/family/operations";
import { bringUpToDate } from "shared/family/saves";
import { bookNight } from "shared/night/booking";
import { beginNight, endRaid, endStop, Night, setOut, startRaid, StopEnd, takeTrick } from "shared/night/night";
import { haulOf } from "shared/night/rivals";
import { Rng } from "shared/rng";

const NOW = 1000;
const fine: StopEnd = { units: 1, conditions: {}, saved: [], left: [], pickedUp: false };

function family(): FamilyState {
	return newFamily("The Testas", NOW, new Rng(7));
}
function out(state: FamilyState, id = "night:1"): Night {
	const night = beginNight({ id, rival: "hale", seed: 11, lineup: lineupOf(state, "field"), first: false });
	state.night = night;
	return night;
}
function stop(night: Night, ending = fine): void {
	setOut(night, 0);
	endStop(night, ending);
	if (night.found !== undefined) takeTrick(night, night.found[0]);
}
const quiet = { raided: false, beaten: false, now: NOW };

describe("Coming home from a night", () => {
	it("leaves everything in the car until then", () => {
		const state = family();
		const night = out(state);
		stop(night);
		stop(night);
		expect(state.cash).toBe(0);
		expect(state.recruits[0].jobs).toBe(0);
		const { cash, crates } = night.car;
		bookNight(state, night, "home", quiet, new Rng(1));
		expect(state.cash).toBe(cash);
		expect(state.crates).toBe(crates);
		expect(state.night).toBe(undefined);
	});

	it("counts as one operation for everybody, however much was done", () => {
		const state = family();
		const night = out(state);
		stop(night);
		stop(night);
		bookNight(state, night, "home", quiet, new Rng(1));
		expect(state.recruits[0].jobs).toBe(1);
		expect(state.raid.paidJobs).toBe(1);
	});

	it("never pays twice, not even after a lost connection", () => {
		const state = family();
		const night = out(state);
		stop(night);
		expect(bookNight(state, night, "home", quiet, new Rng(1)) !== undefined).toBe(true);
		const { cash } = state;
		expect(bookNight(state, night, "home", quiet, new Rng(1))).toBe(undefined);
		expect(state.cash).toBe(cash);
	});

	it("loses half of the car when they are caught, and nothing that was at home", () => {
		const state = family();
		state.cash = 5000;
		const night = out(state);
		stop(night);
		const { cash } = night.car;
		const report = bookNight(state, night, "caught", quiet, new Rng(1))!;
		expect(report.success).toBe(false);
		expect(state.cash).toBe(5000 + cash - math.floor(cash / 2));
		expect(report.missing.cash).toBe(math.floor(cash / 2));
	});

	it("loses whoever was left behind, with six hours to get them back, and rests whoever was carried out", () => {
		const state = family();
		const [first, second] = lineupOf(state, "field").crew;
		const night = out(state);
		stop(night, { ...fine, saved: [second], left: [first] });
		bookNight(state, night, "home", quiet, new Rng(1));
		const who = (id: number) => state.recruits.find((each) => each.id === id)!;
		expect(who(first).fellAt).toBe(NOW);
		expect(who(second).fellAt).toBe(undefined);
		expect(who(second).injury > 0).toBe(true);
	});

	it("does not lose anybody twice when the same night is booked again", () => {
		const state = family();
		const [first] = lineupOf(state, "field").crew;
		const night = out(state);
		stop(night, { ...fine, left: [first] });
		bookNight(state, night, "home", quiet, new Rng(1));
		const who = state.recruits.find((each) => each.id === first)!;
		who.fellAt = undefined;
		bookNight(state, night, "home", { ...quiet, now: NOW + 50 }, new Rng(1));
		expect(who.fellAt).toBe(undefined);
	});

	it("remembers who has been beaten, and by how much it takes", () => {
		const state = family();
		const night = out(state);
		stop(night);
		startRaid(night);
		const half = math.ceil(haulOf("hale").cash / 2);
		const beaten = endRaid(night, { ...fine, taken: { cash: half, crates: 1 } });
		expect(beaten).toBe(true);
		const report = bookNight(state, night, "home", { raided: true, beaten, now: NOW }, new Rng(1))!;
		expect(report.success).toBe(true);
		expect(state.rivals.hale).toEqual({ tried: 1, beaten: 1 });
		const again = out(state, "night:2");
		stop(again);
		startRaid(again);
		const little = endRaid(again, { ...fine, taken: { cash: half - 1, crates: 2 } });
		expect(little).toBe(false);
		bookNight(state, again, "home", { raided: true, beaten: little, now: NOW }, new Rng(1));
		expect(state.rivals.hale).toEqual({ tried: 2, beaten: 1 });
	});

	it("remembers what was decided at every stop", () => {
		const state = family();
		const night = out(state);
		stop(night, { ...fine, aftermath: { deed: "shared", clipping: { headline: "A", text: "b" } } });
		stop(night, { ...fine, units: 0, aftermath: { deed: "never" } });
		const [one, two] = night.done;
		bookNight(state, night, "home", quiet, new Rng(1));
		expect(state.deeds[one.stop]).toBe("shared");
		expect(state.cleared[one.stop]).toBe(true);
		expect(state.deeds[two.stop] === undefined).toBe(true);
		expect(state.cleared[two.stop] === undefined).toBe(true);
	});

	it("keeps the last thing the paper had to say, and only if it went well", () => {
		const state = family();
		const clipping = (headline: string) => ({ clipping: { headline, text: "b" } });
		const night = out(state);
		stop(night, { ...fine, aftermath: clipping("FIRST") });
		stop(night, { ...fine, aftermath: clipping("SECOND") });
		expect(bookNight(state, night, "home", quiet, new Rng(1))!.clipping!.headline).toBe("SECOND");
		const again = out(state, "night:2");
		stop(again, { ...fine, aftermath: clipping("THIRD") });
		expect(bookNight(state, again, "caught", quiet, new Rng(1))!.clipping!.headline === "THIRD").toBe(false);
	});

	it("has a raid in the paper, whatever else happened that night", () => {
		const state = family();
		const clipping = { headline: "FIRST", text: "b" };
		const headlines = new Set<string>();
		const ways = [
			["home", true],
			["home", false],
			["caught", false],
		] as const;
		for (const [ending, beaten] of ways) {
			const night = out(state, `night:${ending} ${beaten}`);
			stop(night, { ...fine, aftermath: { clipping } });
			startRaid(night);
			endRaid(night, { ...fine, taken: { cash: beaten ? haulOf("hale").cash : 0, crates: 0 } });
			const report = bookNight(state, night, ending, { raided: true, beaten, now: NOW }, new Rng(1))!;
			headlines.add(report.clipping!.headline);
		}
		expect(headlines.size()).toBe(3);
		expect(headlines.has("FIRST")).toBe(false);
	});

	it("holds it against a Boss to leave somebody, but not to go down with them", () => {
		for (const caught of [false, true]) {
			const night = out(family(), `night:${caught}`);
			stop(night, { ...fine, units: caught ? 0 : 1, left: [night.lineup.crew[0]], caught });
			expect(night.lost.size()).toBe(1);
			expect(night.abandoned.size()).toBe(caught ? 0 : 1);
		}
	});

	it("opens in a save that has never heard of nights", () => {
		const state = family();
		(state as Partial<FamilyState>).rivals = undefined;
		bringUpToDate(state);
		expect(state.version).toBe(SAVE_VERSION);
		expect(state.rivals).toEqual({});
		expect(state.night).toBe(undefined);
	});
});
