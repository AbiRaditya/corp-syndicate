/**
 * Families on this server: the saved record, the treasury, and the people who
 * are out on the street. Recruits in the back room have no body.
 */

import { bossId, crewId, CrewService, GuardPost } from "server/services/CrewService";
import { DistrictService } from "server/services/DistrictService";
import { FighterService } from "server/services/FighterService";
import { OpenSave, savesAreReal } from "server/services/SaveService";
import { nextWeapon } from "shared/combat/weapons";
import { planProblem } from "shared/defense/layout";
import { DefensePlan, parsePlan } from "shared/defense/plan";
import { usablePlan } from "shared/defense/sheet";
import { statsOf } from "shared/family/crewTraits";
import { Assignment, Building, FamilyState, Recruit } from "shared/family/familyTypes";
import {
	assign,
	assignedTo,
	build,
	BUILDINGS,
	choosePerk,
	expire,
	findRecruit,
	gearOf,
	hire,
	invest,
	LIMITS,
	retire,
	revive,
	treat,
} from "shared/family/familyRules";
import { LOOK_COLORS } from "shared/family/looks";
import { Shortcut, SHORTCUTS, TEST_ROUND, useShortcut } from "shared/family/testRound";
import { FamilyView } from "shared/family/messages";
import { newRecord, RaidRecord, Treasury } from "shared/raid/raidRules";
import { settleRaid } from "shared/raid/settlement";
import { RemoteName } from "shared/remotes";
import { Rng } from "shared/rng";
import { PlayerAttribute } from "shared/tags";
import { DOOR_POST, HOME, HOME_RESCUE, Post, Spot, TILL_SPOTS } from "shared/world/districtLayout";
import { PLACEMENTS, toWorld } from "shared/world/worldMap";

const Workspace = game.GetService("Workspace");

/** Who stands where on the street: two with the Boss, two guards, two managers. */
export const FIELD_SLOTS = [1, 2] as const;
export const GUARD_SLOTS = [3, 4] as const;
const MANAGER_SLOTS = [5, 6] as const;
const SLOTS: ReadonlyArray<readonly [number, Assignment]> = [
	[1, "field"],
	[2, "field"],
	[3, "guard"],
	[4, "guard"],
	[5, "pool hall"],
	[6, "garage"],
];
/** Things that come and go with a raid or a job. */
const PASSING: ReadonlyArray<PlayerAttribute> = [
	PlayerAttribute.RaidRole,
	PlayerAttribute.RaidPhase,
	PlayerAttribute.RaidEndsAt,
	PlayerAttribute.RaidRival,
	PlayerAttribute.RaidSite,
	PlayerAttribute.CarX,
	PlayerAttribute.CarZ,
	PlayerAttribute.Task,
	PlayerAttribute.Entry,
];

export interface Family {
	readonly id: number;
	readonly player: Player;
	readonly name: string;
	readonly team: string;
	readonly home: number;
	readonly save: OpenSave;
	readonly state: FamilyState;
	readonly treasury: Treasury;
	readonly record: RaidRecord;
	/** Which recruit is standing in each slot. */
	readonly seats: Map<number, number>;
	/** What they are in the middle of, if anything. */
	activity: "raid" | "job" | "takeover" | "practice" | "rescue" | "settling" | undefined;
	/** The home guards are out defending the block, so nobody stands at home. */
	guardsAway: boolean;
	/** The Boss has left, but something is still being played out. */
	gone: boolean;
}

export function postIn(district: number, post: Post): GuardPost {
	return { ...toWorld(PLACEMENTS[district], post), floor: post.y };
}

function isWhole(value: unknown): value is number {
	return typeIs(value, "number") && value === math.floor(value) && math.abs(value) < 1e9;
}

export class FamilyService {
	private readonly families = new Map<number, Family>();
	private readonly gravesShown = new Map<number, string>();
	private readonly rng = new Rng(os.time() + 2);
	/** Told whenever a family may have changed. */
	public onChanged: (family: Family) => void = () => {};

	constructor(
		private readonly fighters: FighterService,
		private readonly crew: CrewService,
		private readonly districts: DistrictService,
		private readonly remotes: Map<RemoteName, RemoteEvent>,
	) {}

	public found(player: Player, home: number, save: OpenSave): Family {
		const { state } = save;
		expire(state, Workspace.GetServerTimeNow());
		const family: Family = {
			id: player.UserId,
			player,
			name: player.DisplayName,
			team: `family:${player.UserId}`,
			home,
			save,
			state,
			treasury: new Treasury(state),
			record: state.raid,
			seats: new Map<number, number>(),
			activity: undefined,
			guardsAway: false,
			gone: false,
		};
		this.families.set(family.id, family);
		// Raids that ended while nobody was home are settled before anything else happens.
		save.onRaid((outcome) => {
			settleRaid(state, "defender", outcome, this.rng);
			if (this.fighters.get(bossId(family.id)) === undefined) return;
			this.syncCrew(family);
			this.publish(family);
		});
		this.showDistrict(family);
		return family;
	}

