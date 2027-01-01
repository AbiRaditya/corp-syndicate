/** Things at the steelworks that somebody touches or that travel: the levers in the cabin, and the case on its hook. */

import { buildLowLever, lightSwitch } from "server/world/JobProps";
import { asDrawn, hasModel } from "server/world/Kit";
import { Scene } from "server/jobs/scene";
import { Landing, LEVERS } from "shared/places/steelworks";

const M = Enum.Material;
const SIGNS: Record<Landing, string> = { dock: "DOCK", canteen: "CANTEEN", coal: "COAL" };
/** Where each of them comes out of the stand, in front of its brass plate. */
const ROOTS: Record<Landing, Vector3> = {
	coal: new Vector3(-47.5, 18.2, -139.45),
	canteen: new Vector3(-47.5, 18.2, -138),
	dock: new Vector3(-47.5, 18.2, -136.55),
};
const LEANS = 24;
const LEVER_MIDDLE = [0, 1.11, 0] as const;

/** One lever. Only one of them is ever thrown. */
export class Lever {
	private readonly model: Model;
	private readonly rest: CFrame | undefined;

	constructor(scene: Scene, landing: Landing, level: Instance) {
		if (!hasModel("steel/lever")) {
			const { x, y = 0, z } = LEVERS[landing];
			this.model = buildLowLever(SIGNS[landing], scene.place({ x, z }, y), level);
			return;
		}
		const root = ROOTS[landing];
		const rest = new CFrame(scene.place({ x: root.X, z: root.Z }, root.Y)).mul(CFrame.Angles(0, -math.pi / 2, 0));
		const model = new Instance("Model");
		model.Name = `Lever ${landing}`;
		for (const part of asDrawn("steel/lever", rest, LEVER_MIDDLE)) part.Parent = model;
		model.WorldPivot = rest;
		model.Parent = level;
		this.model = model;
		this.rest = rest;
		this.throw(false);
	}

	public throw(on: boolean): void {
		if (this.rest === undefined) lightSwitch(this.model, on);
		else this.model.PivotTo(this.rest.mul(CFrame.Angles(math.rad(on ? -LEANS : LEANS), 0, 0)));
	}
}

const CASE_MIDDLE = [0, -1.52, 0] as const;
const TROLLEY_MIDDLE = [0, -1.83, 0] as const;
/** From the rail down to its handle. */
const HANGS = 4.6;
const LEATHER = Color3.fromRGB(104, 60, 38);

/** The pay case, with its handle right here. With the hook it hangs from, this is where the rail is. */
export function buildCase(at: CFrame, hangs: boolean, level: Instance): Model {
	const model = new Instance("Model");
	model.Name = "PayCase";
	const handle = hangs ? at.mul(new CFrame(0, -HANGS, 0)) : at;
	const parts = asDrawn("steel/pay case", handle, CASE_MIDDLE);
	if (hangs) for (const part of asDrawn("steel/hook trolley", at, TROLLEY_MIDDLE)) part.Parent = model;
	if (parts.isEmpty()) {
		const plain = new Instance("Part");
		plain.Anchored = true;
		plain.CanCollide = false;
		plain.CanQuery = false;
		plain.Material = M.SmoothPlastic;
		plain.Color = LEATHER;
		plain.Size = new Vector3(3.2, 2.2, 1.4);
		plain.CFrame = handle.mul(new CFrame(0, -1.2, 0));
		parts.push(plain);
	}
	for (const part of parts) part.Parent = model;
	model.WorldPivot = at;
	model.Parent = level;
	return model;
}
