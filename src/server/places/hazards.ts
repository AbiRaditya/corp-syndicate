/**
 * Things in a place that hurt whoever stands in their way, no matter whose
 * side they are on. Each warns first, long enough to get out of it.
 */

import { Scene } from "server/jobs/scene";
import { asDrawn } from "server/world/Kit";
import { Body } from "server/services/FighterService";
import { isUp } from "shared/combat/combatRules";
import { High } from "shared/places/place";
import { Rect, Spot } from "shared/world/districtLayout";

/** Every screen draws what these two say. */
export const STEAM_TAG = "Steam";
export const SWING_TAG = "SwingingHook";

const WARNS = 1.1;
const BLOWS = 1.3;
const STEAM_HURTS = 10;
const STEAM_PUSH = 46;

/** Everybody on their feet inside these borders, from knee to head. */
function inside(scene: Scene, rect: Rect, floor: number): Array<Body> {
	return scene.on.fighters.all().filter((body) => {
		if (body.site !== scene.site || !isUp(body.fighter) || body.fighter.encounter === 0) return false;
		const { x, z } = scene.spotOf(body);
		const height = body.root.Position.Y - floor;
		return x > rect.x0 && x < rect.x1 && z > rect.z0 && z < rect.z1 && height > 0 && height < 8;
	});
}

export interface Vent {
	readonly at: High;
	/** Which way it blows. */
	readonly way: Spot;
	readonly reach: number;
}

/** A valve that hisses, and then lets go. */
export class Steam {
	private readonly part: Part;
	private readonly rect: Rect;
	private blowsAt: number | undefined;
	private next: number;

	constructor(
		private readonly scene: Scene,
		private readonly vent: Vent,
		level: Instance,
		private readonly every: number,
		first: number,
	) {
		const { at, way, reach } = vent;
		const part = new Instance("Part");
		part.Name = "Vent";
		part.Anchored = true;
		part.CanCollide = false;
		part.CanQuery = false;
		part.Transparency = 1;
		part.Size = Vector3.one;
		const place = scene.place(at, at.y ?? 0);
		part.CFrame = CFrame.lookAt(place, place.add(new Vector3(way.x, 0, way.z)));
		part.SetAttribute("Reach", reach);
		part.AddTag(STEAM_TAG);
		part.Parent = level;
		this.part = part;
		const half = 3;
		const [ex, ez] = [at.x + way.x * reach, at.z + way.z * reach];
		this.rect = {
			x0: math.min(at.x, ex) - (way.x === 0 ? half : 0),
			x1: math.max(at.x, ex) + (way.x === 0 ? half : 0),
			z0: math.min(at.z, ez) - (way.z === 0 ? half : 0),
			z1: math.max(at.z, ez) + (way.z === 0 ? half : 0),
		};
		this.next = scene.now() + first;
	}

	/** Nothing comes out of it any more. */
	public shut(): void {
		this.blowsAt = undefined;
		this.next = math.huge;
	}

	/** Somebody turned the wheel: it goes off now. */
	public burst(): void {
		if (this.blowsAt === undefined) this.next = this.scene.now();
	}

	public step(): void {
		const now = this.scene.now();
		if (this.blowsAt === undefined) {
			if (now < this.next) return;
			this.blowsAt = now + WARNS;
			this.part.SetAttribute("BlowsAt", this.blowsAt);
			return;
		}
		if (now < this.blowsAt) return;
		const { way } = this.vent;
		const push = new Vector3(way.x, 0.25, way.z).Unit.mul(STEAM_PUSH);
		for (const body of inside(this.scene, this.rect, 0)) {
			this.scene.on.combat.blast(body, STEAM_HURTS, push);
		}
		this.blowsAt = undefined;
		this.next = now + BLOWS + this.every;
	}
}

const LOOKS = [
	["Trolley", "steel/crane trolley", [0.65, -0.015, 0]],
	["Load", "steel/crane hook", [0, -5.15, 0]],
] as const;

const HOOK_WARNS = 0.7;
const HOOK_SPEED = 52;
const HOOK_HURTS = 40;
const HOOK_THROWS = 62;
const HOOK_RESTS = 7;
const HOOK_WIDE = 3.4;

/** A crane hook on a rail. Somebody sends it, and it takes along whoever it meets. */
export class Hook {
	private readonly part: Part;
	private sentAt = -math.huge;
	private atEnd = false;
	private readonly met = new Set<string>();

	constructor(
		private readonly scene: Scene,
		private readonly from: Spot,
		private readonly to: Spot,
		level: Instance,
	) {
		const part = new Instance("Part");
		part.Name = "Hook";
		part.Anchored = true;
		part.CanCollide = false;
		part.CanQuery = false;
		part.Transparency = 1;
		part.Size = Vector3.one;
		part.CFrame = new CFrame(scene.place(from, 0));
		part.SetAttribute("To", scene.place(to, 0));
		part.SetAttribute("Speed", HOOK_SPEED);
		this.dress(part);
		part.AddTag(SWING_TAG);
		part.Parent = level;
		this.part = part;
	}

	/** Every screen moves these two itself. */
	private dress(anchor: Part): void {
		for (const [name, id, middle] of LOOKS) {
			const model = new Instance("Model");
			model.Name = name;
			for (const part of asDrawn(id, anchor.CFrame, middle)) part.Parent = model;
			model.WorldPivot = anchor.CFrame;
			if (!model.GetChildren().isEmpty()) model.Parent = anchor;
		}
	}

	public isReady(): boolean {
		return this.scene.now() - this.sentAt > HOOK_RESTS;
	}

	public send(): void {
		if (!this.isReady()) return;
		this.sentAt = this.scene.now();
		this.met.clear();
		this.atEnd = !this.atEnd;
		this.part.SetAttribute("Back", !this.atEnd);
		this.part.SetAttribute("LeavesAt", this.sentAt + HOOK_WARNS);
	}

	public step(): void {
		const gone = (this.scene.now() - this.sentAt - HOOK_WARNS) * HOOK_SPEED;
		const [a, b] = this.atEnd ? [this.from, this.to] : [this.to, this.from];
		const way = new Vector3(b.x - a.x, 0, b.z - a.z);
		if (gone < 0 || gone > way.Magnitude + 12) return;
		const at = new Vector3(a.x, 0, a.z).add(way.Unit.mul(math.min(gone, way.Magnitude)));
		// It covers some ground between two looks.
		const slack = HOOK_WIDE + HOOK_SPEED * 0.08;
		const rect: Rect = { x0: at.X - slack, x1: at.X + slack, z0: at.Z - slack, z1: at.Z + slack };
		for (const body of inside(this.scene, rect, 0)) {
			if (this.met.has(body.setup.id)) continue;
			this.met.add(body.setup.id);
			this.scene.on.combat.blast(body, HOOK_HURTS, way.Unit.mul(HOOK_THROWS).add(new Vector3(0, 18, 0)));
		}
	}
}
