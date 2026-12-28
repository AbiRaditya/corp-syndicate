/** Alliances and the Motor Show: what families do together, wherever they play. */

import { Family, FamilyService } from "server/services/FamilyService";
import { SharedDocs } from "server/services/SharedDocs";
import {
	Alliance,
	ALLIANCE_NAMES,
	APART_SECONDS,
	found,
	isMember,
	join,
	leave,
	noteClear,
	turnWeek,
} from "shared/family/community/alliance";
import { CUP_OPEN, rank, seasonOf, Standing } from "shared/family/community/cup";
import {
	BALLOTS,
	castBallot,
	drawBallot,
	enter,
	finalists,
	newCard,
	nextPart,
	phaseOf,
	Show,
	ShowCard,
	winnerOf,
} from "shared/family/community/motorShow";
import { AllianceView, BallotCar, CommunityView } from "shared/family/community/view";
import { weekOf } from "shared/family/community/weeks";
import { RemoteName } from "shared/remotes";
import { Rng } from "shared/rng";

const HttpService = game.GetService("HttpService");
const Workspace = game.GetService("Workspace");
/** How often this server looks at records others may have changed. */
const LOOK_AGAIN = 60;

function nowIs(): number {
	return Workspace.GetServerTimeNow();
}

function listOf(all: Record<string, Standing>): Array<Standing> {
	const out = new Array<Standing>();
	for (const [, standing] of pairs(all)) out.push(standing);
	return out;
}

export class CommunityService {
	private readonly alliances = new SharedDocs<Alliance>("Alliances");
	private readonly shows = new SharedDocs<Show>("MotorShow");
	private readonly seasons = new SharedDocs<Record<string, Standing>>("IronvaleCup");
	/** The latest anyone here has seen. */
	private readonly known = new Map<string, Alliance>();
	private readonly weekends = new Map<number, Show>();
	/** Cars on the ballot in front of somebody, without their names. */
	private readonly ballots = new Map<number, ReadonlyArray<BallotCar>>();
	private readonly rng = new Rng(os.time() + 13);
	private lookedAt = 0;

	constructor(
		private readonly families: FamilyService,
		private readonly remotes: Map<RemoteName, RemoteEvent>,
	) {
		families.communityOf = (family) => this.viewOf(family);
	}

	/** Yields. Catch up with what happened while they were away. */
	public open(family: Family): void {
		this.lookAt(family);
		const week = weekOf(nowIs());
		this.loadShow(week);
		this.loadShow(week - 1);
		this.givePlaque(family);
		this.playForCup(family);
		if (!family.gone) this.families.publish(family);
	}

	public forget(family: Family): void {
		this.ballots.delete(family.id);
	}

	public step(): void {
		if (os.clock() - this.lookedAt < LOOK_AGAIN) return;
		this.lookedAt = os.clock();
		task.spawn(() => {
			const week = weekOf(nowIs());
			if (this.families.all().size() > 0) {
				this.weekends.delete(week);
				this.loadShow(week);
				this.loadShow(week - 1);
			}
			for (const family of this.families.all()) if (family.state.social.allied !== undefined) this.lookAt(family);
		});
	}

	// ── Alliances ──────────────────────────────────────────────────────────

	/** Yields. Bring a family in line with the alliance as it is now. */
	private lookAt(family: Family): void {
		const { allied } = family.state.social;
		if (allied === undefined) return;
		const alliance = this.alliances.read(allied.id);
		if (alliance !== undefined) this.sync(family, alliance);
	}

	private sync(family: Family, alliance: Alliance): void {
		const { social } = family.state;
		const now = nowIs();
		turnWeek(alliance, now);
		this.known.set(alliance.id, alliance);
		const before = social.allied?.members ?? [];
		const inside = isMember(alliance, family.id);
		const members = inside ? alliance.members.map((each) => each.id) : [];
		// Whoever is no longer beside them is safe from them for one more day.
		for (const id of before) {
			if (id !== family.id && !members.includes(id)) social.apart[tostring(id)] = now + APART_SECONDS;
		}
		for (const [id, at] of pairs(social.apart)) if (at <= now) delete social.apart[id];
		social.allied = inside ? { id: alliance.id, members } : undefined;
		const { photo } = alliance;
		if (photo === undefined || !photo.families.includes(family.id)) return;
		if (social.photos.some((each) => each.at === photo.at)) return;
		social.photos.push({ alliance: alliance.name, at: photo.at });
		this.tell(family, `Three jobs this week! ${alliance.name} is on your wall`);
	}

