/** Which finished garments an outfit is made of. */

import { Rgb } from "shared/family/style";
import { Garment, hasGarment, Tint, Wearing } from "shared/family/wardrobe/garments";
import { CLOTH, COMPLEXION_COLORS, HAIR_COLORS, JacketId } from "shared/family/wardrobe/items";
import { faceKind, Outfit, swatch } from "shared/family/wardrobe/outfit";

/** Somebody's looks: what is theirs for good, and what they have on. */
export interface Person {
	readonly outfit: Outfit;
	readonly complexion: number;
	/** Their face, by id. Strangers without one get the first. */
	readonly face?: string;
	/** Healed scars that show. */
	readonly marks?: number;
}

/** Jackets that come with a tie. With any other neckwear, or none, the tie stays in the drawer. */
const WITH_TIE: ReadonlyArray<JacketId> = ["suit", "double", "three piece", "waistcoat", "vest", "draped", "uniform"];
/** Cut from leather, knitted or woven, whatever pattern was chosen. */
const ALWAYS: Partial<Record<JacketId, string>> = {
	leather: "leather",
	polo: "knit",
	vest: "knit",
	cardigan: "knit",
	bowling: "cotton",
	"work shirt": "cotton",
	boiler: "cotton",
	apron: "cotton",
	none: "cotton",
};
const SUITS: ReadonlyArray<JacketId> = ["suit", "double", "three piece", "draped"];

function toColor([r, g, b]: Rgb): Color3 {
	return Color3.fromRGB(r, g, b);
}
const cloth = (id: string) => toColor(swatch(CLOTH, id).color);

/** Whether the finished wardrobe is there at all. */
export function hasWardrobe(): boolean {
	return hasGarment("body/hands") && hasGarment("coat/double");
}

/** Models that are called something else than the choice they belong to. */
const CALLED: Record<string, string> = {
	"coat/draped": "coat/greatcoat",
	"legs/turn-ups": "legs/turnups",
	"feet/two-tone": "feet/two tone",
	"hat/flat cap": "hat/newsboy",
	"beard/mustache": "beard/walrus",
	"extra/pearls": "extra/earrings",
	"extra/gold": "extra/earrings",
};
/** The model for this choice, or the nearest one that is there. */
function pick(...names: ReadonlyArray<string>): string | undefined {
	return names.map((name) => CALLED[name] ?? name).find((name) => hasGarment(name));
}

/** `bare` leaves out everything above the neck, for a Boss who brings their own head. */
export function wearing({ outfit, complexion, face }: Person, bare = false): Wearing {
	const { jacket, hat, hair, legs, pattern } = outfit;
	const kind = faceKind(face);
	const garments = new Array<Garment>();
	const add = (name: string | undefined, surfaces?: Garment["surfaces"], colors?: Garment["colors"]) => {
		if (name !== undefined) garments.push({ model: name, surfaces, colors });
	};
	const woven = ALWAYS[jacket] ?? (pattern === "plain" ? "wool" : pattern);
	const tie = WITH_TIE.includes(jacket) && outfit.neck === "tie";
	garments.push({
		model: pick(`coat/${jacket}`, jacket === "none" ? "coat/suspenders" : "coat/suit", "coat/double")!,
		surfaces: { cloth: woven },
		without: tie ? undefined : ["neck"],
	});
	const matching = SUITS.includes(jacket) && outfit.trousersColor === outfit.jacketColor;
	add(pick(`legs/${legs}`, "legs/trousers"), matching ? { trousers: woven } : undefined);
	add(pick(`feet/${outfit.shoes}`, "feet/oxfords"));
	// Gloves are cut from the same leather as the shoes.
	if (outfit.hands === "gloves" || outfit.hands === "work gloves")
		add(pick(`hand/${outfit.hands}`, "body/hands"), undefined, { band: cloth(outfit.shoesColor) });
	else add("body/hands");
	if (outfit.hands === "ring") add(pick("hand/ring"));
	if (outfit.neck !== "none" && !tie) add(pick(`neck/${outfit.neck}`));
	if (outfit.lapel !== "none") add(pick(`lapel/${outfit.lapel}`));
	if (outfit.wrist !== "none") add(pick(`hand/${outfit.wrist}`));
	if (!bare) {
		add(pick(`head/${kind.head}`, "head/broad"));
		add(pick(`face/${kind.id}`));
		if (hair !== "bald")
			add(hat === "none" ? pick(`hair/${hair}`, "hair/swept") : pick(`hair/${hair} under`, "hair/swept under"));
		if (outfit.beard !== "none" && outfit.beard !== "stubble") add(pick(`beard/${outfit.beard}`));
		if (outfit.ears !== "none") add(pick(`extra/${outfit.ears}`));
		if (outfit.glasses !== "none") add(pick(`extra/glasses ${outfit.glasses}`));
	}
	// A newsboy cap is cut from tweed.
	if (hat !== "none") add(pick(`hat/${hat}`), hat === "flat cap" ? { hat: "herring" } : undefined);
	const colors: Partial<Record<Tint, Color3>> = {
		cloth: cloth(outfit.jacketColor),
		shirt: cloth(outfit.shirtColor),
		trousers: cloth(outfit.trousersColor),
		shoes: cloth(outfit.shoesColor),
		hat: cloth(outfit.hatColor),
		band: cloth(outfit.bandColor),
		neck: cloth(outfit.neckColor),
		hair: toColor(swatch(HAIR_COLORS, outfit.hairColor).color),
		skin: toColor(COMPLEXION_COLORS[complexion % COMPLEXION_COLORS.size()]),
	};
	return { garments, colors, face: kind.id };
}
