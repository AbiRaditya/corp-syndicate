/**
 * One thing in a room, as the server keeps it: an unseen box that stops people
 * and bullets, and what it looks like around it. While it moves, every screen
 * moves the looks by itself. The server only puts them down where it ends.
 */

import { drawThing, middleFrom } from "server/props/draw";
import { Body } from "server/services/FighterService";
import { THING_TAG, ThingAttribute } from "shared/props/events";
import { isHeld } from "shared/props/held";
import { BIG, labelOf, Placed, sizeOf, ThingId } from "shared/props/kinds";
import { frameAt, Moving, secondsOf } from "shared/props/motion";
import { Reachable } from "shared/props/choose";

const CHAIN = Color3.fromRGB(52, 50, 54);

/** Set off by somebody, and not over yet. */
export interface Going {
	readonly moving: Moving;
	readonly by: Body;
	readonly since: number;
	readonly over: number;
	/** Whom it has met, and what there is to do once. */
	readonly met: Set<string>;
	struck: boolean;
	/** When a jet of water last pushed. */
	beat: number;
	/** What a barrel runs into at the end. */
	readonly into?: Instance;
	readonly bumps?: boolean;
}

export class Thing implements Reachable {
	public readonly model = new Instance("Model");
	public readonly core = new Instance("Part");
	public readonly size: readonly [number, number, number];
	public going: Going | undefined;
	public readyAt = 0;
	/** Blows it has taken, and times it was used. */
	public worn = 0;
	/** Over on its side: a table that is cover now. */
	public tipped = false;
	/** It may stop people again, as soon as nobody stands in it. */
	public wantsSolid = false;
	/** Down at its foot, wherever it has ended up. */
	public at: Vector3;

	constructor(
		public readonly id: ThingId,
		public foot: CFrame,
		level: Instance,
		public readonly placed?: Placed,
	) {
		const { core, model } = this;
		this.size = sizeOf(id);
		this.at = this.standsAt();
		const middle = this.middle();
		model.Name = id;
		core.Name = "Core";
		core.Size = new Vector3(...this.size);
		core.Transparency = 1;
		core.Anchored = true;
		core.CanTouch = false;
		core.CastShadow = false;
		core.CFrame = middle;
		core.Parent = model;
		model.PrimaryPart = core;
		this.setSolid(this.isSolid());
		if (placed?.there !== true) for (const part of drawThing(id, middle, placed?.paint)) part.Parent = model;
		if (id === "hanging") this.hangUp(middle);
		model.SetAttribute(ThingAttribute.Id, id);
		model.SetAttribute(ThingAttribute.Label, placed?.label ?? labelOf(id));
		model.SetAttribute(ThingAttribute.Ready, true);
		model.AddTag(THING_TAG);
		model.Parent = level;
	}

	private hangUp(middle: CFrame): void {
		const long = math.max(0.5, this.hangs() - this.size[1] / 2);
		const chain = new Instance("Part");
		chain.Name = "Chain";
		chain.Size = new Vector3(0.24, long, 0.24);
		chain.Color = CHAIN;
		chain.Material = Enum.Material.Metal;
		chain.Anchored = true;
		chain.CanCollide = false;
		chain.CanQuery = false;
		chain.CanTouch = false;
		chain.CFrame = middle.mul(new CFrame(0, (this.size[1] + long) / 2, 0));
		chain.Parent = this.model;
	}

	public hangs(): number {
		return this.placed?.hangs ?? 1;
	}

	public isSolid(): boolean {
		return !isHeld(this.id) && BIG[this.id].solid;
	}

	private middle(): CFrame {
		return this.foot.mul(middleFrom(this.id, this.hangs()));
	}

	/** Where a hand finds it: on the floor below its middle. */
	private standsAt(): Vector3 {
		const { X, Y, Z } = this.middle().Position;
		if (this.id === "hanging") return new Vector3(X, Y - this.size[1], Z);
		const up = math.abs(this.foot.UpVector.Y);
		const half = (this.size[1] * up + math.max(this.size[0], this.size[2]) * (1 - up)) / 2;
		return new Vector3(X, Y - half, Z);
	}

	public setSolid(on: boolean): void {
		this.core.CanCollide = on;
		this.core.CanQuery = on;
	}

	public start(going: Going): void {
		const { model } = this;
		const { far, from, hangs, way } = going.moving;
		this.going = going;
		this.setReady(false);
		model.SetAttribute(ThingAttribute.From, from);
		model.SetAttribute(ThingAttribute.Way, way);
		model.SetAttribute(ThingAttribute.Far, far);
		model.SetAttribute(ThingAttribute.Hangs, hangs);
		model.SetAttribute(ThingAttribute.Since, going.since);
	}

	/** It lies still, where the last look at it was. */
	public stop(now: number): void {
		const { going } = this;
		if (going === undefined) return;
		this.foot = frameAt(going.moving, math.max(now - going.since, secondsOf(going.moving.id, going.moving.far)));
		this.going = undefined;
		this.model.PivotTo(this.middle());
		this.at = this.standsAt();
	}

	public setReady(on: boolean): void {
		if (this.model.GetAttribute(ThingAttribute.Ready) !== on) this.model.SetAttribute(ThingAttribute.Ready, on);
	}

	public remove(): void {
		this.model.Destroy();
	}
}
