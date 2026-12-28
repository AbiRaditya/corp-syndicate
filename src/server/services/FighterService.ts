/** Everyone who can fight: their body in the world and the record clients read. */

import { BOSS_GROUP, CARRIED_GROUP, CREW_GROUP, putInGroup, showWeapon } from "server/world/CrewModels";
import { Point } from "shared/carry/carryRules";
import { createFighter, equip, Fighter, isUp, recover } from "shared/combat/combatRules";
import { WeaponId } from "shared/combat/weapons";
import { CARRY_SPEED, MAX_HEALTH, SPRINT_SPEED, WALK_SPEED } from "shared/config/balance";
import { FIGHTER_BODY, FighterAttribute, FIGHTERS_FOLDER } from "shared/tags";

const Players = game.GetService("Players");
const ReplicatedStorage = game.GetService("ReplicatedStorage");
const JUMP_HEIGHT = 7.2;

export interface FighterSetup {
	readonly id: string;
	readonly name: string;
	readonly team: string;
	readonly district: number;
	readonly weapon: WeaponId;
	/** UserId of the Boss they work for, or 0 for a rival. */
	readonly owner: number;
	readonly slot: number;
	readonly isPlayer: boolean;
}

export interface Body {
	readonly setup: FighterSetup;
	readonly fighter: Fighter;
	readonly record: Configuration;
	model: Model;
	root: BasePart;
	humanoid: Humanoid;
	/** Crew only: the speed their current errand needs. */
	pace: number;
}

/** Name and health over someone's head. Your own is already on your screen. */
function buildPlate(name: string, rival: boolean, head: Instance, hideFrom: Player | undefined): void {
	const gui = new Instance("BillboardGui");
	gui.Name = "Plate";
	gui.PlayerToHideFrom = hideFrom;
	gui.Size = UDim2.fromOffset(84, 22);
	gui.StudsOffset = new Vector3(0, 1.9, 0);
	gui.MaxDistance = 120;
	const label = new Instance("TextLabel");
	label.Size = UDim2.fromScale(1, 0.62);
	label.BackgroundTransparency = 1;
	label.Font = Enum.Font.GothamBold;
	label.TextScaled = true;
	label.TextStrokeTransparency = 0.4;
	label.TextColor3 = rival ? Color3.fromRGB(255, 120, 110) : Color3.fromRGB(255, 240, 214);
	label.Text = name;
	label.Parent = gui;
	const back = new Instance("Frame");
	back.Position = UDim2.fromScale(0, 0.68);
	back.Size = UDim2.fromScale(1, 0.24);
	back.BackgroundColor3 = Color3.fromRGB(28, 26, 28);
	back.BorderSizePixel = 0;
	back.Parent = gui;
	const bar = new Instance("Frame");
	bar.Name = "Bar";
	bar.Size = UDim2.fromScale(1, 1);
	bar.BorderSizePixel = 0;
	bar.BackgroundColor3 = rival ? Color3.fromRGB(196, 62, 56) : Color3.fromRGB(110, 178, 104);
	bar.Parent = back;
	gui.Parent = head;
}

export class FighterService {
	private readonly bodies = new Map<string, Body>();
	private readonly folder: Folder;
	private readonly wantsSprint = new Set<string>();
	/** Set by CarryService, which knows whose hands are full. */
	public isHolding: (id: string) => boolean = () => false;

	constructor() {
		this.folder = new Instance("Folder");
		this.folder.Name = FIGHTERS_FOLDER;
		this.folder.Parent = ReplicatedStorage;
	}

	public add(setup: FighterSetup, model: Model): Body | undefined {
		const root = model.FindFirstChild("HumanoidRootPart") as BasePart | undefined;
		const humanoid = model.FindFirstChildOfClass("Humanoid");
		if (root === undefined || humanoid === undefined) return undefined;
		const existing = this.bodies.get(setup.id);
		if (existing !== undefined) {
			existing.model = model;
			existing.root = root;
			existing.humanoid = humanoid;
			(existing.record.FindFirstChild(FIGHTER_BODY) as ObjectValue).Value = model;
			this.dress(existing);
			return existing;
		}
		const record = new Instance("Configuration");
		record.Name = setup.id;
		record.SetAttribute(FighterAttribute.Owner, setup.owner);
		record.SetAttribute(FighterAttribute.Slot, setup.slot);
		record.SetAttribute(FighterAttribute.Name, setup.name);
		record.SetAttribute(FighterAttribute.Team, setup.team);
		record.SetAttribute(FighterAttribute.Holding, "");
		record.SetAttribute(FighterAttribute.Status, "");
		record.SetAttribute(FighterAttribute.Problem, "");
		const pointer = new Instance("ObjectValue");
		pointer.Name = FIGHTER_BODY;
		pointer.Value = model;
		pointer.Parent = record;
		const fighter = createFighter(setup.id, setup.name, setup.team, setup.district, setup.weapon);
		const body: Body = { setup, fighter, record, model, root, humanoid, pace: WALK_SPEED };
		this.bodies.set(setup.id, body);
		this.dress(body);
		record.Parent = this.folder;
		return body;
	}

