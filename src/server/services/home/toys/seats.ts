/** Sit anywhere that looks like a seat. */

import { Ground, Play } from "server/services/home/ToyBox";
import { Sitting } from "server/services/home/toys/sitting";
import { pick } from "shared/family/home/reactions";
import { CHAIRS, inFrontOf, LAP, SEATS, SeatPlace, SITS_OVER, waysToSit } from "shared/family/home/seats";
import { UNTIL_THEY_LEAVE } from "shared/family/home/toys";

const WOOD = Color3.fromRGB(92, 58, 36);

/** Only without the finished one. */
function chair(ground: Ground, { x, z, facing, height }: SeatPlace): void {
	const { make } = ground;
	make.solid([1.5, 1.5, 1.6], [x, 0.75, z]);
	make.finished("hall/chair", [1.5, 3.3, 1.67], [x, 1.65, z], facing, () => {
		const way = facing === 0 ? 1 : -1;
		make.block([1.5, 0.16, 1.5], [x, height - 0.08, z], WOOD, Enum.Material.Wood);
		make.block([1.5, 1.5, 0.14], [x, 2.5, z + way * 0.7], WOOD, Enum.Material.Wood);
		for (const dx of [-0.62, 0.62])
			for (const dz of [-0.62, 0.62])
				make.block([0.16, height, 0.16], [x + dx, height / 2, z + dz], WOOD, Enum.Material.Wood);
	});
}

export function seats(ground: Ground): ReadonlyArray<Play> {
	const sitting = new Sitting(ground);
	for (const each of CHAIRS) chair(ground, each);
	return SEATS.map((seat): Play => {
		const id = `seat ${seat.id}`;
		return {
			toy: { id, at: seat, label: "Sit down", lasts: UNTIL_THEY_LEAVE, reach: 2.9, noise: "sit" },
			label: () => (ground.hall.isTaken(seat, LAP) ? undefined : "Sit down"),
			begin: (by) => {
				sitting.down(by, seat, seat.facing, seat.height + SITS_OVER);
				ground.hands(by, pick(waysToSit(seat), ground.rng));
			},
			step: () => {
				for (const by of ground.holdersOf(id)) if (sitting.wantsUp(by)) ground.letGo(by, id);
			},
			end: (by) => {
				ground.hands(by, undefined);
				sitting.up(by, inFrontOf(seat), seat.facing);
			},
		};
	});
}