	/** Yields. */
	public foundAlliance(family: Family, name: number): void {
		const title = ALLIANCE_NAMES[name];
		if (title === undefined || family.state.social.allied !== undefined) return;
		const id = HttpService.GenerateGUID(false);
		const alliance = this.alliances.change(id, () => found(id, title, family, nowIs()));
		if (alliance === undefined) {
			this.tell(family, "That didn't work. Try again in a moment");
			return;
		}
		this.sync(family, alliance);
		this.families.publish(family);
		this.tell(family, `${title} has its first seat taken. Invite others from their cars on the Strip`);
	}

	/** Why one cannot invite the other into their alliance. */
	public inviteProblem(from: Family, to: Family): string | undefined {
		const { allied } = from.state.social;
		const alliance = allied !== undefined ? this.known.get(allied.id) : undefined;
		if (alliance === undefined) return "Found an alliance first";
		if (alliance.leader !== from.id) return "Only the leader invites new members";
		return to.state.social.allied !== undefined ? "They're in an alliance already" : undefined;
	}

	/** Yields. The other Boss has said yes. */
	public welcome(from: Family, to: Family): void {
		const { allied } = from.state.social;
		if (allied === undefined || to.state.social.allied !== undefined) return;
		let refusal: string | undefined;
		const alliance = this.alliances.change(allied.id, (before) => {
			if (before === undefined) return undefined;
			refusal = join(before, { id: to.id, name: to.name }, nowIs());
			return refusal === undefined ? before : undefined;
		});
		if (alliance === undefined) {
			this.tell(from, refusal ?? "That didn't work. Try again in a moment");
			return;
		}
		if (to.gone || to.state.social.allied !== undefined) {
			// They left, or sat down somewhere else, while this was being written.
			const without = this.alliances.change(allied.id, (before) => {
				if (before === undefined) return undefined;
				leave(before, to.id);
				return before;
			});
			this.syncAll(without ?? alliance);
			this.tell(from, `${to.name} didn't take the seat after all`);
			return;
		}
		this.syncAll(alliance);
		this.sync(to, alliance);
		this.families.publish(to);
		this.tell(to, `Welcome to ${alliance.name}`);
		this.tell(from, `${to.name} took a seat at ${alliance.name}`);
	}

	private syncAll(alliance: Alliance): void {
		for (const family of this.families.all()) {
			if (family.state.social.allied?.id !== alliance.id) continue;
			this.sync(family, alliance);
			this.families.publish(family);
		}
	}

	/** Yields. */
	public leaveAlliance(family: Family): void {
		const { allied } = family.state.social;
		if (allied === undefined) return;
		let empty = false;
		const alliance = this.alliances.change(allied.id, (before) => {
			if (before === undefined) return undefined;
			empty = !leave(before, family.id);
			return before;
		});
		if (alliance === undefined) return;
		this.sync(family, alliance);
		this.syncAll(alliance);
		if (empty) this.known.delete(alliance.id);
		this.families.publish(family);
		this.tell(family, `You left ${alliance.name}. The peace holds for one more day`);
	}

	/** Yields. A joint job that paid may count for an alliance. */
	public cleared(families: ReadonlyArray<Family>, job: string): void {
		const id = families[0].state.social.allied?.id;
		if (id === undefined || families.some((each) => each.state.social.allied?.id !== id)) return;
		const alliance = this.alliances.change(id, (before) => {
			if (before === undefined) return undefined;
			noteClear(before, { job, families: families.map((each) => each.id) }, nowIs());
			return before;
		});
		if (alliance !== undefined) this.syncAll(alliance);
	}

	// ── The Ironvale Cup ───────────────────────────────────────────────────

	/** Yields. Write their standing down for everyone, and hand out last season's cups. Does nothing until the Cup opens. */
	public playForCup(family: Family): void {
		if (!CUP_OPEN) return;
		const { social } = family.state;
		const last = seasonOf(nowIs()) - 1;
		if (!social.cups.some((each) => each.season === last)) {
			const final = this.seasons.read(`season ${last}`);
			const place = final !== undefined ? rank(listOf(final)).findIndex((each) => each.id === family.id) : -1;
			if (place !== -1) {
				social.cups.push({ season: last, place: place + 1 });
				this.tell(family, `Number ${place + 1} of the season! The Ironvale Cup is yours`);
			}
		}
		const { cup } = social;
		if (cup === undefined || cup.season === last) return;
		const standing: Standing = { ...cup, id: family.id, name: family.name };
		this.seasons.change(`season ${cup.season}`, (before) => {
			const after = before ?? {};
			after[tostring(family.id)] = standing;
			return after;
		});
	}

	// ── The Motor Show ─────────────────────────────────────────────────────

	/** Yields the first time. */
	private loadShow(week: number): void {
		if (this.weekends.has(week)) return;
		this.weekends.set(week, this.shows.read(`week ${week}`) ?? { week, entries: {} });
	}

