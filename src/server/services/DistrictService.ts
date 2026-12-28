/** Who has which home block, and what stands on it. One per family on this server. */

import { buildGraveyard } from "server/world/Graveyard";
import { arrange, DistrictSetup, HomeDistrict } from "server/world/WorldBuilder";
import { ORIGINAL_PLAN } from "shared/defense/plan";
import { Memorial, Recruit } from "shared/family/familyTypes";
import { PlayerAttribute } from "shared/tags";

const BARE: DistrictSetup = { built: {}, floors: 0, plan: ORIGINAL_PLAN };

export class DistrictService {
	private readonly taken = new Set<number>();

	constructor(private readonly districts: ReadonlyArray<HomeDistrict>) {
		for (let i = 0; i < districts.size(); i++) this.show(i, BARE);
	}

	/** Returns the district index, or undefined when every block is taken. */
	public claim(player: Player): number | undefined {
		for (let i = 0; i < this.districts.size(); i++) {
			if (this.taken.has(i)) continue;
			this.taken.add(i);
			this.districts[i].nameSign.Text = `${player.DisplayName}'s block`;
			player.SetAttribute(PlayerAttribute.District, i);
			player.RespawnLocation = this.districts[i].spawn;
			return i;
		}
		return undefined;
	}

	public release(index: number): void {
		this.taken.delete(index);
		this.districts[index].nameSign.Text = "Empty block";
		this.showGraves(index, [], []);
		this.show(index, BARE);
	}

	public show(index: number, setup: DistrictSetup): void {
		arrange(this.districts[index], setup);
	}

	/** Candles for those who can still be brought back, stones for those who cannot. */
	public showGraves(index: number, graves: ReadonlyArray<Memorial>, fallen: ReadonlyArray<Recruit>): void {
		const { folder, placement } = this.districts[index];
		folder.FindFirstChild("Graves")?.Destroy();
		if (graves.size() + fallen.size() > 0) buildGraveyard(placement, graves, fallen).Parent = folder;
	}

	public spawnFrameOf(index: number): CFrame {
		return this.districts[index].spawn.CFrame.add(new Vector3(0, 3, 0));
	}
}
