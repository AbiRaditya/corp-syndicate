/**
 * Robux purchases. The server asks Roblox who owns what, and writes a receipt
 * down together with what it bought before telling Roblox it was delivered.
 */

import { Family, FamilyService } from "server/services/FamilyService";
import { holdParty } from "server/world/Party";
import { CollectionId, honorReceipt, Offer, OFFERS, PARTY_SECONDS, partyProblem, SHOP_OPEN } from "shared/shop/offers";
import { RemoteName } from "shared/remotes";

const MarketplaceService = game.GetService("MarketplaceService");

/** How long to wait for a purchase to be stored. */
const SAVE_SECONDS = 20;

function offerOf(id: unknown): Offer | undefined {
	return OFFERS.find((each) => each.id === id && each.roblox > 0);
}

export class ShopService {
	private partyUntil = 0;

	constructor(
		private readonly families: FamilyService,
		private readonly remotes: Map<RemoteName, RemoteEvent>,
	) {
		if (!SHOP_OPEN) return;
		MarketplaceService.PromptGamePassPurchaseFinished.Connect((player, _, bought) => {
			const family = this.families.get((player as Player).UserId);
			if (bought && family !== undefined) this.check(family);
		});
		MarketplaceService.ProcessReceipt = (receipt) => this.receive(receipt);
	}

	/** Yields. What they own, straight from Roblox. A failed question changes nothing. */
	public check(family: Family): void {
		if (!SHOP_OPEN) return;
		for (const { id, roblox } of OFFERS) {
			if (id === "party" || roblox === 0) continue;
			const [ok, owns] = pcall(() => MarketplaceService.UserOwnsGamePassAsync(family.id, roblox));
			if (ok) family.state.purse.passes[id as CollectionId] = owns ? true : undefined;
		}
		if (!family.gone) this.families.publish(family);
	}

	private receive(receipt: ReceiptInfo): Enum.ProductPurchaseDecision {
		const { NotProcessedYet, PurchaseGranted } = Enum.ProductPurchaseDecision;
		const family = this.families.get(receipt.PlayerId);
		const party = OFFERS.find((each) => each.id === "party")!;
		// Roblox asks again later, also on another server.
		if (family === undefined || family.gone || receipt.ProductId !== party.roblox || !family.save.isOpen()) {
			return NotProcessedYet;
		}
		const { save, state } = family;
		honorReceipt(state, receipt.PurchaseId);
		save.saveNow();
		this.families.publish(family);
		// Only a save that has arrived counts. Otherwise Roblox asks again, and the receipt is already known.
		const giveUpAt = os.clock() + SAVE_SECONDS;
		while (os.clock() < giveUpAt) {
			if (save.isSaved(({ purse }) => purse.receipts.includes(receipt.PurchaseId))) return PurchaseGranted;
			task.wait(0.5);
		}
		return NotProcessedYet;
	}

	/** Open Roblox's own window. Closing it changes nothing. */
	public buy(family: Family, id: unknown): void {
		const offer = SHOP_OPEN ? offerOf(id) : undefined;
		if (offer === undefined) return;
		if (offer.id === "party") MarketplaceService.PromptProductPurchase(family.player, offer.roblox);
		else MarketplaceService.PromptGamePassPurchase(family.player, offer.roblox);
	}

	/** One party at a time, for everyone on the Strip. */
	public party(family: Family): void {
		const problem = partyProblem(family.state, os.clock() < this.partyUntil);
		if (!SHOP_OPEN || problem !== undefined) {
			if (problem !== undefined) this.tell(family, problem);
			return;
		}
		this.partyUntil = os.clock() + PARTY_SECONDS;
		family.state.purse.parties -= 1;
		family.save.saveNow();
		holdParty(PARTY_SECONDS);
		for (const each of this.families.all())
			this.tell(each, `${family.name} is throwing a block party on the Strip!`);
		this.families.publish(family);
	}

	private tell(family: Family, message: string): void {
		if (!family.gone) this.remotes.get(RemoteName.Notice)!.FireClient(family.player, message);
	}
}