	private cardOf(family: Family): ShowCard {
		const { social } = family.state;
		const now = nowIs();
		if (social.show === undefined || social.show.week !== weekOf(now)) social.show = newCard(now);
		return social.show;
	}

	/** Everyone who took part last weekend gets a dated plaque, once. */
	private givePlaque(family: Family): void {
		const { social } = family.state;
		const week = weekOf(nowIs()) - 1;
		const show = this.weekends.get(week);
		if (show?.entries[tostring(family.id)] === undefined) return;
		if (social.plaques.some((each) => each.week === week)) return;
		const won = winnerOf(show)?.id === family.id;
		social.plaques.push({ week, won: won ? true : undefined });
		this.tell(
			family,
			won
				? "Your car won the Motor Show! It's on the turntable all week"
				: "Your Motor Show plaque is on the dashboard",
		);
	}

	/** Yields. */
	public enterShow(family: Family): void {
		const { paint, pose } = family.state.style;
		const card = this.cardOf(family);
		const now = nowIs();
		let refusal: string | undefined;
		const show = this.shows.change(`week ${weekOf(now)}`, (before) => {
			const after = before ?? { week: weekOf(now), entries: {} };
			refusal = enter(after, card, { id: family.id, name: family.name, paint, pose }, now);
			return refusal === undefined ? after : undefined;
		});
		if (show !== undefined) this.weekends.set(show.week, show);
		this.tell(
			family,
			refusal ??
				(show !== undefined ? "Your car is in the show. Voting is on Sunday" : "That didn't work. Try again"),
		);
		this.families.publish(family);
	}

	/** Lay three cars in front of them. */
	public openBallot(family: Family): void {
		const now = nowIs();
		const card = this.cardOf(family);
		const show = this.weekends.get(weekOf(now));
		if (show === undefined) return;
		if (card.open !== undefined) {
			// Left in the middle of a ballot: lay out the same three cars again.
			const { open } = card;
			const cars = open.mapFiltered((id) => show.entries[tostring(id)]);
			this.ballots.set(
				family.id,
				cars.map(({ id, paint, pose }) => ({ id, paint, pose })),
			);
			this.families.publish(family);
			return;
		}
		const drawn = drawBallot(show, card, family.id, now, this.rng);
		if (typeIs(drawn, "string")) {
			this.tell(family, drawn);
			return;
		}
		card.open = drawn.map((each) => each.id);
		this.ballots.set(
			family.id,
			drawn.map(({ id, paint, pose }) => ({ id, paint, pose })),
		);
		this.families.publish(family);
	}

	/** Yields. */
	public vote(family: Family, choice: number): void {
		const card = this.cardOf(family);
		const { open } = card;
		if (open === undefined || !open.includes(choice) || phaseOf(nowIs()) !== "votes") return;
		// Used up first, so a second tap cannot vote twice.
		card.open = undefined;
		card.ballots += 1;
		for (const id of open) card.seen.push(id);
		this.ballots.delete(family.id);
		const show = this.shows.change(`week ${card.week}`, (before) => {
			if (before === undefined) return undefined;
			castBallot(before, open, choice);
			return before;
		});
		if (show !== undefined) this.weekends.set(show.week, show);
		this.families.publish(family);
	}

	// ── What their screen shows ────────────────────────────────────────────

	private viewOf(family: Family): CommunityView {
		const now = nowIs();
		const card = this.cardOf(family);
		const show = this.weekends.get(weekOf(now));
		const last = this.weekends.get(weekOf(now) - 1);
		const winner = last !== undefined ? winnerOf(last) : undefined;
		let entries = 0;
		if (show !== undefined) for (const [,] of pairs(show.entries)) entries += 1;
		return {
			alliance: this.allianceOf(family),
			show: {
				phase: phaseOf(now),
				nextPart: nextPart(now),
				entered: card.entered === true,
				entries,
				ballotsLeft: BALLOTS - card.ballots,
				ballot: card.open !== undefined ? this.ballots.get(family.id) : undefined,
				winner: winner?.name,
				finalists: last !== undefined && winner === undefined ? finalists(last).map((each) => each.name) : [],
			},
		};
	}

	private allianceOf(family: Family): AllianceView | undefined {
		const { allied } = family.state.social;
		const alliance = allied !== undefined ? this.known.get(allied.id) : undefined;
		if (alliance === undefined) return undefined;
		const { name, members, leader, clears, photo } = alliance;
		return {
			name,
			members: members.map((each) => ({ id: each.id, name: each.name, leads: each.id === leader })),
			mine: leader === family.id,
			clears: clears.size(),
			photo: photo !== undefined,
		};
	}

	private tell(family: Family, message: string): void {
		if (!family.gone) this.remotes.get(RemoteName.Notice)!.FireClient(family.player, message);
	}
}
