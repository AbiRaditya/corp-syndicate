import { problemsIn } from "shared/cinematic/check";
import { Cinematic, Cue, Shot } from "shared/cinematic/cinematic";
import { CINEMATICS } from "shared/cinematic/library";
import { describe, expect, it } from "../framework";

const SHOT: Shot = { on: "hall", eye: [0, 5, 10], seconds: 10 };

function plotOf(changes: Partial<Cinematic>): Cinematic {
	return { roles: ["boss"], places: ["hall"], words: ["friend"], shots: [SHOT], cues: [], ...changes };
}

function expectProblem(changes: Partial<Cinematic>, words: string): void {
	const problems = problemsIn(plotOf(changes));
	if (problems.size() !== 1) throw `expected one problem, got ${problems.size()}: ${problems.join(" / ")}`;
	expect(problems[0]).toContain(words);
}

const shot = (changes: Partial<Shot>) => ({ shots: [{ ...SHOT, ...changes }] });
const cues = (...list: ReadonlyArray<Cue>) => ({ cues: list });

describe("every cinematic in the library", () => {
	for (const [id, plot] of pairs(CINEMATICS as Record<string, Cinematic>)) {
		it(`"${id}" can be played`, () => expect(problemsIn(plot).join(" / ")).toBe(""));
	}
});

describe("checking a cinematic", () => {
	it("finds nothing wrong with a plain one", () => {
		expect(problemsIn(plotOf({})).size()).toBe(0);
	});

	it("wants shots, and not too many", () => {
		expectProblem({ shots: [] }, "no shots");
		expectProblem(shot({ seconds: 0 }), "no time");
		expectProblem(shot({ seconds: 500 }), "longer than 90 seconds");
		expectProblem({ roles: ["boss", "hall"] }, "twice");
	});

	it("knows who and where everything is", () => {
		expect(problemsIn(plotOf(shot({ on: "moon" }))).size()).toBeGreaterThan(0);
		expectProblem(shot({ look: "moon" }), 'called "moon"');
		expectProblem(shot({ to: { look: "moon" } }), "where it ends");
		expectProblem(cues({ kind: "gesture", at: 1, who: "hall", gesture: "nod" }), "nobody is called");
	});

	it("wants a camera that can see something", () => {
		expectProblem(shot({ eye: [0, 5, 0], aim: [0, 5, 0] }), "looks at itself");
		expectProblem(shot({ eye: [0, 0 / 0, 0] }), "too far away");
		expectProblem(shot({ eye: [0, 9000, 0] }), "too far away");
		expectProblem(shot({ view: 170 }), "degrees");
		expectProblem(shot({ glide: 1 }), "nothing before it");
		expectProblem({ shots: [SHOT, { ...SHOT, glide: 11 }] }, "longer than the shot");
	});

	it("wants cues in order, and none after the end", () => {
		expectProblem(cues({ kind: "event", at: 12, name: "lamp" }), "after the end");
		expectProblem(cues({ kind: "event", at: -1, name: "lamp" }), "before the beginning");
		expectProblem(cues({ kind: "event", at: 5, name: "a" }, { kind: "event", at: 2, name: "b" }), "above it");
		expectProblem(cues({ kind: "title", at: 9, text: "Ironvale", seconds: 3 }), "goes on after the end");
		expectProblem(cues({ kind: "fade", at: 1, to: "black", seconds: -1 }), "less than no time");
		expectProblem(
			cues(
				{ kind: "title", at: 1, text: "One", seconds: 3 },
				{ kind: "line", at: 2, text: "Something else" },
				{ kind: "title", at: 3, text: "Two", seconds: 1 },
			),
			"still going on",
		);
	});

	it("wants something that can be read", () => {
		expectProblem(cues({ kind: "line", at: 1, text: "Hello there, Boss", seconds: 0.4 }), "too short to read");
		expectProblem(cues({ kind: "line", at: 1, text: "Hello {nobody}" }), "not one of the words");
		expectProblem(cues({ kind: "title", at: 1, text: string.rep("a", 40), seconds: 2 }), "more than 28 letters");
		expectProblem(cues({ kind: "title", at: 1, text: "", seconds: 2 }), "nothing to read");
		expectProblem({ words: ["friend 2"] }, "only have letters");
		expect(problemsIn(plotOf(cues({ kind: "line", at: 1, who: "{friend}", text: "Evening" }))).size()).toBe(0);
	});

	it("knows every face, and who can look at what", () => {
		expect(problemsIn(plotOf(cues({ kind: "face", at: 1, who: "boss", feels: "smirk", looks: "hall" })))).toEqual(
			[],
		);
		expectProblem(cues({ kind: "face", at: 1, who: "nobody", feels: "calm" }), "nobody is called");
		expectProblem(cues({ kind: "face", at: 1, who: "boss", feels: "smug" as "smirk" }), "nobody looks");
		expectProblem(cues({ kind: "face", at: 1, who: "boss", looks: "moon" }), "nobody and nowhere");
		expectProblem(cues({ kind: "face", at: 1, who: "boss", looks: "boss" }), "look at themselves");
		expectProblem(cues({ kind: "face", at: 1, who: "boss" }), "changes nothing");
		expectProblem(cues({ kind: "line", at: 1, by: "ghost", text: "Boo" }), "nobody is called");
	});

	it("takes a sound by its number, or none yet", () => {
		expectProblem(cues({ kind: "sound", at: 1, id: "a bell" }), "not a sound");
		const fine = cues({ kind: "sound", at: 1, id: "" }, { kind: "sound", at: 1, id: "rbxassetid://123" });
		expect(problemsIn(plotOf(fine)).size()).toBe(0);
	});
});
