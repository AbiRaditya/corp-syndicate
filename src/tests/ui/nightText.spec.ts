import { describe, expect, it } from "../framework";
import { beginNight, endStop, Night, setOut, startRaid } from "shared/night/night";
import { atRisk, goodsText, heading, stakesText, standings, wayOf } from "shared/ui/nightText";

const lineup = { crew: [7, 9] } as unknown as Night["lineup"];
const fresh = () => beginNight({ id: "n", rival: "hale", seed: 5, lineup, first: false });

function play(night: Night, conditions: Night["conditions"], saved: Array<number>, left: Array<number>): void {
	setOut(night, 0);
	endStop(night, { units: 1, conditions, saved, left, pickedUp: false });
	night.found = undefined;
}

describe("what the night's screens say", () => {
	it("names money and crates, and nothing at all", () => {
		expect(goodsText({ cash: 640, crates: 3 })).toBe("$640 and 3 crates");
		expect(goodsText({ cash: 0, crates: 1 })).toBe("1 crate");
		expect(goodsText({ cash: 0, crates: 0 })).toBe("nothing yet");
	});

	it("takes exactly what the rules take", () => {
		const risk = atRisk({ cash: 645, crates: 3 });
		expect(risk.cash).toBe(322);
		expect(risk.crates).toBe(1);
		expect(atRisk({ cash: 0, crates: 1 }).crates).toBe(0);
	});

	it("says what is at stake, people first of all when the car is empty", () => {
		const night = fresh();
		expect(stakesText(night, false)).toBe(undefined);
		expect(stakesText(night, true)).toBe("Caught: lose whoever is down");
		night.car = { cash: 640, crates: 2 };
		expect(stakesText(night, true)).toBe("Caught: lose $320, 1 crate and whoever is down");
	});

	it("tells who is hurt, who is out and who was left", () => {
		const night = fresh();
		expect(standings(night).map((each) => each.shape)).toEqual(["fine", "fine", "fine"]);
		play(night, { "0": { health: 40, armor: 0 } }, [7], [9]);
		expect(standings(night).map((each) => each.shape)).toEqual(["hurt", "out", "lost"]);
		expect(standings(night)[0].health).toBe(0.4);
	});

	it("draws the way past every stop, and knows where they are off to", () => {
		const night = fresh();
		expect(wayOf(night).size()).toBe(1);
		play(night, {}, [], []);
		expect(wayOf(night, "tow yard").size()).toBe(3);
		startRaid(night);
		expect(heading(night).place).toBe("tow yard");
	});
});
