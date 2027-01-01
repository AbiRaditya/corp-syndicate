/** Every other lamp is out, and everybody on watch has a torch. */

import { Guard } from "server/watch/Guard";
import { Watch } from "server/watch/Watch";
import { At, isUnlit, Shine } from "shared/watch/senses";

const Workspace = game.GetService("Workspace");

const LAMP = "Lamp";
/** A lamp that looks less steeply down than this shines on a wall, and lights whatever is below it. */
const STEEP = -0.3;
const BEAM = Color3.fromRGB(255, 236, 196);
const TORCH = "Torch";
const DROP = 12;

export class LightsOut {
	private readonly lamps = new Array<Shine>();
	private readonly torches = new Map<Guard, Model>();

	constructor(
		level: Instance,
		private readonly watch: Watch,
	) {
		let index = 0;
		for (const light of level.GetDescendants()) {
			if (!light.IsA("Light") || light.Parent?.Name !== LAMP) continue;
			const on = index++ % 2 === 0;
			light.Enabled = on;
			if (light.IsA("PointLight") || light.IsA("SpotLight")) this.lamps.push(this.shineOf(light, on));
		}
	}

	/** Where its light falls on the floor below. */
	private shineOf(light: PointLight | SpotLight, on: boolean): Shine {
		const { CFrame: frame, Position: from } = light.Parent as BasePart;
		const floor = Workspace.Raycast(from, new Vector3(0, -light.Range, 0))?.Position.Y ?? from.Y - DROP;
		const { LookVector: look } = frame;
		const along = light.IsA("SpotLight") && look.Y < STEEP ? (floor - from.Y) / look.Y : 0;
		const at = { x: from.X + look.X * along, y: floor, z: from.Z + look.Z * along };
		return { at, reach: light.Range, on };
	}

	/** In the world, not in the place. */
	public isUnlit(at: At): boolean {
		return isUnlit(at, this.lamps);
	}

	/** Their bodies take a moment to load, and once it is loud nobody looks for shadows any more. */
	public step(): void {
		for (const guard of this.watch.guards) {
			const body = guard.body();
			if (body === undefined) continue;
			if (this.torches.get(guard) !== body.model) {
				this.torches.set(guard, body.model);
				const torch = new Instance("SpotLight");
				torch.Name = TORCH;
				torch.Color = BEAM;
				torch.Angle = 64;
				torch.Range = 30;
				torch.Brightness = 3;
				torch.Shadows = false;
				torch.Parent = body.root;
			}
			const torch = body.root.FindFirstChild(TORCH) as SpotLight | undefined;
			if (torch !== undefined && torch.Enabled !== guard.isAwake()) torch.Enabled = guard.isAwake();
		}
	}
}
