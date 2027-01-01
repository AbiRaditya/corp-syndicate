/** What is left of something: a few boards that fly apart, lie there for a moment and are gone. Nobody far away pays for it. */

import { dust, puff, sparks } from "client/combat/Impact";
import { sizeOf, stuffOf, ThingId } from "shared/props/kinds";
import { LOOKS } from "shared/props/looks";
import { partOf } from "shared/props/parts";

const Debris = game.GetService("Debris");
const TweenService = game.GetService("TweenService");
const Workspace = game.GetService("Workspace");

/** Farther away nobody can tell. */
export const SEEN_WITHIN = 90;
const MOST_EACH = 7;
const MOST_AT_ONCE = 30;
const LIES_SECONDS = 2.4;
const FADES_SECONDS = 0.5;
/** As people who lie down: they rest on the ground, and everybody walks through them. */
const GROUP = "Fallen";

/** Old crates and chairs, light and dark. */
const WOODS = [
	[104, 68, 42],
	[72, 46, 32],
	[126, 88, 56],
] as const;

let lying = 0;

function fling(part: Part, from: Vector3, way: Vector3, power: number): void {
	const out = part.Position.sub(from);
	const aside = out.Magnitude > 0.05 ? out.Unit : Vector3.yAxis;
	part.Anchored = false;
	part.CanCollide = true;
	part.CollisionGroup = GROUP;
	part.Parent = Workspace;
	const chance = () => math.random() - 0.5;
	part.AssemblyLinearVelocity = way
		.mul(9 * power)
		.add(aside.mul(8))
		.add(new Vector3(chance() * 6, 11 + math.random() * 9, chance() * 6));
	part.AssemblyAngularVelocity = new Vector3(chance() * 30, chance() * 30, chance() * 30);
	lying += 1;
	task.delay(LIES_SECONDS, () => {
		TweenService.Create(part, new TweenInfo(FADES_SECONDS), { Transparency: 1 }).Play();
	});
	task.delay(LIES_SECONDS + FADES_SECONDS, () => (lying -= 1));
	Debris.AddItem(part, LIES_SECONDS + FADES_SECONDS + 0.05);
}

/** `at` is its middle. */
export function fallApart(id: ThingId, at: CFrame, way: Vector3, power = 1): void {
	const eye = Workspace.CurrentCamera?.CFrame.Position;
	if (eye === undefined || eye.sub(at.Position).Magnitude > SEEN_WITHIN) return;
	const stuff = stuffOf(id);
	if (stuff === "cloth") cloud(at.Position);
	else puff(at.Position, way, { ...dust(stuff === "wood" ? 10 : 5, 0.9), speed: 11 });
	if (stuff === "iron" || stuff === "tin") puff(at.Position, way, sparks(8));
	const room = math.min(MOST_EACH, MOST_AT_ONCE - lying);
	if (stuff === "wood") {
		// Whatever it was, it is planks now.
		const [wide, high, deep] = sizeOf(id);
		const long = math.clamp(math.max(wide, high, deep) * 0.5, 1.1, 2.6);
		for (let i = 0; i < room; i++) {
			const spot = [
				(math.random() - 0.5) * wide,
				(math.random() - 0.5) * high,
				(math.random() - 0.5) * deep,
			] as const;
			const size = [long * (0.6 + math.random() * 0.5), 0.14, 0.3 + math.random() * 0.25] as const;
			const color = WOODS[i % WOODS.size()];
			const turn = [math.random() * 180, math.random() * 180, math.random() * 180] as const;
			fling(partOf({ at: spot, size, color, turn, of: "wood" }, at), at.Position, way, power);
		}
		return;
	}
	// The large ones first: they are what one remembers it by.
	const order = [...LOOKS[id].shapes];
	order.sort((a, b) => a.size[0] * a.size[1] * a.size[2] > b.size[0] * b.size[1] * b.size[2]);
	for (let i = 0; i < math.min(order.size(), room); i++) fling(partOf(order[i], at), at.Position, way, power);
}

/** Flour goes everywhere, and hangs there. */
export function cloud(at: Vector3): void {
	const white = { ...dust(26, 2.2), color: Color3.fromRGB(240, 234, 220), speed: 9, seconds: 1.5 };
	puff(at, Vector3.yAxis, white);
	puff(at, Vector3.zero, { ...white, count: 12, size: 3, speed: 4, seconds: 2.1 });
}