	public remove(id: string): void {
		const body = this.bodies.get(id);
		if (body === undefined) return;
		this.bodies.delete(id);
		this.wantsSprint.delete(id);
		body.record.Destroy();
		if (!body.setup.isPlayer) body.model.Destroy();
	}

	public get(id: string): Body | undefined {
		return this.bodies.get(id);
	}

	public inDistrict(district: number): Array<Body> {
		const out = new Array<Body>();
		for (const [, body] of this.bodies) if (body.setup.district === district) out.push(body);
		return out;
	}

	public models(): Array<Instance> {
		const out = new Array<Instance>();
		for (const [, body] of this.bodies) out.push(body.model);
		return out;
	}

	/** Which fighter a part belongs to, looking through hats and hair. */
	public fromPart(part: Instance): Body | undefined {
		for (const [, body] of this.bodies) if (part.IsDescendantOf(body.model)) return body;
		return undefined;
	}

	public pointOf(body: Body): Point {
		return { x: body.root.Position.X, z: body.root.Position.Z };
	}

	public setSprint(id: string, wants: boolean): void {
		if (wants) this.wantsSprint.add(id);
		else this.wantsSprint.delete(id);
		this.refresh(id);
	}

	public setWeapon(id: string, weapon: WeaponId): void {
		const body = this.bodies.get(id);
		if (body === undefined) return;
		equip(body.fighter, weapon);
		this.refresh(id);
	}

	/** Copy the rules' state onto the body and the record. */
	public refresh(id: string): void {
		const body = this.bodies.get(id);
		if (body === undefined) return;
		const { fighter, humanoid, record } = body;
		const up = isUp(fighter);
		const holding = this.isHolding(id);
		record.SetAttribute(FighterAttribute.Health, fighter.health);
		record.SetAttribute(FighterAttribute.Weapon, fighter.weapon);
		record.SetAttribute(FighterAttribute.Ammo, fighter.ammo);
		record.SetAttribute(FighterAttribute.Reloading, fighter.reloadEndsAt !== undefined);
		record.SetAttribute(FighterAttribute.Down, fighter.downSince !== undefined);
		record.SetAttribute(FighterAttribute.SittingOut, fighter.sittingOut);
		const bar = body.model.FindFirstChild("Bar", true) as Frame | undefined;
		if (bar !== undefined) bar.Size = UDim2.fromScale(fighter.health / MAX_HEALTH, 1);

		if (!up || os.clock() < fighter.staggeredUntil) humanoid.WalkSpeed = 0;
		else if (holding) humanoid.WalkSpeed = CARRY_SPEED;
		else if (!body.setup.isPlayer) humanoid.WalkSpeed = body.pace;
		else humanoid.WalkSpeed = this.wantsSprint.has(id) ? SPRINT_SPEED : WALK_SPEED;
		humanoid.JumpHeight = up ? JUMP_HEIGHT : 0;
		if (humanoid.Sit === up) humanoid.Sit = !up;

		const armed = up && !holding;
		if (record.GetAttribute("Armed") !== `${armed}${fighter.weapon}`) {
			record.SetAttribute("Armed", `${armed}${fighter.weapon}`);
			showWeapon(body.model, fighter.weapon, armed);
		}
	}

	public recover(id: string): void {
		const body = this.bodies.get(id);
		if (body === undefined) return;
		recover(body.fighter);
		this.refresh(id);
	}

	/** Attach someone to their carrier, or set them down where they are. */
	public hang(id: string, carrier: BasePart | undefined, at?: Point): void {
		const body = this.bodies.get(id);
		if (body === undefined) return;
		body.root.FindFirstChild("CarryWeld")?.Destroy();
		body.record.SetAttribute(FighterAttribute.Carried, carrier !== undefined);
		for (const part of body.model.GetDescendants()) {
			if (part.IsA("BasePart")) part.Massless = carrier !== undefined;
		}
		body.humanoid.PlatformStand = carrier !== undefined;
		if (carrier !== undefined) {
			putInGroup(body.model, CARRIED_GROUP);
			body.model.PivotTo(carrier.CFrame.mul(new CFrame(0, 1.6, 1.1)).mul(CFrame.Angles(math.rad(-70), 0, 0)));
			const weld = new Instance("WeldConstraint");
			weld.Name = "CarryWeld";
			weld.Part0 = carrier;
			weld.Part1 = body.root;
			weld.Parent = body.root;
			return;
		}
		putInGroup(body.model, body.setup.isPlayer ? BOSS_GROUP : CREW_GROUP);
		if (at !== undefined) body.model.PivotTo(new CFrame(at.x, 3.2, at.z));
	}

	private dress(body: Body): void {
		body.humanoid.DisplayDistanceType = Enum.HumanoidDisplayDistanceType.None;
		body.humanoid.BreakJointsOnDeath = false;
		const head = body.model.FindFirstChild("Head");
		const own = body.setup.isPlayer ? Players.GetPlayerByUserId(body.setup.owner) : undefined;
		if (head !== undefined) buildPlate(body.setup.name, body.setup.owner === 0, head, own);
		body.record.SetAttribute("Armed", "");
		this.refresh(body.setup.id);
	}
}
