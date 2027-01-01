/** Makes the plain shapes of looks.ts into parts, on the server and on screens alike. */

import { Shape } from "shared/props/looks";

function materialOf(of: Shape["of"]): Enum.Material {
	if (of === "wood") return Enum.Material.Wood;
	if (of === "metal") return Enum.Material.Metal;
	// Roblox's own cloth is knitted for giants.
	return of === "glass" ? Enum.Material.Glass : Enum.Material.SmoothPlastic;
}

export function turned([x, y, z]: readonly [number, number, number]): CFrame {
	return CFrame.Angles(math.rad(x), math.rad(y), math.rad(z));
}

/** One of them, for a thing with its middle here. Nothing bumps into it, and no ray finds it. */
export function partOf({ at, color, of, round, size, turn }: Shape, middle: CFrame): Part {
	const part = new Instance("Part");
	part.Name = "Look";
	part.Anchored = true;
	part.CanCollide = false;
	part.CanQuery = false;
	part.CanTouch = false;
	part.TopSurface = Enum.SurfaceType.Smooth;
	part.BottomSurface = Enum.SurfaceType.Smooth;
	if (round === true) part.Shape = Enum.PartType.Cylinder;
	part.Size = new Vector3(...size);
	part.Color = Color3.fromRGB(...color);
	part.Material = materialOf(of);
	if (of === "glass") part.Transparency = 0.55;
	part.CFrame = middle.mul(new CFrame(...at)).mul(turned(turn ?? [0, 0, 0]));
	return part;
}

/** How high the floor is at every stud along a straight way, for as long as there is one. */
export function floorsAlong(at: Vector3, way: Vector3, far: number, params: RaycastParams): Array<number> {
	const out = [at.Y];
	for (let gone = 1; gone <= math.ceil(far); gone++) {
		const floor = out[gone - 1];
		const over = new Vector3(at.X + way.X * gone, floor + 1.6, at.Z + way.Z * gone);
		const under = game.GetService("Workspace").Raycast(over, new Vector3(0, -4.2, 0), params);
		if (under === undefined) break;
		out.push(under.Position.Y);
	}
	return out;
}
