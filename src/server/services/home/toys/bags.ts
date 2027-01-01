/**
 * The corner of the yard where people hit things. A Boss puts on gloves and
 * then really fights, by the same rules as anywhere, in a fight with nobody
 * else in it. What the bags do is up to each screen.
 */

import { Ground, Play } from "server/services/home/ToyBox";
import { Body } from "server/services/FighterService";
import { wear } from "server/world/Kit";
import { V3 } from "server/world/Workbench";
import { distance } from "shared/carry/carryRules";
import { chainStep } from "shared/combat/melee";
import { isBareHanded, Strike } from "shared/combat/weapons";
import { BagPlace, BAGS, landsOnBag, meetsBag } from "shared/family/home/bags";
import { BAG_TAG } from "shared/tags";
import { UNTIL_THEY_LEAVE } from "shared/family/home/toys";

const { Fabric, Metal, Wood } = Enum.Material;
const rgb = Color3.fromRGB;
const LEATHER = rgb(112, 52, 40);
const WORN = rgb(92, 42, 34);
const TAPE = rgb(138, 130, 110);
const IRON = rgb(54, 52, 54);
const CHAIN = rgb(74, 72, 70);
const OAK = rgb(120, 82, 52);
const GLOVE = rgb(104, 28, 26);
const LAMP = rgb(255, 196, 128);
/** Farther away than this they have had enough. */
const WALKS_OFF = 9;
const GLOVES = "Gloves";
/** One hit after another, for somebody of the family. */
const BEATS = { heavy: [0.2, 0.62, 1.3, 1.72, 2.4, 2.82, 3.5, 3.92], speed: 0.22 } as const;

/** Everything that swings is one model, and turns about its hook. */
function hang({ make }: Ground, { drop, height, hook, id }: BagPlace): void {
	const { x, z } = hook;
	const model = make.group(id === "heavy" ? "HeavyBag" : "SpeedBag");
	const pin = make.block([0.2, 0.2, 0.2], [x, height, z], IRON, Metal, undefined, model);
	pin.Name = "Hook";
	const middle = height - drop;
	const heavy = id === "heavy";
	const size: V3 = heavy ? [1.65, 7, 1.65] : [0.9, 1.5, 0.9];
	// Both hang by the very top of them.
	const finished = make.model(
		heavy ? "yard/heavy bag" : "yard/speed bag",
		size,
		[x, height - size[1] / 2, z],
		[0, 0, 0],
		model,
	);
	if (finished !== undefined) pin.Transparency = 1;
	else if (heavy) {
		make.tube(4, 1.6, [x, middle, z], LEATHER, Fabric, [0, 0, 90], model).CastShadow = true;
		for (const y of [-1.7, 1.5]) make.tube(0.3, 1.66, [x, middle + y, z], WORN, Fabric, [0, 0, 90], model);
		// Somebody has mended it more than once.
		make.tube(0.5, 1.64, [x, middle + 0.2, z], TAPE, Fabric, [0, 0, 90], model);
		for (const [dx, dz] of [
			[0.42, 0],
			[-0.21, 0.36],
			[-0.21, -0.36],
		] as const)
			make.block(
				[0.05, 1.3, 0.05],
				[x + dx * 0.8, middle + 2.6, z + dz * 0.8],
				CHAIN,
				Metal,
				[dz * 50, 0, -dx * 50],
				model,
			);
		make.block([0.08, 1.9, 0.08], [x, height - 0.95, z], CHAIN, Metal, undefined, model);
	} else {
		make.ball(0.86, [x, middle - 0.12, z], LEATHER, Fabric, model);
		make.ball(0.62, [x, middle + 0.24, z], WORN, Fabric, model);
		make.tube(0.5, 0.12, [x, height - 0.25, z], IRON, Metal, [0, 0, 90], model);
	}
	model.PrimaryPart = pin;
	// The pin is the middle of everything that turns.
	pin.PivotOffset = new CFrame();
	model.SetAttribute("Bag", id);
	model.SetAttribute("Drop", drop);
	model.AddTag(BAG_TAG);
}

