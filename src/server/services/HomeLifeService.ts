/**
 * Life at the pool hall between jobs. Everyone who is off duty has somewhere
 * to be, and anyone can be talked to. None of it pays, and none of it waits.
 */

import { bossId, crewId } from "server/services/CrewService";
import { Family, FamilyService } from "server/services/FamilyService";
import { Body, FighterService } from "server/services/FighterService";
import { Chore, HandsService } from "server/services/HandsService";
import { SEATED } from "server/jobs/tuesday/poses";
import { strike } from "server/world/StripDisplay";
import { createCrewModel } from "server/world/CrewModels";
import { distance } from "shared/carry/carryRules";
import { visibleScars } from "shared/family/people/history";
import { findRecruit } from "shared/family/familyRules";
import { Recruit } from "shared/family/familyTypes";
import { farewellFor, finishFarewell, waitingFarewell } from "shared/family/home/farewell";
import { Activity, Prop, whoIsAbout } from "shared/family/home/spots";
import { answerTo, Conversation, talkTo } from "shared/family/home/talk";
import { dressBody } from "shared/family/wardrobe/dress";
import { PARTS } from "shared/family/wardrobe/outfit";
import { RemoteName } from "shared/remotes";
import { Rng } from "shared/rng";
import { homeSite, SITES } from "shared/world/sites";
import { toWorld } from "shared/world/worldMap";

const Workspace = game.GetService("Workspace");
const REACH = 7;
/** Let them look round first. */
const FAREWELL_AFTER = 3;
const NAME_DISTANCE = 40;
/** The free animation every Roblox character breathes with. */
const IDLE = "rbxassetid://507766388";
const STANDING_HEIGHT = 3;
const SEATED_HEIGHT = 2.75;

interface Resident {
	readonly model: Model;
	readonly at: Activity;
}

interface Household {
	key: string;
	folder: Folder;
	readonly residents: Map<number, Resident>;
}

function giveProp(model: Model, prop: Prop): void {
	const hand = model.FindFirstChild("RightHand") as BasePart | undefined;
	if (hand === undefined || prop === "none") return;
	const sizes: Record<Exclude<Prop, "none">, readonly [Vector3, Vector3, Color3]> = {
		cue: [new Vector3(0.16, 5.4, 0.16), new Vector3(0, 1.2, -0.3), Color3.fromRGB(196, 160, 104)],
		paper: [new Vector3(1.5, 0.06, 1.1), new Vector3(-0.5, -0.1, -0.8), Color3.fromRGB(226, 222, 210)],
		cup: [new Vector3(0.36, 0.46, 0.36), new Vector3(0, -0.1, -0.5), Color3.fromRGB(236, 230, 218)],
		pad: [new Vector3(0.9, 0.9, 0.3), new Vector3(0, -0.2, -0.5), Color3.fromRGB(146, 40, 48)],
	};
	const [size, offset, color] = sizes[prop];
	const part = new Instance("Part");
	part.Name = "Prop";
	part.Size = size;
	part.Color = color;
	part.Material = Enum.Material.SmoothPlastic;
	part.CanCollide = false;
	part.CanQuery = false;
	part.CanTouch = false;
	part.Massless = true;
	part.CFrame = hand.CFrame.mul(new CFrame(offset));
	const weld = new Instance("WeldConstraint");
	weld.Part0 = hand;
	weld.Part1 = part;
	weld.Parent = part;
	part.Parent = model;
}

export class HomeLifeService {
	private readonly homes = new Map<Family, Household>();
	private readonly rng = new Rng(os.time() + 5);
	private readonly mourning = new Set<Family>();

	constructor(
		private readonly fighters: FighterService,
		private readonly families: FamilyService,
		private readonly remotes: Map<RemoteName, RemoteEvent>,
		hands: HandsService,
	) {
		hands.offer((body) => this.choreFor(body));
	}

	/** Put everyone who is off duty where they belong, or clear the room when the family is out. */
	public refresh(family: Family): void {
		const about = family.where === "home" && !family.gone && family.activity === undefined;
		if (!about) {
			this.close(family);
			return;
		}
		this.sayGoodbye(family);
		const people = whoIsAbout(family.state);
		const key = people
			.map(
				({ recruit, at }) =>
					`${recruit.id}@${at.id}:${PARTS.map((part) => recruit.wardrobe.home[part]).join(",")}`,
			)
			.join("|");
		if (this.homes.get(family)?.key === key) return;
		this.close(family);
		const folder = new Instance("Folder");
		folder.Name = "Residents";
		const home: Household = { key, folder, residents: new Map<number, Resident>() };
		this.homes.set(family, home);
		folder.Parent = Workspace;
		for (const { recruit, at } of people) task.spawn(() => this.settleIn(family, home, recruit, at));
	}

	/** On the first visit after someone is gone for good. */
	private sayGoodbye(family: Family): void {
		const grave = waitingFarewell(family.state);
		if (grave === undefined || this.mourning.has(family)) return;
		this.mourning.add(family);
		task.delay(FAREWELL_AFTER, () => {
			this.mourning.delete(family);
			if (family.gone || family.activity !== undefined || family.where !== "home") return;
			if (waitingFarewell(family.state) !== grave) return;
			const { name, line, answers, speaker } = farewellFor(family.state, grave);
			const talk: Conversation = { id: speaker ?? 0, name, line, answers, about: "farewell" };
			this.remotes.get(RemoteName.Talk)!.FireClient(family.player, talk);
		});
	}

