import { describe, expect, it } from "../framework";
import { Challenger, challengeProblem } from "shared/raid/challenge";

const me: Challenger = { id: 1, areas: 5, busy: false, muted: false, waiting: false };
const them: Challenger = { ...me, id: 2 };

describe("Friendly challenges", () => {
	it("are open to two free Bosses who hold everything", () => {
		expect(challengeProblem(me, them)).toBe(undefined);
		// Turning invitations off does not stop anyone from sending one.
		expect(challengeProblem({ ...me, muted: true }, them)).toBe(undefined);
	});

	it("say why not", () => {
		const cases: ReadonlyArray<readonly [Partial<Challenger>, Partial<Challenger>, string]> = [
			[{ id: 2 }, {}, "own family"],
			[{ areas: 3 }, {}, "You hold 3 of 5 areas"],
			[{}, { areas: 4 }, "whole district"],
			[{ busy: true }, {}, "You're busy"],
			[{}, { busy: true }, "busy right now"],
			[{}, { muted: true, busy: true }, "invitations"],
			[{ waiting: true }, {}, "your other invitation"],
			[{}, { waiting: true }, "another invitation"],
		];
		for (const [mine, theirs, words] of cases) {
			expect(challengeProblem({ ...me, ...mine }, { ...them, ...theirs }) ?? "").toContain(words);
		}
	});
});
