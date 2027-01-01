/** Where things may end up: never on top of somebody, of something to carry, or of a spot where somebody has to be. */

import { seenFrom } from "server/props/Movers";
import { RoomTools } from "server/props/Room";
import { Thing } from "server/props/Thing";
import { Body } from "server/services/FighterService";
import { isUp } from "shared/combat/combatRules";
import { BIG, BigId } from "shared/props/kinds";
import { isInZone, ROLL_FAR, zoneOf } from "shared/props/motion";

const Workspace = game.GetService("Workspace");

const FLAT = new Vector3(1, 0, 1);
/** Nothing comes to lie this near to where somebody has to be. */
const KEEPS_CLEAR = 4;

export class FreeFloor {
	constructor(
		private readonly on: RoomTools,
		private readonly site: number,
		private readonly clear: ReadonlyArray<Vector3>,
		private readonly people: () => ReadonlyArray<Body>,
	) {}

	/** Nobody who is down, nothing to carry and nowhere that matters gets buried. */
	public isFree(thing: Thing, way: Vector3): boolean {
		const zone = zoneOf(thing.id as BigId);
		if (zone === undefined) return true;
		const covers = (at: Vector3) => {
			if (math.abs(at.Y - thing.at.Y) > 5) return false;
			const [ahead, aside] = seenFrom(thing, way, at);
			return isInZone({ ...zone, half: zone.half + 1 }, ahead, aside);
		};
		if (this.clear.some(covers)) return false;
		for (const item of this.on.carry.board.all()) {
			if (item.district !== this.site || item.carrier !== undefined) continue;
			const { x, y = 0, z } = item.position;
			if (covers(new Vector3(x, y, z))) return false;
		}
		return !this.people().some((body) => !isUp(body.fighter) && covers(body.root.Position));
	}

	/** Stud by stud along the floor, down stairs, until something stops it. */
	public pathOf(thing: Thing, way: Vector3): { far: number; floors: Array<number>; into?: Instance } {
		const params = this.on.combat.sceneryOnly();
		const round = BIG.barrel.size[0] / 2;
		let floor = thing.at.Y;
		const floors = [floor];
		let into: Instance | undefined;
		let far = 0;
		while (far < ROLL_FAR) {
			const here = thing.at.add(way.mul(far));
			const from = new Vector3(here.X, floor + round + 0.1, here.Z);
			const wall = Workspace.Spherecast(from, round * 0.72, way.mul(1 + round * 0.4), params);
			if (wall !== undefined) {
				into = wall.Instance;
				break;
			}
			const under = Workspace.Raycast(from.add(way).add(new Vector3(0, 0.4, 0)), new Vector3(0, -4.2, 0), params);
			// The edge of a gallery has a railing, even where no ray finds it.
			if (under === undefined) break;
			floor = under.Position.Y;
			floors.push(floor);
			far += 1;
		}
		far = math.min(far, ROLL_FAR);
		const crowded = (at: Vector3) => !this.mayLieAt(at);
		while (far > 2 && crowded(thing.at.add(way.mul(far)))) {
			far -= 1;
			into = undefined;
		}
		return { far, floors, into };
	}

	public mayLieAt(at: Vector3): boolean {
		if (this.clear.some((spot) => spot.sub(at).mul(FLAT).Magnitude < KEEPS_CLEAR && math.abs(spot.Y - at.Y) < 5))
			return false;
		return !this.on.carry.board
			.all()
			.some(
				({ carrier, district, position }) =>
					district === this.site &&
					carrier === undefined &&
					math.abs((position.y ?? 0) - at.Y) < 5 &&
					new Vector3(position.x - at.X, 0, position.z - at.Z).Magnitude < KEEPS_CLEAR,
			);
	}
}
