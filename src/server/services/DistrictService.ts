/** Gives each joining player one district and takes it back when they leave. */

import { BuiltDistrict } from "server/world/WorldBuilder";
import { DISTRICT_ATTRIBUTE } from "shared/tags";

export class DistrictService {
	private readonly owners = new Map<number, Player>();

	constructor(private readonly districts: ReadonlyArray<BuiltDistrict>) {}

	/** Returns the district index, or undefined when every block is taken. */
	public claim(player: Player): number | undefined {
		for (let i = 0; i < this.districts.size(); i++) {
			if (this.owners.has(i)) continue;
			this.owners.set(i, player);
			const district = this.districts[i];
			player.SetAttribute(DISTRICT_ATTRIBUTE, i);
			player.RespawnLocation = district.spawn;
			district.nameSign.Text = `${player.DisplayName}'s block`;
			return i;
		}
		return undefined;
	}

	public release(player: Player): void {
		for (const [index, owner] of this.owners) {
			if (owner !== player) continue;
			this.owners.delete(index);
			this.districts[index].nameSign.Text = "Empty block";
			return;
		}
	}

	public spawnFrameOf(index: number): CFrame {
		return this.districts[index].spawn.CFrame.add(new Vector3(0, 3, 0));
	}
}
