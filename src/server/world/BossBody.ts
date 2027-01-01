/**
 * The Boss is a player, and brings their own head, hair and skin. Below the
 * neck they get the same body as everybody else, so that the same clothes fit
 * and nobody is easier or harder to hit than another.
 */

import { Rgb } from "shared/family/style";
import { Person, hasWardrobe, wearing } from "shared/family/wardrobe/finished";
import { hang, LAYER } from "shared/family/wardrobe/garments";
import { Outfit } from "shared/family/wardrobe/outfit";

/** What may stay on somebody's head. Wings, swords and capes stay at home. */
const KEPT: ReadonlyArray<Enum.AccessoryType> = [
	Enum.AccessoryType.Hair,
	Enum.AccessoryType.Face,
	Enum.AccessoryType.Eyebrow,
	Enum.AccessoryType.Eyelash,
];
const LIMBS = ["Torso", "LeftArm", "RightArm", "LeftLeg", "RightLeg"] as const;
const PRINTS = ["Shirt", "Pants", "GraphicTShirt"] as const;

/** Yields for a moment. Does nothing when the clothes that go with this body are not there. */
export function giveStandardBody(character: Model): void {
	const humanoid = character.FindFirstChildOfClass("Humanoid");
	if (humanoid === undefined || !hasWardrobe()) return;
	const [ok, problem] = pcall(() => {
		const look = humanoid.GetAppliedDescription();
		for (const limb of [...LIMBS, ...PRINTS]) look[limb] = 0;
		look.BodyTypeScale = 0;
		look.ProportionScale = 0;
		for (const scale of ["HeadScale", "HeightScale", "WidthScale", "DepthScale"] as const) look[scale] = 1;
		look.SetAccessories(
			look.GetAccessories(true).filter(({ AccessoryType }) => KEPT.includes(AccessoryType)),
			true,
		);
		humanoid.ApplyDescriptionAsync(look);
	});
	if (!ok) warn(`[Boss] kept their own body: ${problem}`);
}

/** Put this on the Boss. A suit that was bought gives its color to whatever suit they wear. */
export function dressBoss(character: Model, outfit: Outfit, suit?: Rgb): void {
	if (!hasWardrobe()) return;
	character.FindFirstChild(LAYER)?.Destroy();
	const person: Person = { outfit, complexion: 0 };
	const wears = wearing(person, true);
	const head = character.FindFirstChild("Head") as BasePart | undefined;
	const bought = suit !== undefined ? Color3.fromRGB(...suit) : undefined;
	const layer = new Instance("Folder");
	layer.Name = LAYER;
	hang(
		character,
		layer,
		{
			...wears,
			colors: {
				...wears.colors,
				skin: head?.Color ?? wears.colors.skin,
				cloth: bought ?? wears.colors.cloth,
				trousers: bought ?? wears.colors.trousers,
			},
		},
		["Head"],
	);
	layer.Parent = character;
}
