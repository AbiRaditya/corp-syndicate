/**
 * Whatever comes between the camera and what the player needs to see turns to
 * glass, and comes back when it is out of the way. Only on this screen.
 *
 * On foot, people, cars, posts and props do. Walls never do: they hide people
 * and goods on jobs and raids, so there the camera comes closer instead, which
 * is what Roblox does by itself. What is in the way is decided in
 * shared/camera/occlusion.ts.
 */

import { Glass } from "client/camera/Glass";
import { everybody, figureOf, isShooting, Someone } from "client/camera/People";
import { boxOf, Surroundings, Thing } from "client/camera/Surroundings";
import { takeView, View } from "client/camera/view";
import { FighterView } from "client/world";
import {
	blocks,
	carries,
	crowds,
	easeVeil,
	GLASS,
	hides,
	keepInSight,
	newVeil,
	standsBetween,
	THING_GLASS,
	touchesLens,
	Veil,
} from "shared/camera/occlusion";

const Players = game.GetService("Players");
const RunService = game.GetService("RunService");
const Workspace = game.GetService("Workspace");

/** A rival further away than this is not what the fight is about yet. */
const TARGET_WITHIN = 18;
/** The dot can be on the other end of the street. What stands in the way is near. */
const AIMS_PAST = 60;
/** Nobody further away than this can be between the camera and its player. */
const PEOPLE_WITHIN = 90;
const TABLE_GLASS = 0.88;
const TABLE_WIDE = 2.6;
const TABLE_BESIDE = 3;
/** What was aimed at is not in front of itself. */
const SHORT_OF = 1.6;
/** Around a camera that goes through walls. */
const LENS_ROOM = 2.5;
/** What does not come up to here, seen from what it is about, hides nothing. */
const LOW = 2;
const OVERHEAD = new Vector3(0, 0.4, 0);

interface Faded {
	readonly glass: Glass;
	readonly veil: Veil;
}

function isPartOf(what: Instance, all: ReadonlyArray<Instance>): boolean {
	return all.some((each) => what === each || what.IsDescendantOf(each));
}

export class OcclusionFade {
	private readonly surroundings = new Surroundings();
	private readonly faded = new Map<Instance, Faded>();
	private people: ReadonlyArray<Someone> = [];
	private target: string | undefined;
	private aim: Vector3 | undefined;
	private eye = Vector3.zero;
	/** What is in the way this frame, and how see-through that makes it. */
	private readonly wanted = new Map<Instance, number>();

	constructor() {
		// After everybody who moves the camera, a cinematic included.
		RunService.BindToRenderStep("OcclusionFade", Enum.RenderPriority.Last.Value + 1, (dt) => this.step(dt));
	}

	/** Who is around, and where the dot is while the player aims. */
	public refresh(fighters: ReadonlyArray<FighterView>, aim: Vector3 | undefined): void {
		this.people = everybody(fighters);
		this.aim = aim;
		this.target = this.pickTarget(fighters);
	}

	private pickTarget(fighters: ReadonlyArray<FighterView>): string | undefined {
		const me = fighters.find((each) => each.mine && each.slot === 0)?.root?.Position;
		if (me === undefined) return undefined;
		const rivals = new Array<{ id: string; far: number; at: Vector3 }>();
		for (const { down, id, root, sittingOut } of fighters) {
			if (down || sittingOut || root === undefined) continue;
			if (this.people.find((each) => each.id === id)?.who !== "rival") continue;
			rivals.push({ id, far: root.Position.sub(me).Magnitude, at: root.Position });
		}
		const best = keepInSight(rivals, this.target, TARGET_WITHIN);
		const at = rivals.find(({ id }) => id === best)?.at;
		// Nothing makes way for somebody behind a wall: that would give them away.
		return at !== undefined && this.isOpen(me, at) ? best : undefined;
	}

	private isOpen(from: Vector3, to: Vector3): boolean {
		const params = new RaycastParams();
		params.FilterType = Enum.RaycastFilterType.Exclude;
		params.FilterDescendantsInstances = this.people.map(({ model }) => model);
		return Workspace.Raycast(from, to.sub(from), params) === undefined;
	}

	private step(dt: number): void {
		debug.profilebegin("OcclusionFade");
		const camera = Workspace.CurrentCamera;
		const view = takeView() ?? (camera !== undefined ? this.onFoot(camera) : undefined);
		this.wanted.clear();
		let cut = false;
		if (view !== undefined && camera !== undefined) {
			cut = view.eye.sub(this.eye).Magnitude > 6 + 80 * dt;
			this.eye = view.eye;
			this.findPeople(view, camera.CFrame.LookVector);
			if (view.over === undefined) this.findThings(view);
			if (view.walls === true) this.findWalls(view, camera);
		}
		this.ease(dt, cut);
		debug.profileend();
	}

	/** The player's own camera: themselves, whoever they fight, and whatever their dot is on. */
	private onFoot(camera: Camera): View | undefined {
		const own = Players.LocalPlayer.Character;
		const body = own !== undefined ? figureOf(own) : undefined;
		if (own === undefined || body === undefined || camera.CameraType === Enum.CameraType.Scriptable)
			return undefined;
		const { LookVector: look, Position: eye } = camera.CFrame;
		const ends = this.endsOf(body.head, body.feet);
		const rival = this.people.find(({ id }) => id !== undefined && id === this.target);
		const them = rival !== undefined ? figureOf(rival.model) : undefined;
		if (them !== undefined) for (const spot of this.endsOf(them.head, them.feet)) ends.push(spot);
		if (this.aim !== undefined) {
			const far = math.min(this.aim.sub(eye).Magnitude - SHORT_OF, AIMS_PAST);
			if (far > 1) ends.push(eye.add(look.mul(far)));
		}
		return { eye, ends, keep: [own] };
	}

