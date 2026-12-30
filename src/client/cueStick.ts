/** A cue, drawn on this screen only: a tip, a ferrule, a maple shaft and a dark butt, thicker towards the hand. */

const Workspace = game.GetService("Workspace");
const { SmoothPlastic, Wood, Leather } = Enum.Material;
const rgb = Color3.fromRGB;

/** [where it begins and ends, as a share of the cue; how thick; color; material]. */
const PARTS: ReadonlyArray<readonly [number, number, number, Color3, Enum.Material]> = [
	[0, 0.008, 0.07, rgb(66, 96, 122), SmoothPlastic],
	[0.008, 0.026, 0.074, rgb(232, 226, 210), SmoothPlastic],
	[0.026, 0.3, 0.08, rgb(206, 168, 114), Wood],
	[0.3, 0.56, 0.1, rgb(198, 156, 100), Wood],
	[0.56, 0.72, 0.124, rgb(66, 34, 24), Wood],
	[0.72, 0.9, 0.134, rgb(30, 26, 28), Leather],
	[0.9, 1, 0.146, rgb(66, 34, 24), Wood],
];

let folder: Folder | undefined;
function place(): Folder {
	if (folder?.Parent === undefined) {
		folder = new Instance("Folder");
		folder.Name = "Cues";
		folder.Parent = Workspace;
	}
	return folder;
}

export class CueStick {
	private readonly parts: ReadonlyArray<Part>;
	private shown = false;

	constructor() {
		this.parts = PARTS.map(([, , wide, color, material]) => {
			const part = new Instance("Part");
			part.Shape = Enum.PartType.Cylinder;
			part.Anchored = true;
			part.CanCollide = false;
			part.CanQuery = false;
			part.CanTouch = false;
			part.CastShadow = false;
			part.Size = new Vector3(1, wide, wide);
			part.Color = color;
			part.Material = material;
			return part;
		});
	}

	public lay(tip: Vector3, butt: Vector3, transparency = 0): void {
		const far = butt.sub(tip).Magnitude;
		if (far < 0.1) return;
		const line = CFrame.lookAt(tip, butt);
		this.parts.forEach((part, index) => {
			const [from, to, wide] = PARTS[index];
			part.Size = new Vector3((to - from) * far, wide, wide);
			// A cylinder lies along its own x.
			part.CFrame = line.mul(new CFrame(0, 0, (-(from + to) / 2) * far)).mul(CFrame.Angles(0, math.rad(90), 0));
			part.Transparency = transparency;
			if (!this.shown) part.Parent = place();
		});
		this.shown = true;
	}

	public hide(): void {
		if (!this.shown) return;
		this.shown = false;
		for (const part of this.parts) part.Parent = undefined;
	}

	public destroy(): void {
		for (const part of this.parts) part.Destroy();
	}
}
