/** Stand-in bodies and weapons, built from parts until there is real art. */

import { drawThing, gripOf } from "server/props/draw";
import { partsOf, wear } from "server/world/Kit";
import { isImprovised, WeaponId } from "shared/combat/weapons";
import { dressBody } from "shared/family/wardrobe/dress";
import { showKeepsake } from "shared/family/wardrobe/keepsakes";
import { Person } from "shared/family/wardrobe/finished";
import { FACES } from "shared/family/wardrobe/items";
import { drawOutfit } from "shared/family/wardrobe/outfit";
import { Rng } from "shared/rng";
import { PERSON_TAG } from "shared/tags";
import { HeldId } from "shared/props/held";
import { ModelId } from "shared/world/models";

const Players = game.GetService("Players");
const PhysicsService = game.GetService("PhysicsService");

export const CREW_GROUP = "Crew";
export const BOSS_GROUP = "Bosses";
/** Carried people touch nothing, or they would wedge their carrier in doorways. */
export const CARRIED_GROUP = "Carried";
/** People lying down rest on the ground, and everyone else can walk past. */
export const FALLEN_GROUP = "Fallen";

export function setupCollisionGroups(): void {
	for (const group of [CREW_GROUP, BOSS_GROUP, CARRIED_GROUP, FALLEN_GROUP]) {
		PhysicsService.RegisterCollisionGroup(group);
	}
	PhysicsService.CollisionGroupSetCollidable(CREW_GROUP, CREW_GROUP, false);
	PhysicsService.CollisionGroupSetCollidable(CREW_GROUP, BOSS_GROUP, false);
	// Bosses pass through each other, so a bystander cannot block a doorway during a raid.
	PhysicsService.CollisionGroupSetCollidable(BOSS_GROUP, BOSS_GROUP, false);
	for (const group of [CREW_GROUP, BOSS_GROUP, CARRIED_GROUP, "Default"]) {
		PhysicsService.CollisionGroupSetCollidable(CARRIED_GROUP, group, false);
	}
	for (const group of [CREW_GROUP, BOSS_GROUP, CARRIED_GROUP, FALLEN_GROUP]) {
		PhysicsService.CollisionGroupSetCollidable(FALLEN_GROUP, group, false);
	}
}

export function putInGroup(model: Model, group: string): void {
	for (const instance of model.GetDescendants()) if (instance.IsA("BasePart")) instance.CollisionGroup = group;
}

/** Somebody in particular. Without this, a stranger gets a face and clothes of their own, always the same for the same name. */
export interface Dress extends Person {
	/** Their past, for the one thing they always have on them. Strangers keep theirs to themselves. */
	readonly story?: string;
}

function strangerFrom(name: string): Dress {
	let seed = 7;
	for (const [code] of utf8.codes(name)) seed = (seed * 31 + code) % 1_000_003;
	const rng = new Rng(seed * 7919);
	const { id, ages } = FACES[rng.nextInteger(0, FACES.size() - 1)];
	const age = rng.nextInteger(ages[0], math.min(ages[1], 70));
	return { outfit: drawOutfit(age, rng, { face: id }), complexion: rng.nextInteger(0, 7), face: id };
}

/** The same stranger with nothing on their head or chest, for parts that bring their own hat. */
export function plainStranger(name: string): Dress {
	const stranger = strangerFrom(name);
	const { outfit } = stranger;
	return { ...stranger, outfit: { ...outfit, hat: "none", neck: "none", glasses: "none", jacket: "work" } };
}

/** Yields while Roblox builds the character. With a jacket color, that is what they wear, whoever they are. */
export function createCrewModel(name: string, jacket: Color3 | undefined, dress = strangerFrom(name)): Model {
	const model = Players.CreateHumanoidModelFromDescription(
		new Instance("HumanoidDescription"),
		Enum.HumanoidRigType.R15,
	);
	model.Name = name;
	dressBody(model, dress, jacket);
	if (dress.story !== undefined) showKeepsake(model, dress.story);
	putInGroup(model, CREW_GROUP);
	model.AddTag(PERSON_TAG);
	return model;
}

const STEEL = Color3.fromRGB(70, 72, 78);
const WOOD = Color3.fromRGB(150, 104, 60);
const BRASS = Color3.fromRGB(185, 137, 72);