	public get(id: number): Family | undefined {
		return this.families.get(id);
	}

	public all(): Array<Family> {
		const out = new Array<Family>();
		for (const [, family] of this.families) out.push(family);
		return out;
	}

	// ── People on the street ───────────────────────────────────────────────

	/** Bodies in these slots, leaving out empty seats. */
	public bodies(family: Family, slots: ReadonlyArray<number>): Array<string> {
		return slots.filter((slot) => family.seats.has(slot)).map((slot) => crewId(family.id, slot));
	}

	public fieldCrew(family: Family): Array<string> {
		return this.bodies(family, FIELD_SLOTS);
	}

	public guards(family: Family): Array<string> {
		return this.bodies(family, GUARD_SLOTS);
	}

	public fieldRecruits(family: Family): Array<Recruit> {
		return assignedTo(family.state, "field");
	}

	/** The body of a recruit who is out on the street. */
	public bodyOf(family: Family, recruitId: number): string | undefined {
		for (const [slot, id] of family.seats) if (id === recruitId) return crewId(family.id, slot);
		return undefined;
	}

	/** Clear the home posts while the guards defend elsewhere, and fill them again afterwards. */
	public sendGuardsAway(family: Family, away: boolean): void {
		family.guardsAway = away;
		for (const slot of GUARD_SLOTS) {
			if (away) this.crew.dismiss(crewId(family.id, slot));
			family.seats.delete(slot);
		}
		if (!away && !family.gone) this.syncCrew(family);
	}

	/** The recruit behind a body, if it is one of this family's. */
	public recruitOf(family: Family, fighterId: string): Recruit | undefined {
		for (const [slot, id] of family.seats) {
			if (crewId(family.id, slot) === fighterId) return findRecruit(family.state, id);
		}
		return undefined;
	}

	/** Bring the bodies in line with the assignments. Loading one takes a moment. */
	public syncCrew(family: Family): void {
		const used = new Map<Assignment, number>();
		for (const [slot, assignment] of SLOTS) {
			const index = used.get(assignment) ?? 0;
			used.set(assignment, index + 1);
			if (family.guardsAway && assignment === "guard") continue;
			const recruit = assignedTo(family.state, assignment)[index];
			if (family.seats.get(slot) === recruit?.id) continue;
			this.crew.dismiss(crewId(family.id, slot));
			if (recruit === undefined) family.seats.delete(slot);
			else {
				family.seats.set(slot, recruit.id);
				task.spawn(() => this.embody(family, slot, recruit));
			}
		}
	}

	private embody(family: Family, slot: number, recruit: Recruit): void {
		const { at, post } = this.placeOf(family, slot);
		const [r, g, b] = LOOK_COLORS[recruit.look % LOOK_COLORS.size()];
		this.crew.hire({
			id: crewId(family.id, slot),
			name: recruit.name.split(" ")[0],
			team: family.team,
			home: family.home,
			owner: family.id,
			slot,
			weapon: recruit.weapon,
			jacket: Color3.fromRGB(r, g, b),
			stats: statsOf(recruit, gearOf(family.state, recruit)),
			at,
			post,
			savable: true,
		});
	}

	/** Where someone in this slot spends their time when nothing is going on. */
	private placeOf(family: Family, slot: number): { at: Spot; post?: GuardPost } {
		if (slot === 1 || slot === 2) {
			return { at: toWorld(PLACEMENTS[family.home], { x: HOME.x, z: HOME.z + (slot === 1 ? 3 : -3) }) };
		}
		let post: Post;
		if (slot === 5) post = { x: TILL_SPOTS["pool hall"].x + 4, y: 0, z: TILL_SPOTS["pool hall"].z };
		else if (slot === 6) post = { x: TILL_SPOTS.garage.x - 4, y: 0, z: TILL_SPOTS.garage.z };
		// By the front door, whatever their plan says: anyone may walk past and look.
		else post = { ...DOOR_POST, z: DOOR_POST.z - (slot === 4 ? 12 : 0) };
		const at = postIn(family.home, post);
		return { at, post: at };
	}

