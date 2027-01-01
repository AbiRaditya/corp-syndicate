/** Something small flies through the air, lands, and can be heard. One piece and one ring, used again and again. */

import { isCalm } from "client/combat/comfort";
import { playAt } from "client/combat/sounds";
import { arcAt } from "shared/watch/toss";

const TweenService = game.GetService("TweenService");
const Workspace = game.GetService("Workspace");

const RING_SECONDS = 0.7;
const RING_WIDE = 11;
const LIES_SECONDS = 4;

function piece(name: string, size: Vector3, color: Color3, material: Enum.Material): Part {
	const part = new Instance("Part");
	part.Name = name;
	part.Size = size;
	part.Color = color;
	part.Material = material;
	part.Anchored = true;
	part.CanCollide = false;
	part.CanQuery = false;
	part.CanTouch = false;
	part.CastShadow = false;
	return part;
}

interface Going {
	readonly from: Vector3;
	readonly to: Vector3;
	readonly since: number;
	readonly seconds: number;
}

export class Flight {
	private readonly bolt = piece(
		"Tossed",
		new Vector3(0.5, 0.32, 0.32),
		Color3.fromRGB(214, 184, 108),
		Enum.Material.Metal,
	);
	private readonly ring = piece("Heard", new Vector3(0.05, 1, 1), Color3.fromRGB(255, 226, 168), Enum.Material.Neon);
	private going: Going | undefined;
	private turns = 0;

	constructor() {
		this.ring.Shape = Enum.PartType.Cylinder;
	}

	public start(from: Vector3, to: Vector3, seconds: number): void {
		this.going = { from, to, seconds, since: os.clock() };
		this.bolt.Parent = Workspace;
	}

	public draw(): void {
		const { going } = this;
		if (going === undefined) return;
		const { from, seconds, since, to } = going;
		const share = math.min(1, (os.clock() - since) / seconds);
		this.bolt.CFrame = new CFrame(arcAt(from, to, share).add(new Vector3(0, 0.16, 0))).mul(
			CFrame.Angles(share * 9, share * 5, 0),
		);
		if (share < 1) return;
		this.going = undefined;
		this.turns += 1;
		const turn = this.turns;
		playAt("bolt", to);
		this.spread(to, RING_WIDE);
		task.delay(LIES_SECONDS, () => {
			if (this.turns === turn && this.going === undefined) this.bolt.Parent = undefined;
		});
	}

	/** A ring on the floor: this is where it was loud. */
	public spread(at: Vector3, wide: number): void {
		const { ring } = this;
		ring.CFrame = new CFrame(at.add(new Vector3(0, 0.12, 0))).mul(CFrame.Angles(0, 0, math.pi / 2));
		ring.Size = new Vector3(0.05, 1, 1);
		ring.Transparency = 0.45;
		ring.Parent = Workspace;
		const size = new Vector3(0.05, wide, wide);
		if (isCalm()) ring.Size = size;
		const info = new TweenInfo(RING_SECONDS, Enum.EasingStyle.Quad, Enum.EasingDirection.Out);
		const tween = TweenService.Create(ring, info, { Size: size, Transparency: 1 });
		tween.Completed.Once((state) => {
			if (state === Enum.PlaybackState.Completed) ring.Parent = undefined;
		});
		tween.Play();
	}
}
