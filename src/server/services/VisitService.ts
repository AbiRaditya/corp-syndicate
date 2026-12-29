/**
 * Looking round somebody else's block. It is a copy, built in the visitor's own
 * private place, so it says nothing about guards, cash or anything worth taking.
 */

import { bossId } from "server/services/CrewService";
import { Family, FamilyService, streamTo } from "server/services/FamilyService";
import { Body, FighterService } from "server/services/FighterService";
import { Chore, HandsService } from "server/services/HandsService";
import { buildGraveyard } from "server/world/Graveyard";
import { arrange, buildHome } from "server/world/WorldBuilder";
import { distance } from "shared/carry/carryRules";
import { ORIGINAL_PLAN } from "shared/defense/plan";
import { COMPLIMENTS, praise } from "shared/family/community/ties";
import { Conversation } from "shared/family/home/talk";
import { familyTitle } from "shared/family/house";
import { RemoteName } from "shared/remotes";
import { LATER_ROUND } from "shared/jobs/unlocks";
import { Rng } from "shared/rng";
import { HOME, HOME_GATE } from "shared/world/districtLayout";
import { jobSite, SITES } from "shared/world/sites";
import { toWorld } from "shared/world/worldMap";

const Workspace = game.GetService("Workspace");
const GATE_REACH = 9;
/** Beside the counter in the pool hall. */
const GUEST_BOOK = { x: 45, z: -128 };
const BOOK_REACH = 9;
const LEAVE_SECONDS = 0.5;
const CARDS_OFFERED = 4;

interface Visit {
	readonly owner: Family;
	readonly place: Folder;
	/** The cards they can choose from. */
	readonly cards: ReadonlyArray<number>;
	praised: boolean;
}

export class VisitService {
	private readonly visits = new Map<number, Visit>();
	private readonly rng = new Rng(os.time() + 9);

	constructor(
		private readonly fighters: FighterService,
		private readonly families: FamilyService,
		private readonly remotes: Map<RemoteName, RemoteEvent>,
		hands: HandsService,
	) {
		hands.offer((body) => this.choreFor(body));
	}

	public problem(visitor: Family, owner: Family): string | undefined {
		if (visitor.state.everything !== true) return LATER_ROUND;
		if (visitor === owner) return "You live there";
		if (visitor.activity !== undefined) return "You're busy";
		if (owner.state.social.closed === true) return "They're not having visitors";
		return undefined;
	}

	/** Returns why not. The rest happens in its own time. */
	public visit(visitor: Family, ownerId: number): string | undefined {
		const owner = this.families.get(ownerId);
		if (owner === undefined || owner.gone) return "They've left";
		const problem = this.problem(visitor, owner);
		if (problem !== undefined) return problem;
		visitor.activity = "visiting";
		this.families.publish(visitor);
		task.spawn(() => this.arrive(visitor, owner));
		return undefined;
	}

	private arrive(visitor: Family, owner: Family): void {
		const site = jobSite(visitor.home);
		const placement = SITES[site];
		const { social, graves } = owner.state;
		const home = buildHome(placement, `Visit${visitor.home + 1}`, owner.home);
		home.nameSign.Text = familyTitle(owner.state) ?? `${owner.name}'s block`;
		// Everything they are proud of, and nothing about how it is defended.
		arrange(home, { ...this.families.setupOf(owner), plan: ORIGINAL_PLAN });
		if (social.garden === true && graves.size() > 0) {
			buildGraveyard(placement, graves, []).Parent = home.folder;
		}
		const spot = toWorld(placement, HOME);
		streamTo(visitor.player, spot);
		if (visitor.gone) {
			home.folder.Destroy();
			return;
		}
		const cards = COMPLIMENTS.map((_, index) => index);
		while (cards.size() > CARDS_OFFERED) cards.remove(this.rng.nextInteger(0, cards.size() - 1));
		this.visits.set(visitor.id, { owner, place: home.folder, cards, praised: false });
		const body = this.fighters.get(bossId(visitor.id));
		if (body === undefined) {
			this.leave(visitor);
			return;
		}
		body.site = site;
		body.returnTo = spot;
		body.rescueAt = spot;
		this.fighters.place(body.setup.id, spot, 0, new Vector3(-1, 0, 0));
		this.tell(visitor, `You're visiting ${owner.name}. Leave a card at the counter if you like it here`);
		if (!owner.gone) this.tell(owner, `${visitor.name} is looking round a copy of your block`);
	}

	private choreFor(body: Body): Chore | undefined {
		const visit = this.visits.get(body.setup.owner);
		const visitor = this.families.get(body.setup.owner);
		if (visit === undefined || visitor === undefined || body.setup.id !== bossId(visitor.id)) return undefined;
		const placement = SITES[jobSite(visitor.home)];
		const here = this.fighters.pointOf(body);
		if (distance(here, toWorld(placement, HOME_GATE)) <= GATE_REACH) {
			return {
				key: "leave visit",
				label: "Go back to the Strip",
				seconds: LEAVE_SECONDS,
				done: () => this.leave(visitor),
			};
		}
		if (visit.praised || distance(here, toWorld(placement, GUEST_BOOK)) > BOOK_REACH) return undefined;
		return { key: "praise", label: "Leave a card", seconds: 0, done: () => this.offer(visitor, visit) };
	}

	private offer(visitor: Family, visit: Visit): void {
		const book: Conversation = {
			id: 0,
			name: "The guest book",
			line: `What will you write for ${visit.owner.name}?`,
			answers: visit.cards.map((which) => COMPLIMENTS[which]),
			about: "praise",
		};
		this.remotes.get(RemoteName.Talk)!.FireClient(visitor.player, book);
	}

	public answer(visitor: Family, choice: number): void {
		const visit = this.visits.get(visitor.id);
		const which = visit?.cards[choice];
		if (visit === undefined || which === undefined || visit.praised) return;
		visit.praised = true;
		const { owner } = visit;
		// Somebody who has left cannot be written to any more.
		if (owner.gone) {
			this.tell(visitor, "They've just left");
			return;
		}
		const refusal = praise(owner.state, which, visitor.id, visitor.name, Workspace.GetServerTimeNow());
		if (refusal !== undefined) {
			this.tell(visitor, refusal);
			return;
		}
		this.tell(visitor, "You left a card on the counter");
		this.tell(owner, `${visitor.name} left a card: “${COMPLIMENTS[which]}”`);
		this.families.publish(owner);
	}

	private leave(visitor: Family): void {
		this.forget(visitor);
		if (visitor.gone) return;
		visitor.activity = undefined;
		visitor.where = "strip";
		this.families.bringHome(visitor, true);
		this.families.syncCrew(visitor);
		this.families.publish(visitor);
	}

	/** Take the copy down. Also when the visitor disconnects. */
	public forget(visitor: Family): void {
		this.visits.get(visitor.id)?.place.Destroy();
		this.visits.delete(visitor.id);
	}

	private tell(family: Family, message: string): void {
		this.remotes.get(RemoteName.Notice)!.FireClient(family.player, message);
	}
}