	/** After a raid or a job: everyone back where they live, on their feet and at peace. */
	public bringHome(family: Family, moveBoss: boolean): void {
		const placement = PLACEMENTS[family.home];
		const boss = bossId(family.id);
		for (const id of [boss, ...this.bodies(family, [...FIELD_SLOTS, ...GUARD_SLOTS, ...MANAGER_SLOTS])]) {
			const body = this.fighters.get(id);
			if (body === undefined) continue;
			body.site = family.home;
			body.returnTo = toWorld(placement, HOME);
			body.rescueAt = toWorld(placement, HOME_RESCUE);
			body.returns = true;
			this.fighters.root(id, false);
			this.fighters.draw(id, false);
			this.fighters.setEncounter(id, 0);
			this.fighters.recover(id);
		}
		if (moveBoss) {
			this.fighters.place(boss, toWorld(placement, HOME), 0, this.districts.spawnFrameOf(family.home).LookVector);
		}
		for (const slot of FIELD_SLOTS) {
			this.crew.station(crewId(family.id, slot), this.placeOf(family, slot).at, undefined, false);
		}
		for (const slot of GUARD_SLOTS) {
			const { at, post } = this.placeOf(family, slot);
			this.crew.station(crewId(family.id, slot), at, post, false);
		}
		this.clearPassing(family);
	}

	public clearPassing(family: Family): void {
		if (family.gone) return;
		for (const name of PASSING) family.player.SetAttribute(name, undefined);
	}

	// ── The back room ──────────────────────────────────────────────────────

	/** Do what the Boss asked. Returns why not, or undefined when it is done. */
	public manage(family: Family, request: unknown): string | undefined {
		if (!typeIs(request, "table")) return undefined;
		const { state, treasury } = family;
		const ask = request as Record<string, unknown>;
		const now = Workspace.GetServerTimeNow();
		const pay = (cost: { cash: number; crates: number }) => treasury.spend(cost);
		const { kind, id } = ask;
		expire(state, now);

		let refusal: string | undefined;
		if (kind === "weapon" && isWhole(id)) this.changeWeapon(family, id);
		else if (kind === "perk" && isWhole(id) && typeIs(ask.perk, "string")) {
			refusal = choosePerk(state, id, ask.perk);
			if (refusal === undefined) this.updateStats(family);
		} else if (kind === "seen") {
			state.unread = 0;
			state.raid.offlineSpent = false;
		} else if (kind === "revive" && isWhole(id) && family.activity !== "settling") {
			refusal = revive(state, id, pay, now);
			// Six hours are ticking somewhere: never leave this to the next autosave.
			if (refusal === undefined) family.save.saveNow();
		} else if (kind === "plan") {
			const plan = parsePlan(ask.plan);
			if (plan === undefined) return undefined;
			if (ask.publish === true && family.activity === undefined) refusal = this.publishPlan(family, plan);
			else state.draft = plan;
		} else if (family.activity !== undefined) return "Not while you're busy";
		else if (kind === "hire" && isWhole(ask.index)) refusal = hire(state, ask.index, pay, now);
		else if (kind === "assign" && isWhole(id) && typeIs(ask.to, "string")) {
			const to = ask.to as Assignment;
			if (to !== "reserve" && LIMITS[to] === undefined) return undefined;
			refusal = assign(state, id, to);
		} else if (kind === "invest" && isWhole(id)) refusal = invest(state, id, pay);
		else if (kind === "retire" && isWhole(id)) refusal = retire(state, id, now);
		else if (kind === "shortcut" && TEST_ROUND && typeIs(ask.what, "string")) {
			if (SHORTCUTS[ask.what as Shortcut] === undefined) return undefined;
			useShortcut(state, ask.what as Shortcut, now);
			this.showDistrict(family);
		} else if (kind === "treat" && isWhole(id)) refusal = treat(state, id);
		else if (kind === "radio" && isWhole(id)) this.giveRadio(state, id);
		else if ((kind === "vault" || kind === "show") && typeIs(ask.jewel, "string")) {
			const { jewel } = ask;
			if (state.jewelry.every((each) => each.id !== jewel)) return undefined;
			if (kind === "show") state.shown = jewel;
			// Pressing the vaulted piece again takes it out.
			else state.vaulted = state.vaulted === jewel ? undefined : jewel;
		} else if (kind === "build" && typeIs(ask.what, "string")) {
			const what = ask.what as Building;
			if (what !== "pool hall" && BUILDINGS[what] === undefined) return undefined;
			refusal = build(state, what, pay);
			if (refusal === undefined) this.showDistrict(family);
		} else return undefined;
		this.syncCrew(family);
		this.updateStats(family);
		this.publish(family);
		return refusal;
	}

