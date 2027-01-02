import { describe, expect, it } from "../framework";
import { onlyCounts } from "shared/ui/headline";

describe("The sign at the top", () => {
	it("stays where it is while a countdown runs", () => {
		expect(onlyCounts("THEY CALLED FOR HELP: 100 S", "THEY CALLED FOR HELP: 99 S")).toBe(true);
		expect(onlyCounts("THEY CALLED FOR HELP: 10 S", "THEY CALLED FOR HELP: 9 S")).toBe(true);
	});

	it("unfolds again when it says something else", () => {
		expect(onlyCounts("THEY CALLED FOR HELP: 1 S", "GET IN AND DRIVE OFF")).toBe(false);
		expect(onlyCounts("", "THEY CALLED FOR HELP: 9 S")).toBe(false);
	});
});
