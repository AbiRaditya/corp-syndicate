/** Whoever stands between the camera and what it is all about turns to glass for a moment. Only on this screen. */

import { allFighters, residents } from "client/world";
import { CueAttribute, PROP } from "shared/tags";

/** Half as wide as somebody with their elbows out, and a little more. */
const WIDE = 2.6;
/** This near to what is being looked at, they are part of it. */
const PART_OF_IT = 3;
const GLASS = 0.88;
const FLAT = new Vector3(1, 0, 1);

export class ClearView {
	private readonly faded = new Set<BasePart>();

	/** Call it every frame. `room` is how close somebody may come to the camera itself. The Boss is meant to be seen, mostly. */
	public look(eye: Vector3, to: Vector3, room = WIDE, boss: "seen" | "aside" | "hidden" = "seen"): void {
		const near = new Set<BasePart>();
		const way = to.sub(eye).mul(FLAT);
		const far = way.Magnitude;
		for (const { mine, model, root, slot } of [...allFighters(), ...residents()]) {
			const isBoss = mine && slot === 0;
			if (model === undefined || root === undefined || (isBoss && boss === "seen")) continue;
			// Somebody bent over a shot is what there is to see.
			if (!isBoss && model.FindFirstChild(PROP)?.GetAttribute(CueAttribute.Shot) !== undefined) continue;
			const from = root.Position.sub(eye).mul(FLAT);
			const along = far > 0 ? from.Dot(way.Unit) : 0;
			const aside = from.sub(way.Unit.mul(along)).Magnitude;
			const between = along > 0 && along < far - PART_OF_IT && aside < WIDE;
			// Whoever looks along their own cue does not see themselves.
			if (!between && from.Magnitude > room && !(isBoss && boss === "hidden")) continue;
			for (const part of model.GetDescendants()) if (part.IsA("BasePart")) near.add(part);
		}
		for (const part of this.faded) if (!near.has(part)) part.LocalTransparencyModifier = 0;
		this.faded.clear();
		for (const part of near) {
			part.LocalTransparencyModifier = GLASS;
			this.faded.add(part);
		}
	}

	public reset(): void {
		for (const part of this.faded) part.LocalTransparencyModifier = 0;
		this.faded.clear();
	}
}
