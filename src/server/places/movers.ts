/** Finished models of things that move: each with its pivot where it turns or hangs. */

import { fromKit, drawnSize, paint, PAINTED, partsOf } from "server/world/Kit";
import { Standing } from "shared/places/models";
import { ModelId } from "shared/world/models";

/** One of these, or nothing while it has not been made. `grown` is how much larger it gets, each way. */
export function mover<Id extends ModelId>(
	list: ReadonlyArray<Standing<Id>>,
	id: Id,
	at: CFrame,
	parent: Instance | undefined,
	grown = Vector3.one,
	color?: Color3,
): Model | undefined {
	const size = drawnSize(id);
	const mid = list.find((each) => each.id === id)?.mid;
	if (size === undefined || mid === undefined) return undefined;
	const made = fromKit(id, size.mul(grown), at.mul(new CFrame(new Vector3(...mid).mul(grown))));
	if (made === undefined) return undefined;
	const model = new Instance("Model");
	model.Name = id;
	for (const part of partsOf(made)) {
		if (color !== undefined && part.Name === PAINTED) paint(part, color);
		part.Parent = model;
	}
	model.WorldPivot = at;
	model.Parent = parent;
	return model;
}