/** [size, offset from the grip, colour]. Barrels point along -Z, bats along +Y. */
type Piece = readonly [Vector3, Vector3, Color3];
const PIECES: Record<Exclude<WeaponId, HeldId>, ReadonlyArray<Piece>> = {
	fists: [],
	knuckles: [[new Vector3(0.9, 0.3, 0.2), new Vector3(0, 0, -0.45), BRASS]],
	revolver: [
		[new Vector3(0.3, 0.7, 0.35), new Vector3(0, 0, 0), WOOD],
		[new Vector3(0.28, 0.34, 1.1), new Vector3(0, 0.42, -0.35), STEEL],
	],
	sawnoff: [
		[new Vector3(0.3, 0.5, 0.7), new Vector3(0, 0, 0.2), WOOD],
		[new Vector3(0.34, 0.35, 1.5), new Vector3(0, 0.15, -0.8), STEEL],
	],
	pistol: [
		[new Vector3(0.25, 0.7, 0.35), new Vector3(0, 0, 0), STEEL],
		[new Vector3(0.25, 0.3, 1.3), new Vector3(0, 0.4, -0.4), STEEL],
	],
	shotgun: [
		[new Vector3(0.3, 0.45, 1.4), new Vector3(0, 0, 0.5), WOOD],
		[new Vector3(0.3, 0.35, 2.6), new Vector3(0, 0.15, -1.2), STEEL],
	],
	bat: [[new Vector3(0.35, 3.4, 0.35), new Vector3(0, 1.3, 0), WOOD]],
	crowbar: [
		[new Vector3(0.22, 2.8, 0.22), new Vector3(0, 1.1, 0), Color3.fromRGB(150, 40, 40)],
		[new Vector3(0.22, 0.22, 0.7), new Vector3(0, 2.45, -0.3), Color3.fromRGB(150, 40, 40)],
	],
};

/** [model, size, offset from the grip], for weapons that have a finished one. */
const LOOKS: Partial<Record<WeaponId, readonly [ModelId, Vector3, Vector3]>> = {
	knuckles: ["weapon/knuckles", new Vector3(0.94, 0.3, 0.7), new Vector3(0, 0, 0.32)],
	bat: ["weapon/bat", new Vector3(0.6, 3.3, 0.62), new Vector3(0, 1.05, 0)],
	crowbar: ["weapon/crowbar", new Vector3(0.24, 2.88, 0.77), new Vector3(0, 0.94, 0.125)],
	revolver: ["weapon/revolver", new Vector3(0.38, 1.09, 1.35), new Vector3(0, 0.115, -0.365)],
	pistol: ["weapon/pistol", new Vector3(0.4, 1.09, 1.57), new Vector3(0, 0.005, -0.365)],
	sawnoff: ["weapon/sawnoff", new Vector3(0.34, 1, 2.3), new Vector3(0, 0.06, -0.77)],
	shotgun: ["weapon/shotgun", new Vector3(0.34, 1.16, 4.3), new Vector3(0, 0, -0.97)],
};
/** Drawn facing whoever wears them. */
const KNUCKLES_TURN = CFrame.Angles(0, math.pi, 0);

/** Weld a weapon into the right hand, replacing whatever was there. Brass knuckles go on both. */
export function showWeapon(character: Model, weapon: WeaponId, visible: boolean): void {
	character.FindFirstChild("Weapon")?.Destroy();
	if (!visible || (!isImprovised(weapon) && PIECES[weapon].size() === 0)) return;
	const model = new Instance("Model");
	model.Name = "Weapon";
	holdIn(character, "Right", weapon, model);
	if (weapon === "knuckles") holdIn(character, "Left", weapon, model);
	model.Parent = character;
}

function holdIn(character: Model, side: "Left" | "Right", weapon: WeaponId, model: Model): void {
	const hand = character.FindFirstChild(`${side}Hand`) as BasePart | undefined;
	if (hand === undefined) return;
	const grip = hand.FindFirstChild(`${side}GripAttachment`) as Attachment | undefined;
	const held = hand.CFrame.mul(grip?.CFrame ?? CFrame.Angles(math.rad(-90), 0, 0));
	if (isImprovised(weapon)) {
		for (const part of drawThing(weapon, held.mul(gripOf(weapon)))) fix(part, hand, model);
		return;
	}
	const look = LOOKS[weapon];
	const at = look !== undefined && weapon === "knuckles" ? held.mul(KNUCKLES_TURN) : held;
	const made =
		look !== undefined
			? wear(look[0], look[1], hand, hand.CFrame.ToObjectSpace(at).mul(new CFrame(look[2])))
			: undefined;
	if (made !== undefined) for (const part of partsOf(made)) part.Parent = model;
	for (const [size, offset, color] of made === undefined ? PIECES[weapon] : []) {
		const part = new Instance("Part");
		part.Size = size;
		part.Color = color;
		part.Material = Enum.Material.SmoothPlastic;
		part.CanCollide = false;
		part.CanQuery = false;
		part.CanTouch = false;
		part.CFrame = at.mul(new CFrame(offset));
		fix(part, hand, model);
	}
}

function fix(part: BasePart, hand: BasePart, model: Model): void {
	part.Anchored = false;
	part.Massless = true;
	const weld = new Instance("WeldConstraint");
	weld.Part0 = hand;
	weld.Part1 = part;
	weld.Parent = part;
	part.Parent = model;
}