	/** Make this the plan that defends the block, if everything can still be reached. */
	private publishPlan(family: Family, plan: DefensePlan): string | undefined {
		const problem = planProblem(plan);
		if (problem !== undefined) return problem;
		const { state } = family;
		state.defense = plan;
		state.draft = undefined;
		state.plansPublished += 1;
		state.rebuilt = state.rebuilt || state.reports.some((report) => report.role === "defender" && !report.won);
		this.showDistrict(family);
		family.save.saveNow();
		return undefined;
	}

	private giveRadio(state: FamilyState, id: number): void {
		const recruit = findRecruit(state, id);
		if (recruit?.assignment === "guard") state.radioHome = state.radioHome === id ? undefined : id;
		else if (recruit?.assignment === "field") state.radioField = state.radioField === id ? undefined : id;
	}

	private changeWeapon(family: Family, recruitId: number): void {
		const recruit = findRecruit(family.state, recruitId);
		if (recruit === undefined || recruit.fellAt !== undefined) return;
		// Fights in progress keep the weapons they started with.
		if (family.activity !== undefined) return;
		recruit.weapon = nextWeapon(recruit.weapon);
		for (const [slot, id] of family.seats) {
			if (id === recruitId) this.fighters.setWeapon(crewId(family.id, slot), recruit.weapon);
		}
	}

	/** The HUD's weapon buttons: 0 for the Boss, or a slot on the street. Allowed until the fighting starts. */
	public cycleWeapon(family: Family, slot: number): void {
		const recruitId = family.seats.get(slot);
		const recruit = recruitId !== undefined ? findRecruit(family.state, recruitId) : undefined;
		if (slot === 0) {
			family.state.bossWeapon = nextWeapon(family.state.bossWeapon);
			this.fighters.setWeapon(bossId(family.id), family.state.bossWeapon);
		} else if (recruit !== undefined) {
			recruit.weapon = nextWeapon(recruit.weapon);
			this.fighters.setWeapon(crewId(family.id, slot), recruit.weapon);
			this.publish(family);
		}
	}

	/** Promotions and perks take effect on whoever is already out on the street. */
	public updateStats(family: Family): void {
		for (const [slot, id] of family.seats) {
			const body = this.fighters.get(crewId(family.id, slot));
			const recruit = findRecruit(family.state, id);
			if (body !== undefined && recruit !== undefined)
				body.stats = statsOf(recruit, gearOf(family.state, recruit));
		}
	}

	/** Only rebuilt when somebody falls, returns or is laid to rest. */
	private showGraves(family: Family): void {
		const { graves, recruits } = family.state;
		const fallen = recruits.filter((each) => each.fellAt !== undefined);
		const key = `${graves.size()}:${fallen.map((each) => tostring(each.id)).join(",")}`;
		if (this.gravesShown.get(family.id) === key) return;
		this.gravesShown.set(family.id, key);
		this.districts.showGraves(family.home, graves, fallen);
	}

	public showDistrict(family: Family): void {
		const { built, seatsBought, defense } = family.state;
		this.districts.show(family.home, { built, floors: seatsBought, plan: usablePlan(family.state, defense) });
	}

	/** Tell the Boss's own screens how the family stands. */
	public publish(family: Family): void {
		if (family.gone) return;
		this.onChanged(family);
		this.showGraves(family);
		const { cash, crates } = family.treasury.total();
		family.player.SetAttribute(PlayerAttribute.Cash, cash);
		family.player.SetAttribute(PlayerAttribute.Crates, crates);
		const view: FamilyView = {
			state: {
				...family.state,
				paid: [],
				raid: { ...newRecord(), paidJobs: family.record.paidJobs, revengeOn: family.record.revengeOn },
				pendingRaid: undefined,
				pendingRescue: undefined,
			},
			spendable: family.treasury.spendable(),
			busy: family.activity !== undefined,
			saved: savesAreReal(),
		};
		this.remotes.get(RemoteName.Family)!.FireClient(family.player, view);
	}

	/** Lay to rest anyone whose six hours have run out while the Boss is here. */
	public step(): void {
		const now = Workspace.GetServerTimeNow();
		for (const [, family] of this.families) {
			if (family.activity !== undefined || expire(family.state, now).size() === 0) continue;
			this.syncCrew(family);
			this.publish(family);
			this.remotes.get(RemoteName.Notice)!.FireClient(family.player, "Their six hours have run out");
			family.save.saveNow();
		}
	}

	/** Take a family off the board and close its save. */
	public disband(family: Family): void {
		for (const [slot] of SLOTS) this.crew.dismiss(crewId(family.id, slot));
		this.fighters.remove(bossId(family.id));
		this.families.delete(family.id);
		this.gravesShown.delete(family.id);
		this.districts.release(family.home);
		family.save.close();
	}
}