function build(ground: Ground): void {
	const { make } = ground;
	const [heavy, speed] = BAGS;
	const { x, z } = heavy.hook;
	const wall = -137;
	// An arm from the wall with a brace under it.
	make.finished("yard/bracket", [0.4, 2.5, 5], [x, heavy.height - 0.4, wall - 2.5], 0, () => {
		make.block([0.4, 2.2, 0.2], [x, heavy.height - 0.5, wall - 0.1], IRON, Metal);
		make.block([0.3, 0.3, 5], [x, heavy.height + 0.16, wall - 2.5], IRON, Metal);
		make.block([0.16, 0.16, 2.3], [x, heavy.height - 0.66, wall - 0.95], IRON, Metal, [-45, 0, 0]);
	});
	make.solid([1.4, 6, 1.4], [x, 3, z]);
	// A mat, so nobody slips.
	make.block([6, 0.12, 6], [x, 0.07, z - 1.4], rgb(62, 66, 60), Fabric);
	const { hook, height } = speed;
	make.finished("yard/speed board", [2.5, 2.1, 2.5], [84.75, height + 0.5, hook.z], -90, () => {
		make.block([0.3, 1.9, 2.4], [85.85, height + 0.5, hook.z], OAK, Wood);
		make.tube(0.24, 2.5, [hook.x, height + 0.2, hook.z], OAK, Wood, [0, 0, 90]).CastShadow = true;
		for (const side of [-0.8, 0.8])
			make.block([1.6, 0.14, 0.14], [85.1, height + 0.72, hook.z + side], IRON, Metal, [0, 0, 24]);
	});
	// Gloves for anybody who wants them.
	for (const side of [-1, 1]) {
		const at: V3 = [x - 3.4 + side * 0.34, 4.5 - side * 0.14, wall - 0.5];
		if (make.model("hall/glove", [0.9, 0.98, 1.02], at, [0, side * 14, side * 10]) === undefined)
			make.ball(0.62, at, GLOVE, Fabric);
	}
	make.block([0.1, 0.5, 0.1], [x - 3.4, 5.2, wall - 0.14], IRON, Metal);
	const shade = make.tube(0.4, 1.5, [81.6, 11.2, -143.6], rgb(40, 66, 54), Metal, [0, 0, 90]);
	make.block([0.12, 0.12, 6.8], [81.6, 11.5, wall - 3.4], IRON, Metal);
	const bulb = make.ball(0.5, [81.6, 11, -143.6], LAMP, Enum.Material.Neon);
	shade.CastShadow = false;
	const light = new Instance("SpotLight");
	light.Face = Enum.NormalId.Bottom;
	light.Angle = 130;
	light.Color = LAMP;
	light.Range = 26;
	light.Brightness = 5;
	light.Shadows = false;
	light.Parent = bulb;
}

function wearGloves(model: Model, on: boolean): void {
	model.FindFirstChild(GLOVES)?.Destroy();
	if (!on) return;
	const pair = new Instance("Model");
	pair.Name = GLOVES;
	for (const side of ["Left", "Right"]) {
		const hand = model.FindFirstChild(`${side}Hand`) as BasePart | undefined;
		if (hand === undefined) continue;
		// Over the fist, with the lacing at the wrist.
		const over = new CFrame(0, -0.1, 0);
		const finished = wear("hall/glove", new Vector3(1.15, 1.25, 1.3), hand, over);
		if (finished !== undefined) {
			finished.Parent = pair;
			continue;
		}
		const glove = new Instance("Part");
		glove.Shape = Enum.PartType.Ball;
		glove.Size = new Vector3(1.15, 1.15, 1.15);
		glove.Color = GLOVE;
		glove.Material = Fabric;
		glove.CanCollide = false;
		glove.CanQuery = false;
		glove.CanTouch = false;
		glove.Massless = true;
		glove.CFrame = hand.CFrame.mul(new CFrame(0, -0.16, 0));
		const weld = new Instance("WeldConstraint");
		weld.Part0 = hand;
		weld.Part1 = glove;
		weld.Parent = glove;
		glove.Parent = pair;
	}
	pair.Parent = model;
}

