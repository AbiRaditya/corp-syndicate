/** Confetti and colored lights over the Strip for a minute. Bystanders can hide it with the calm setting. */

const Debris = game.GetService("Debris");
const Workspace = game.GetService("Workspace");
export const PARTY_TAG = "Party";
const COLORS = [
	Color3.fromRGB(255, 92, 92),
	Color3.fromRGB(255, 200, 80),
	Color3.fromRGB(90, 200, 190),
	Color3.fromRGB(150, 120, 230),
];
const SPOTS: ReadonlyArray<Vector3> = [
	new Vector3(-40, 22, -10),
	new Vector3(0, 24, -10),
	new Vector3(40, 22, -10),
	new Vector3(0, 24, 40),
];

export function holdParty(seconds: number): Folder {
	const folder = new Instance("Folder");
	folder.Name = "Party";
	folder.AddTag(PARTY_TAG);
	SPOTS.forEach((spot, index) => {
		const ball = new Instance("Part");
		ball.Name = "PartyBall";
		ball.Shape = Enum.PartType.Ball;
		ball.Anchored = true;
		ball.CanCollide = false;
		ball.CanQuery = false;
		ball.CanTouch = false;
		ball.Size = Vector3.one.mul(3);
		ball.Position = spot;
		ball.Color = COLORS[index];
		ball.Material = Enum.Material.Neon;
		const light = new Instance("PointLight");
		light.Color = COLORS[index];
		light.Range = 40;
		light.Brightness = 2;
		light.Parent = ball;
		const paper = new Instance("ParticleEmitter");
		paper.Color = new ColorSequence(COLORS[(index + 1) % COLORS.size()], COLORS[(index + 2) % COLORS.size()]);
		paper.Size = new NumberSequence(0.35);
		paper.Rate = 40;
		paper.Lifetime = new NumberRange(3, 5);
		paper.Speed = new NumberRange(6, 12);
		paper.SpreadAngle = new Vector2(180, 180);
		paper.Acceleration = new Vector3(0, -6, 0);
		paper.RotSpeed = new NumberRange(-180, 180);
		paper.Parent = ball;
		ball.Parent = folder;
	});
	folder.Parent = Workspace;
	Debris.AddItem(folder, seconds);
	return folder;
}
