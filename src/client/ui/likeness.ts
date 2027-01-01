/** Somebody in front of a camera: the one way people are drawn on any screen, on the wall and in the corner of the street. */

import { buildFigure } from "shared/family/wardrobe/dress";
import { Person } from "shared/family/wardrobe/finished";
import { showKeepsake } from "shared/family/wardrobe/keepsakes";

/** What a portrait needs to know about somebody. */
export interface Pictured extends Person {
	/** Their past, for the one thing they always have on them. */
	readonly story?: string;
	/** The color they are known by, whatever they would have put on. */
	readonly jacket?: Color3;
}

/** Stand somebody in the frame, whole or from the shoulders up. Destroy what comes back to take them out again. */
export function pose(frame: ViewportFrame, person: Pictured, whole = false): Model {
	const figure = buildFigure(person, whole, undefined, person.jacket);
	if (person.story !== undefined) showKeepsake(figure, person.story);
	figure.Name = "Figure";
	figure.Parent = frame;
	return figure;
}

/** Point the camera: `turn` in degrees around them, closer with more `zoom`, and at another height than usual with `high`. */
export function focus(frame: ViewportFrame, whole = false, turn = 0, zoom = 1, high?: number): void {
	const camera = (frame.FindFirstChild("Eye") as Camera | undefined) ?? new Instance("Camera");
	camera.Name = "Eye";
	camera.FieldOfView = whole ? 30 : 24;
	const usual = whole ? 2.58 + (zoom - 1) * 1.8 : zoom > 1 ? 4.6 : 4.42;
	const middle = new Vector3(0, high ?? usual, 0);
	const far = (whole ? 12.9 : 6.6) / zoom;
	const angle = math.rad(turn + (whole ? 0 : 14));
	camera.CFrame = CFrame.lookAt(
		middle.add(new Vector3(math.sin(angle) * far, whole ? 0.5 : 0.12, -math.cos(angle) * far)),
		middle,
	);
	camera.Parent = frame;
	frame.CurrentCamera = camera;
}

/** One warm lamp from the front, a little to the left and not far over their eyes. */
export const LAMP = {
	Ambient: Color3.fromRGB(226, 216, 208),
	LightColor: Color3.fromRGB(255, 246, 228),
	LightDirection: new Vector3(0.35, -0.3, 1),
};

/** The same figure in nothing but light, to stand a little larger behind the real one. */
export function glow(figure: Model, color: Color3): void {
	for (const part of figure.GetDescendants()) {
		if (part.IsA("BasePart")) {
			part.Color = color;
			part.Material = Enum.Material.SmoothPlastic;
			if (part.IsA("MeshPart")) part.TextureID = "";
		} else if (part.IsA("SpecialMesh")) part.TextureId = "";
		else if (part.IsA("Decal") || part.IsA("SurfaceAppearance")) part.Destroy();
	}
}
