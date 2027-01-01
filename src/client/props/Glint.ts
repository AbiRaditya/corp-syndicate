/** A small light on whatever is in reach of a hand: no words, only "this". One outline and one star, used again and again. */

import { isCalm } from "client/combat/comfort";

const Players = game.GetService("Players");
const RunService = game.GetService("RunService");

const STAR = "rbxasset://textures/particles/sparkles_main.dds";
const LIGHT = Color3.fromRGB(255, 232, 178);
/** One sweep of the star, and the wait until the next. */
const SWEEP = 0.55;
const EVERY = 1.25;

export class Glint {
	private readonly edge = new Instance("Highlight");
	private readonly star = new Instance("BillboardGui");
	private readonly image = new Instance("ImageLabel");
	private core: BasePart | undefined;
	private since = 0;
	private drawing: RBXScriptConnection | undefined;

	constructor() {
		const { edge, image, star } = this;
		edge.FillTransparency = 1;
		edge.OutlineColor = LIGHT;
		edge.DepthMode = Enum.HighlightDepthMode.Occluded;
		edge.Enabled = false;
		star.Name = "Glint";
		star.Size = UDim2.fromScale(1.5, 1.5);
		star.LightInfluence = 0;
		star.AlwaysOnTop = true;
		star.Enabled = false;
		image.Size = UDim2.fromScale(1, 1);
		image.BackgroundTransparency = 1;
		image.Image = STAR;
		image.ImageColor3 = LIGHT;
		image.Parent = star;
		const screen = Players.LocalPlayer.WaitForChild("PlayerGui");
		edge.Parent = screen;
		star.Parent = screen;
	}

	public show(model: Model | undefined): void {
		const core = model?.PrimaryPart;
		if (core === this.core) return;
		this.core = core;
		const { edge, star } = this;
		edge.Adornee = core !== undefined ? model : undefined;
		edge.Enabled = core !== undefined;
		star.Adornee = core;
		star.Enabled = core !== undefined;
		this.since = os.clock();
		if (core !== undefined && this.drawing === undefined)
			this.drawing = RunService.PreRender.Connect(() => this.draw());
		else if (core === undefined) {
			this.drawing?.Disconnect();
			this.drawing = undefined;
		}
	}

	private draw(): void {
		const { core, edge, image, star } = this;
		if (core === undefined || core.Parent === undefined) {
			this.show(undefined);
			return;
		}
		const beat = (os.clock() - this.since) % EVERY;
		const share = math.clamp(beat / SWEEP, 0, 1);
		const bright = math.sin(share * math.pi);
		edge.OutlineTransparency = isCalm() ? 0.25 : 0.5 - bright * 0.4;
		image.ImageTransparency = 1 - bright;
		image.Rotation = share * 90;
		const { X, Y, Z } = core.Size.div(2);
		// From one corner across to the other, as light runs over an edge.
		const at = core.CFrame.VectorToWorldSpace(new Vector3((share - 0.5) * 1.6 * X, Y * 0.8, (0.5 - share) * Z));
		star.StudsOffsetWorldSpace = at;
	}
}
