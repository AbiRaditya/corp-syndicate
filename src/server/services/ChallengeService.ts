/**
 * Friendly practice between two Bosses on this server. One asks, the other has
 * a moment to answer, and a yes sends the first against a copy of the other's
 * defense. Neither family is ever changed by it.
 */

import { LATER_ROUND } from "shared/jobs/unlocks";
import { CommunityService } from "server/services/CommunityService";
import { Family, FamilyService } from "server/services/FamilyService";
import { RaidService } from "server/services/RaidService";
import { lineupOf } from "shared/family/operations";
import { areasHeld } from "shared/family/familyRules";
import { Invitation, InviteAbout } from "shared/family/messages";
import { Challenger, challengeProblem, INVITE_SECONDS, meetingProblem } from "shared/raid/challenge";
import { RemoteName } from "shared/remotes";

const Workspace = game.GetService("Workspace");

interface Invite {
	readonly from: Family;
	readonly to: Family;
	readonly about: InviteAbout;
	readonly endsAt: number;
}

export class ChallengeService {
	/** By whom they are waiting for. */
	private readonly invites = new Map<number, Invite>();
	/** Bosses who want no invitations for as long as they stay. */
	private readonly muted = new Set<number>();

	constructor(
		private readonly families: FamilyService,
		private readonly raids: RaidService,
		private readonly community: CommunityService,
		private readonly remotes: Map<RemoteName, RemoteEvent>,
		/** What happens once both said yes. */
		private readonly agreed: Record<Exclude<InviteAbout, "practice">, (from: Family, to: Family) => void>,
	) {}

	public isMuted(family: Family): boolean {
		return this.muted.has(family.id);
	}

	/** Why one cannot invite the other now, or undefined when they can. */
	public problem(from: Family, to: Family, about: InviteAbout): string | undefined {
		const [me, them] = [this.challenger(from), this.challenger(to)];
		if (about === "practice") return challengeProblem(me, them);
		if (about !== "rivalry" && from.state.everything !== true) return LATER_ROUND;
		const problem = meetingProblem(me, them);
		if (about === "alliance") return problem ?? this.community.inviteProblem(from, to);
		if (problem !== undefined || about !== "two cars") return problem;
		if (!from.state.opened) return "Clear your first Payroll Run before you take a partner";
		if (!to.state.opened) return "They're still on their first job";
		if (lineupOf(from.state, "field").crew.size() === 0) return "Put a healthy recruit in the field first";
		return lineupOf(to.state, "field").crew.size() === 0 ? "They have nobody in the field right now" : undefined;
	}

	/** Returns why not, or undefined when the other Boss has been asked. */
	public invite(from: Family, targetId: number, about: InviteAbout): string | undefined {
		const to = this.families.get(targetId);
		if (to === undefined || to.gone) return "They've left";
		const problem = this.problem(from, to, about);
		if (problem !== undefined) return problem;
		const endsAt = Workspace.GetServerTimeNow() + INVITE_SECONDS;
		this.invites.set(to.id, { from, to, about, endsAt });
		const invitation: Invitation = { from: from.name, about, endsAt };
		this.remotes.get(RemoteName.Challenge)!.FireClient(to.player, invitation);
		this.tell(from, `You asked ${to.name}. They have ${INVITE_SECONDS} seconds to answer`);
		return undefined;
	}

	/** Yields while the practice is set up. */
	public answer(to: Family, yes: boolean): void {
		const invite = this.invites.get(to.id);
		if (invite === undefined) return;
		this.close(invite);
		const { from, about } = invite;
		if (!yes) {
			this.tell(from, `${to.name} says not right now`);
			return;
		}
		// Either of them may have started something else in the meantime.
		const problem = this.problem(from, to, about);
		if (problem !== undefined) {
			this.tell(from, problem);
			this.tell(to, `${from.name} can't right now`);
			return;
		}
		if (about !== "practice") {
			this.agreed[about](from, to);
			return;
		}
		this.tell(to, `${from.name} is practicing on a copy of your block. Nothing of yours is at stake`);
		this.raids.practice(from, to.state.defense, to);
	}

	public mute(family: Family, on: boolean): void {
		if (!on) {
			this.muted.delete(family.id);
			return;
		}
		this.answer(family, false);
		this.muted.add(family.id);
	}

	public step(): void {
		const now = Workspace.GetServerTimeNow();
		for (const [, invite] of this.invites) {
			const { from, to, endsAt } = invite;
			const free = (family: Family) => !family.gone && family.activity === undefined;
			if (now < endsAt && free(from) && free(to)) continue;
			this.close(invite);
			if (free(from)) this.tell(from, `${to.name} didn't answer`);
		}
	}

	public forget(family: Family): void {
		this.muted.delete(family.id);
	}

	private challenger(family: Family): Challenger {
		let waiting = false;
		for (const [, { from, to }] of this.invites) waiting = waiting || from === family || to === family;
		return {
			id: family.id,
			areas: areasHeld(family.state),
			busy: family.gone || family.activity !== undefined,
			muted: this.muted.has(family.id),
			waiting,
		};
	}

	private close(invite: Invite): void {
		this.invites.delete(invite.to.id);
		if (!invite.to.gone) this.remotes.get(RemoteName.Challenge)!.FireClient(invite.to.player);
	}

	private tell(family: Family, message: string): void {
		if (!family.gone) this.remotes.get(RemoteName.Notice)!.FireClient(family.player, message);
	}
}
