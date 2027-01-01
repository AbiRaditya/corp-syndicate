/**
 * Everything around the camera that may turn to glass: cars, lamp posts, signs
 * and props. Most of it is ignored by Roblox's own searches, so this keeps a
 * list, looks at a few of them every frame, and remembers which are near.
 */

import { Bounds, together } from "shared/camera/occlusion";
import { DECOR } from "shared/sim/sight";

const CollectionService = game.GetService("CollectionService");
const Workspace = game.GetService("Workspace");

/** The camera never looks further than this to see its own player. */
const REACH = 34;
const LOOKS_AT = 40;
/** Loaded bit by bit, or moved by somebody: measured again after this many seconds. */
const MEASURES_EVERY = 2;

export interface Thing {
	readonly whole: Model | BasePart;
	/** The body of whoever drives it: the two are one. */
	readonly driver: Model | undefined;
	/** The middle of its box, seen from its pivot. */
	offset: CFrame;
	half: Vector3;
	reach: number;
	measuredAt: number;
	/** What hangs together with it, itself included. */
	partners: ReadonlyArray<Thing>;
	partnersAt: number;
}

/** A group is one thing when it was made as one: it has a main part, or is marked itself. */
function wholeOf(instance: Model | BasePart): Model | BasePart {
	let whole = instance;
	let parent = instance.Parent;
	while (parent !== undefined && parent !== Workspace && parent.IsA("Model")) {
		if (parent.PrimaryPart !== undefined || parent.HasTag(DECOR)) whole = parent;
		parent = parent.Parent;
	}
	return whole;
}

function measure(thing: Thing): void {
	const { whole } = thing;
	const [box, size] = whole.IsA("Model") ? whole.GetBoundingBox() : [whole.CFrame, whole.Size];
	thing.offset = whole.GetPivot().ToObjectSpace(box);
	thing.half = size.div(2);
	thing.reach = thing.half.Magnitude;
	thing.measuredAt = os.clock();
}

export function boxOf({ offset, whole }: Thing): CFrame {
	return whole.GetPivot().mul(offset);
}

function boundsOf(thing: Thing): Bounds {
	const { Position, RightVector, UpVector, LookVector } = boxOf(thing);
	const { X, Y, Z } = thing.half;
	const wide = (axis: "X" | "Y" | "Z") =>
		math.abs(RightVector[axis]) * X + math.abs(UpVector[axis]) * Y + math.abs(LookVector[axis]) * Z;
	const half = new Vector3(wide("X"), wide("Y"), wide("Z"));
	return { low: Position.sub(half), high: Position.add(half) };
}

export class Surroundings {
	private readonly things = new Map<Model | BasePart, Thing>();
	private readonly order = new Array<Thing>();
	private readonly close = new Set<Thing>();
	private turn = 0;

	constructor() {
		CollectionService.GetInstanceAddedSignal(DECOR).Connect((each) => this.add(each));
		for (const each of CollectionService.GetTagged(DECOR)) this.add(each);
	}

	/** Whatever is near this spot, as of the last few frames. Call it once a frame. */
	public near(eye: Vector3): ReadonlySet<Thing> {
		for (let i = math.min(LOOKS_AT, this.order.size()); i > 0 && !this.order.isEmpty(); i--) {
			this.turn = (this.turn + 1) % this.order.size();
			this.check(this.order[this.turn], eye);
		}
		return this.close;
	}

	/** What this part belongs to, if it is something that was marked. */
	public holding(part: BasePart): Thing | undefined {
		return this.things.get(wholeOf(part));
	}

	/** Everything near that hangs together with this. */
	public partners(thing: Thing): ReadonlyArray<Thing> {
		if (os.clock() - thing.partnersAt < MEASURES_EVERY) return thing.partners;
		thing.partnersAt = os.clock();
		const all = [thing, ...[...this.close].filter((each) => each !== thing)];
		thing.partners = together(
			0,
			all.map((each) => boundsOf(each)),
		).map((index) => all[index]);
		return thing.partners;
	}

	private check(thing: Thing, eye: Vector3): void {
		if (!thing.whole.IsDescendantOf(Workspace)) {
			this.forget(thing);
			return;
		}
		const far = thing.whole.GetPivot().Position.sub(eye).Magnitude;
		const old = os.clock() - thing.measuredAt > MEASURES_EVERY;
		// The pivot may be anywhere in it, so this is generous before it is exact.
		if (far < REACH + thing.reach * 2 + 10 && old) measure(thing);
		if (boxOf(thing).Position.sub(eye).Magnitude < REACH + thing.reach) this.close.add(thing);
		else this.close.delete(thing);
	}

	/** Gone, or too far away to be loaded. It is added again when it comes back. */
	private forget(thing: Thing): void {
		this.things.delete(thing.whole);
		this.close.delete(thing);
		this.order.unorderedRemove(this.order.indexOf(thing));
	}

	private add(instance: Instance): void {
		if (!instance.IsA("Model") && !instance.IsA("BasePart")) return;
		const whole = wholeOf(instance);
		if (this.things.has(whole)) return;
		const { Parent: parent } = whole;
		const thing: Thing = {
			whole,
			driver:
				parent?.IsA("Model") === true && parent.FindFirstChildOfClass("Humanoid") !== undefined
					? parent
					: undefined,
			offset: new CFrame(),
			half: Vector3.zero,
			reach: 0,
			measuredAt: -math.huge,
			partners: [],
			partnersAt: -math.huge,
		};
		measure(thing);
		this.things.set(whole, thing);
		this.order.push(thing);
	}
}