	private endsOf(head: Vector3, feet: Vector3): Array<Vector3> {
		return [head.add(OVERHEAD), head.Lerp(feet, 0.45)];
	}

	private want(whole: Instance, share: number): void {
		this.wanted.set(whole, math.max(share, this.wanted.get(whole) ?? 0));
	}

	private isFaded(whole: Instance): boolean {
		return (this.faded.get(whole)?.veil.goal ?? 0) > 0;
	}

	private findPeople({ ends, eye, keep, over }: View, look: Vector3): void {
		for (const { id, model, who } of this.people) {
			if (keep.includes(model) || model.Parent === undefined) continue;
			const at = model.GetPivot().Position;
			if (at.sub(eye).Magnitude > PEOPLE_WITHIN) continue;
			if (over !== undefined) {
				const { boss, room = TABLE_WIDE } = over;
				if (who === "self" ? boss === "seen" : isShooting(model)) continue;
				const near = at.sub(eye).mul(new Vector3(1, 0, 1)).Magnitude <= room;
				const between = ends.some((spot) => standsBetween(at, eye, spot, TABLE_WIDE, TABLE_BESIDE));
				if (near || between || (who === "self" && boss === "hidden")) this.want(model, TABLE_GLASS);
				continue;
			}
			const figure = figureOf(model);
			if (figure === undefined) continue;
			const already = this.isFaded(model);
			if (!crowds(figure, eye, look, already) && !ends.some((spot) => hides(figure, eye, spot, already)))
				continue;
			this.want(model, GLASS[id !== undefined && id === this.target ? "target" : who]);
		}
	}

	private findThings(view: View): void {
		const { ends, eye, keep } = view;
		const near = this.surroundings.near(eye);
		for (const thing of near) {
			const { driver, half, reach, whole } = thing;
			const key = driver ?? whole;
			if (this.wanted.has(key) || isPartOf(whole, keep)) continue;
			const box = boxOf(thing);
			const to = box.Position.sub(eye);
			if (!ends.some((spot) => passesBy(to, spot.sub(eye), reach + LENS_ROOM))) continue;
			const already = this.isFaded(key);
			const from = box.PointToObjectSpace(eye);
			const inThere = ends.map((spot) => box.PointToObjectSpace(spot));
			if (carries(half, inThere[0]) || topOf(box, half) <= ends[0].Y - LOW) continue;
			if (!touchesLens(half, from, already) && !inThere.some((spot) => blocks(half, from, spot, already)))
				continue;
			this.want(key, THING_GLASS);
			this.wantPartners(thing, view);
		}
	}

	/** What hangs on it goes along: an arm without its lamp post would float. */
	private wantPartners(thing: Thing, { keep }: View): void {
		for (const { driver, whole } of this.surroundings.partners(thing)) {
			if (driver === undefined && !isPartOf(whole, keep)) this.want(whole, THING_GLASS);
		}
	}

	/** For a camera that goes where it likes: everything solid on the way, and around it. */
	private findWalls({ ends, eye, keep }: View, camera: Camera): void {
		const found = [
			...camera.GetPartsObscuringTarget([...ends], [...keep]),
			...Workspace.GetPartBoundsInRadius(eye, LENS_ROOM),
		];
		for (const part of found) {
			if (!part.IsA("BasePart") || part.IsA("Terrain") || part.Transparency >= 0.9) continue;
			// Never the ground it stands on.
			if (part.Position.Y + part.Size.Y / 2 <= ends[0].Y - LOW) continue;
			if (isPartOf(part, keep)) continue;
			const someone = this.people.find(({ model }) => part.IsDescendantOf(model));
			const thing = someone === undefined ? this.surroundings.holding(part) : undefined;
			if (someone !== undefined) this.want(someone.model, GLASS[someone.who]);
			else this.want(thing?.driver ?? thing?.whole ?? part, THING_GLASS);
		}
	}

	private ease(dt: number, cut: boolean): void {
		const now = os.clock();
		for (const [whole] of this.wanted) {
			if (this.faded.has(whole)) continue;
			this.faded.set(whole, { glass: new Glass(whole), veil: newVeil() });
		}
		for (const [whole, { glass, veil }] of this.faded) {
			const gone = !whole.IsDescendantOf(Workspace);
			if (!gone && easeVeil(veil, this.wanted.get(whole), now, dt, cut)) glass.show(veil.share);
			else {
				glass.destroy();
				this.faded.delete(whole);
			}
		}
	}
}

function topOf(box: CFrame, { X, Y, Z }: Vector3): number {
	const { LookVector, Position, RightVector, UpVector } = box;
	return Position.Y + math.abs(RightVector.Y) * X + math.abs(UpVector.Y) * Y + math.abs(LookVector.Y) * Z;
}

/** Whether a look comes within reach of a spot. Both are seen from the eye. */
function passesBy(spot: Vector3, look: Vector3, reach: number): boolean {
	const long = look.Dot(look);
	const share = long > 0 ? math.clamp(spot.Dot(look) / long, 0, 1) : 0;
	return spot.sub(look.mul(share)).Magnitude < reach;
}
