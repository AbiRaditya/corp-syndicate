import { describe, expect, it } from "../framework";
import { piecesOf } from "shared/ui/speech";

const DEE =
	"I've overalls in the bag if you want to walk in with the shift. Or climb the coal like a goat. I know which I'd pay to see.";

describe("speech", () => {
	it("leaves a short line alone", () => {
		expect(piecesOf("Click. Somebody oiled it.", 60)).toEqual(["Click. Somebody oiled it."]);
	});

	it("never says more at once than there is room for, and loses no word", () => {
		for (const most of [30, 58, 90]) {
			const pieces = piecesOf(DEE, most);
			for (const piece of pieces) expect(piece.size() <= most).toBe(true);
			expect(pieces.join(" ")).toBe(DEE);
		}
	});

	it("breathes at the end of a sentence when it can", () => {
		expect(piecesOf(DEE, 100)[0]).toBe(
			"I've overalls in the bag if you want to walk in with the shift. Or climb the coal like a goat.",
		);
	});

	it("does not cut a word in two", () => {
		expect(piecesOf("Aaaaaaaaaaaaaaaaaaaaaaah no", 5)).toEqual(["Aaaaaaaaaaaaaaaaaaaaaaah", "no"]);
	});
});
