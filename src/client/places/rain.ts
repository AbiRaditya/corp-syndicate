/** Rain in the place the Boss is in, a little ahead of the camera, and only where one looks up into the sky. */

import { RAIN_TAG } from "shared/places/weather";

const CollectionService = game.GetService("CollectionService");
const RunService = game.GetService("RunService");
const Workspace = game.GetService("Workspace");

const WIDE = 28;
const HIGH = 16;
const AHEAD = 13;
/** Looking for a roof, and for the place itself, this often is enough. */
const LOOKS_EVERY = 0.25;
const ROOF = 120;
const DROPS = 480;
const COLOR = Color3.fromRGB(176, 196, 222);

export function startRain(): void {
	const cloud = new Instance("Part");
	cloud.Name = "Rain";
	cloud.Anchored = true;
	cloud.CanCollide = false;
	cloud.CanQuery = false;
	cloud.CanTouch = false;
	cloud.Transparency = 1;
	cloud.Size = new Vector3(WIDE, 1, WIDE);
	const drops = new Instance("ParticleEmitter");
	drops.EmissionDirection = Enum.NormalId.Bottom;
	drops.Orientation = Enum.ParticleOrientation.VelocityParallel;
	drops.Color = new ColorSequence(COLOR);
	drops.Transparency = new NumberSequence(0.15);
	drops.Size = new NumberSequence(0.6);
	drops.Squash = new NumberSequence(-3);
	drops.Lifetime = new NumberRange(0.42);
	drops.Speed = new NumberRange(78, 88);
	drops.SpreadAngle = new Vector2(3, 3);
	drops.LightInfluence = 0.3;
	drops.Rate = DROPS;
	drops.Enabled = false;
	drops.Parent = cloud;
	let looked = 0;
	RunService.Heartbeat.Connect(() => {
		const camera = Workspace.CurrentCamera;
		if (camera === undefined) return;
		const { Position, LookVector } = camera.CFrame;
		if (os.clock() - looked > LOOKS_EVERY) {
			looked = os.clock();
			const wet = CollectionService.GetTagged(RAIN_TAG).some((each) => each.IsDescendantOf(Workspace));
			cloud.Parent = wet ? camera : undefined;
			drops.Enabled = wet && Workspace.Raycast(Position, new Vector3(0, ROOF, 0)) === undefined;
		}
		if (cloud.Parent === undefined) return;
		const flat = new Vector3(LookVector.X, 0, LookVector.Z);
		const way = flat.Magnitude > 0.1 ? flat.Unit.mul(AHEAD) : Vector3.zero;
		cloud.Position = Position.add(way).add(new Vector3(0, HIGH, 0));
	});
}
