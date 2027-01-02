import { describe, expect, it } from "../framework";
import { isHeldStill, readName, surfaceOf } from "shared/family/wardrobe/garments";

describe("Finished garments", () => {
	it("read from a piece's name where it hangs and who decides its color", () => {
		expect(readName("LeftUpperArm.cloth")).toEqual({ on: "LeftUpperArm", tint: "cloth" });
		expect(readName("Head.skin.face").surface).toBe("face");
	});

	it("are made of what their name says first, then of what was chosen, then of the usual", () => {
		const suit = { model: "coat/double", surfaces: { cloth: "pin" } };
		expect(surfaceOf("UpperTorso.cloth", suit, undefined)).toBe("pin");
		expect(surfaceOf("UpperTorso.cloth.leather", suit, undefined)).toBe("leather");
		expect(surfaceOf("UpperTorso.shirt", suit, undefined)).toBe("cotton");
		expect(surfaceOf("Head.fixed.hair", suit, undefined)).toBe("hair");
		expect(surfaceOf("Head.skin.face", suit, "capo")).toBe("face-capo");
		// Brows, eyes and mouth are painted on the mesh itself.
		expect(surfaceOf("Head.fixed.features", suit, "capo")).toBe("features");
		// Somebody without a face still has skin.
		expect(surfaceOf("Head.skin.face", suit, undefined)).toBe("skin");
	});
});

describe("Clothes put on a body part", () => {
	const part = (held: boolean, alive: boolean) =>
		({
			Anchored: held,
			Parent: {
				FindFirstChildOfClass(kind: string) {
					return alive && kind === "Humanoid" ? {} : undefined;
				},
			},
		}) as unknown as BasePart;

	it("are never held in place on somebody alive, not even while they lie still", () => {
		expect(isHeldStill(part(true, true))).toBe(false);
		expect(isHeldStill(part(false, true))).toBe(false);
	});

	it("are held in place on a figure to look at", () => {
		expect(isHeldStill(part(true, false))).toBe(true);
		expect(isHeldStill(part(false, false))).toBe(false);
	});
});