	public close(family: Family): void {
		const home = this.homes.get(family);
		if (home === undefined) return;
		this.homes.delete(family);
		home.folder.Destroy();
	}

	/** Yields while the body loads. */
	private settleIn(family: Family, home: Household, recruit: Recruit, at: Activity): void {
		const dress = { outfit: recruit.wardrobe.home, complexion: recruit.complexion };
		const [ok, result] = pcall(() => createCrewModel(recruit.name.split(" ")[0], undefined, dress));
		if (!ok) {
			warn(`[Home] could not bring in ${recruit.name}: ${result}`);
			return;
		}
		const model = result as Model;
		// They may have been called away while the body was loading.
		if (this.homes.get(family) !== home) {
			model.Destroy();
			return;
		}
		const root = model.FindFirstChild("HumanoidRootPart") as BasePart | undefined;
		const humanoid = model.FindFirstChildOfClass("Humanoid");
		if (root === undefined || humanoid === undefined) return;
		for (const part of model.GetDescendants()) {
			if (!part.IsA("BasePart")) continue;
			part.CanCollide = false;
			part.CanTouch = false;
		}
		giveProp(model, at.prop);
		const spot = toWorld(SITES[homeSite(family.home)], at);
		const height = at.seated === true ? SEATED_HEIGHT : STANDING_HEIGHT;
		model.PivotTo(new CFrame(spot.x, height, spot.z).mul(CFrame.Angles(0, math.rad(-at.facing), 0)));
		root.Anchored = true;
		if (at.seated === true) {
			// Held in place by hand: the sitting animation expects a real seat.
			for (const part of model.GetDescendants()) if (part.IsA("BasePart")) part.Anchored = true;
			strike(model, SEATED);
			dressBody(model, recruit.wardrobe.home, recruit.complexion, undefined, visibleScars(recruit));
			model.FindFirstChild("Prop")?.Destroy();
			giveProp(model, at.prop);
		}
		humanoid.EvaluateStateMachine = false;
		humanoid.HealthDisplayType = Enum.HumanoidHealthDisplayType.AlwaysOff;
		humanoid.NameDisplayDistance = NAME_DISTANCE;
		model.Parent = home.folder;
		home.residents.set(recruit.id, { model, at });
		if (at.seated === true) return;
		const animation = new Instance("Animation");
		animation.AnimationId = IDLE;
		const animator = humanoid.FindFirstChildOfClass("Animator") ?? new Instance("Animator");
		animator.Parent = humanoid;
		const [loaded, track] = pcall(() => animator.LoadAnimation(animation));
		if (loaded) {
			const playing = track as AnimationTrack;
			playing.Looped = true;
			playing.Play();
			// Nobody breathes in step.
			playing.AdjustSpeed(0.85 + this.rng.nextNumber() * 0.3);
		}
	}

	// ── Talking ────────────────────────────────────────────────────────────

	private choreFor(body: Body): Chore | undefined {
		const family = this.families.get(body.setup.owner);
		if (family === undefined || family.activity !== undefined || family.where !== "home") return undefined;
		if (body.setup.id !== bossId(family.id)) return undefined;
		const near = this.nearest(family, body);
		if (near === undefined) return undefined;
		return {
			key: `talk ${near.id}`,
			label: `Talk to ${near.name.split(" ")[0]}`,
			seconds: 0,
			done: () => this.talk(family, near.id),
		};
	}

	private nearest(family: Family, body: Body): Recruit | undefined {
		const here = this.fighters.pointOf(body);
		let best: Recruit | undefined;
		let gap = REACH;
		const look = (id: number, at: { readonly x: number; readonly z: number }) => {
			const far = distance(here, at);
			if (far >= gap) return;
			best = findRecruit(family.state, id);
			gap = far;
		};
		for (const [id, { at }] of this.homes.get(family)?.residents ?? new Map<number, Resident>()) {
			look(id, toWorld(SITES[homeSite(family.home)], at));
		}
		for (const [slot, id] of family.seats) {
			const other = this.fighters.get(crewId(family.id, slot));
			if (other !== undefined && other.site === body.site) look(id, this.fighters.pointOf(other));
		}
		return best;
	}

	public talk(family: Family, id: number): void {
		const recruit = findRecruit(family.state, id);
		if (recruit === undefined || family.gone) return;
		const said = talkTo(family.state, recruit, this.rng);
		if (said === undefined) return;
		if (said.answers.size() > 0) this.remotes.get(RemoteName.Talk)!.FireClient(family.player, said);
		else this.say(family, said.name, said.line);
	}

	/** Say it back to them. Whatever is decided is kept once, and pays the same as any other answer. */
	public answer(family: Family, id: number, about: Conversation["about"], choice: number): void {
		const now = Workspace.GetServerTimeNow();
		const recruit = findRecruit(family.state, id);
		if (about === "farewell") {
			const grave = waitingFarewell(family.state);
			if (grave !== undefined) this.say(family, recruit?.name ?? "You", finishFarewell(family.state, grave, now));
		} else {
			const reply = recruit !== undefined ? answerTo(family.state, recruit, about, choice, now) : undefined;
			if (recruit === undefined || reply === undefined) return;
			this.say(family, recruit.name, reply);
		}
		this.families.showDistrict(family);
		this.families.publish(family);
	}

	private say(family: Family, who: string, line: string): void {
		this.remotes.get(RemoteName.Caption)!.FireClient(family.player, who, line);
	}
}