export function bags(ground: Ground): ReadonlyArray<Play> {
	const { family, fighters, hall, make, tell } = ground;
	build(ground);
	for (const each of BAGS) hang(ground, each);
	/** The fight each of them is in, all by themselves. */
	const fights = new Map<Body, number>();
	return BAGS.map((bag): Play => {
		/** The fight itself knows nothing of bags, so this tells it that the fist has met one. */
		const strikesAt = (by: Body, strike: Strike, again = true) => {
			const { melee, stance } = by.fighter;
			const now = os.clock();
			// Pressed a moment early: it begins when the last one is over.
			if (stance.phase === "recover" && again) {
				task.delay(math.max(0, stance.until - now) + 0.03, () => strikesAt(by, strike, false));
				return;
			}
			if (stance.phase !== strike) return;
			const lands = stance.until;
			const step = chainStep(stance);
			task.delay(math.max(0, lands - now) + 0.01, () => {
				const { X, Z } = by.root.CFrame.LookVector;
				if (!fights.has(by) || !meetsBag(bag, ground.spotOf(by), { x: X, z: Z })) return;
				landsOnBag(stance, melee, strike, step, lands, by.stats);
				fighters.refresh(by.setup.id);
			});
		};
		const toy = `bag ${bag.id}`;
		const at = make.at([bag.hook.x, bag.height - bag.drop, bag.hook.z]);
		return {
			toy: {
				...{ id: toy, at: bag.stand, label: bag.label, reach: 4.2, rests: 1, lasts: UNTIL_THEY_LEAVE },
				audience: {
					within: 22,
					most: 2,
					says: {
						hothead: { gesture: "fists", line: "Imagine it's Tuesday! HIT TUESDAY!" },
						loyal: { gesture: "clap", line: "That's it, Boss! Left! LEFT!" },
						scaredy: { gesture: "hide", line: "Tell me when it's over." },
						quick: { gesture: "tap foot", line: "Faster! It's falling asleep!" },
						steady: { gesture: "nod", line: "Hands up. Breathe out." },
					},
				},
			},
			label: (by) => {
				if (fights.has(by)) return "Take the gloves off";
				return hall.isTaken(bag.stand, 2.2) ? undefined : bag.label;
			},
			again: (by) => ground.letGo(by, toy),
			begin: (by) => {
				const { id } = by.setup;
				if (by.fighter.encounter !== 0) return false;
				const fight = fighters.newEncounter();
				fights.set(by, fight);
				fighters.setWeapon(id, "fists");
				fighters.draw(id, true);
				fighters.setEncounter(id, fight);
				wearGloves(by.model, true);
				return true;
			},
			step: () => {
				for (const by of ground.holdersOf(toy)) {
					// Nobody holds a bat with gloves on.
					const armed = !isBareHanded(by.fighter.weapon);
					if (armed || distance(ground.spotOf(by), bag.hook) > WALKS_OFF) ground.letGo(by, toy);
				}
			},
			end: (by) => {
				const { id } = by.setup;
				wearGloves(by.model, false);
				// Called away into a real fight: that one goes on, with what they carry there.
				if (by.fighter.encounter === fights.get(by)) {
					fighters.draw(id, false);
					fighters.setEncounter(id, 0);
				}
				fights.delete(by);
				fighters.setWeapon(id, family.state.bossWeapon);
			},
			struck: (by, strike) => strikesAt(by, strike),
			used: (by, effect) => {
				if (effect !== (bag.id === "heavy" ? "bag" : "speed bag")) return;
				const beats =
					bag.id === "heavy"
						? BEATS.heavy
						: [...new Array<number>(15, 0)].map((_, index) => index * BEATS.speed);
				for (const after of beats)
					task.delay(after, () => {
						const root = by.model?.PrimaryPart;
						if (root === undefined || make.folder.Parent === undefined) return;
						if (root.Position.sub(at).Magnitude < 7)
							tell({ kind: "bag", bag: bag.id, from: root.Position, hard: false });
					});
			},
		};
	});
}
