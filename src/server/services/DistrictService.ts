/**
 * Who has which private place on this server, and the district that stands
 * there while its family is at home. Nobody else can get in.
 */

import { buildGraveyard } from "server/world/Graveyard";
import { arrange, BuiltDistrict, buildHome, DistrictSetup } from "server/world/WorldBuilder";
import { FAMILY_SLOTS } from "shared/config/balance";
import { Memorial, Recruit } from "shared/family/familyTypes";
import { SITES } from "shared/world/sites";

export class DistrictService {
	private readonly taken = new Set<number>();
	private readonly open = new Map<number, BuiltDistrict>();

	/** There are more places than Roblox lets in players, so there is always one free. */
	public claim(): number {
		for (let slot = 0; slot < FAMILY_SLOTS; slot++) {
			if (this.taken.has(slot)) continue;
			this.taken.add(slot);
			return slot;
		}
		throw "[District] more families than places";
	}

	public release(slot: number): void {
		this.close(slot);
		this.taken.delete(slot);
	}

	public build(slot: number, name: string): void {
		if (this.open.has(slot)) return;
		const home = buildHome(SITES[slot], `Home${slot + 1}`, slot);
		home.nameSign.Text = `${name}'s block`;
		this.open.set(slot, home);
	}

	public close(slot: number): void {
		this.open.get(slot)?.folder.Destroy();
		this.open.delete(slot);
	}

	/** The block as it stands, while it does. */
	public blockOf(slot: number): Folder | undefined {
		return this.open.get(slot)?.folder;
	}

	public isOpen(slot: number): boolean {
		return this.open.has(slot);
	}

	public show(slot: number, setup: DistrictSetup): void {
		const home = this.open.get(slot);
		if (home !== undefined) arrange(home, setup);
	}

	/** Candles for those who can still be brought back, stones for those who cannot. */
	public showGraves(slot: number, graves: ReadonlyArray<Memorial>, fallen: ReadonlyArray<Recruit>): void {
		const home = this.open.get(slot);
		if (home === undefined) return;
		home.folder.FindFirstChild("Graves")?.Destroy();
		if (graves.size() + fallen.size() > 0) buildGraveyard(home.placement, graves, fallen).Parent = home.folder;
	}
}
