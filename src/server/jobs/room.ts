/** Nobody is ever inside something that becomes solid, or under something that comes down: they are beside it first. */

import { Body, FighterService } from "server/services/FighterService";
import { asideOf } from "shared/chase/boxes";
import { FighterAttribute } from "shared/tags";

const Workspace = game.GetService("Workspace");

/** Half a person, and a little air. */
const SHOULDERS = 1.6;
/** From their middle to the floor. */
const STANDS = 3.2;
/** So that two of them do not end up in each other. */
const APART = 2.5;
const PERSON = new Vector3(2, 4.4, 2);

export function isCarried({ record }: Body): boolean {
	return record.GetAttribute(FighterAttribute.Carried) === true;
}

/** Before a box this big stands at `frame`, on the ground. `own` are its parts, and `stay` the people who belong to it. */
export function makeRoom(
	fighters: FighterService,
	frame: CFrame,
	size: Vector3,
	own: ReadonlyArray<Instance> = [],
	stay?: (body: Body) => boolean,
): void {
	const half = size.div(2);
	const under = { x0: -half.X, x1: half.X, z0: -half.Z, z1: half.Z };
	const params = new OverlapParams();
	params.FilterType = Enum.RaycastFilterType.Exclude;
	params.FilterDescendantsInstances = [...own, ...fighters.models()];
	const everybody = fighters.all();
	for (const body of everybody) {
		const seen = frame.PointToObjectSpace(body.root.Position);
		if (math.abs(seen.X) > half.X + 1 || math.abs(seen.Z) > half.Z + 1) continue;
		// Somebody who is on top of it already may stay there, and somebody in another one's arms goes where those go.
		if (math.abs(seen.Y) > half.Y + STANDS - 0.5 || isCarried(body) || stay?.(body) === true) continue;
		const spots = asideOf(under, { x: seen.X, z: seen.Z }, SHOULDERS).map(({ x, z }) => {
			const at = frame.PointToWorldSpace(new Vector3(x, 0, z));
			return new Vector3(at.X, STANDS, at.Z);
		});
		const beside = spots.find(
			(spot) =>
				Workspace.GetPartBoundsInBox(new CFrame(spot), PERSON, params).every((part) => !part.CanCollide) &&
				everybody.every((other) => other === body || other.root.Position.sub(spot).Magnitude > APART),
		);
		// With no room anywhere they end up on its roof, and not in its seats.
		if (beside !== undefined) fighters.place(body.setup.id, { x: beside.X, z: beside.Z });
		else fighters.place(body.setup.id, fighters.pointOf(body), frame.Position.Y + half.Y);
	}
}
