/** Putting on a place's work clothes, and hanging them back. None of it is saved: it is only ever on top of what they own. */

import { Family, FamilyService } from "server/services/FamilyService";
import { Body, FighterService } from "server/services/FighterService";
import { dressBoss } from "server/world/BossBody";
import { dressOf } from "shared/family/people/looks";
import { worn } from "shared/family/style";
import { dressBody } from "shared/family/wardrobe/dress";
import { Outfit } from "shared/family/wardrobe/outfit";

export class Coat {
	/** Whoever wears it right now, by body. */
	private readonly wearers = new Map<string, Model>();

	constructor(
		private readonly fighters: FighterService,
		private readonly families: FamilyService,
		private readonly family: Family,
		private readonly outfit: Partial<Outfit>,
	) {}

	/** A new body, as after a fall out of the world, comes in its own clothes. */
	public isOn({ setup, model }: Body): boolean {
		return this.wearers.get(setup.id) === model;
	}

	public putOn(body: Body): void {
		if (this.isOn(body)) return;
		this.wearers.set(body.setup.id, body.model);
		this.dress(body, this.outfit);
	}

	public takeOff(body: Body): void {
		if (!this.isOn(body)) return;
		this.wearers.delete(body.setup.id);
		this.dress(body, undefined);
	}

	/** Everybody back in their own things, wherever they are by now. */
	public takeAllOff(): void {
		for (const [id] of this.wearers) {
			const body = this.fighters.get(id);
			if (body !== undefined) this.takeOff(body);
		}
		this.wearers.clear();
	}

	private dress({ setup, model }: Body, over: Partial<Outfit> | undefined): void {
		const { state } = this.family;
		if (setup.isPlayer) {
			const own = worn(state, "suit")?.color;
			// Their own head and hair stay. A bought suit would only shine through.
			dressBoss(model, { ...state.bossLook, ...over }, over === undefined ? own : undefined);
			return;
		}
		const recruit = this.families.recruitOf(this.family, setup.id);
		if (recruit === undefined) return;
		const look = dressOf(recruit, "field");
		dressBody(model, { ...look, outfit: { ...look.outfit, ...over } });
	}
}
