/**
 * A ring over a rival's head: what is left of their balance. It is only there
 * once somebody has worn it down, and it flashes when the next heavy strike
 * would be the end of it.
 */

import { isCalm } from "client/combat/comfort";
import { FighterView } from "client/world";

const Players = game.GetService("Players");
const RunService = game.GetService("RunService");

const FULL = Color3.fromRGB(255, 236, 196);
const LOW = Color3.fromRGB(255, 112, 64);
const GONE = Color3.fromRGB(30, 28, 30);
const WHITE = new Color3(1, 1, 1);
/** Short pieces side by side, so it reads at a glance and on a small screen. */
const PIECES = 12;
const ACROSS = 46;
const CATCHES_UP = 14;

interface Ring {
	readonly gui: BillboardGui;
	/** Clockwise from the top. */
	readonly pieces: ReadonlyArray<Frame>;
	readonly scale: UIScale;
	shown: number;
	left: number;
}

function build(head: BasePart): Ring {
	const gui = new Instance("BillboardGui");
	gui.Name = "Balance";
	gui.Size = UDim2.fromOffset(ACROSS + 16, ACROSS + 16);
	// Above the name.
	gui.StudsOffsetWorldSpace = new Vector3(0, 4, 0);
	gui.AlwaysOnTop = true;
	gui.LightInfluence = 0;
	gui.MaxDistance = 60;
	gui.Adornee = head;
	const middle = new Instance("Frame");
	middle.Size = UDim2.fromOffset(ACROSS, ACROSS);
	middle.AnchorPoint = new Vector2(0.5, 0.5);
	middle.Position = UDim2.fromScale(0.5, 0.5);
	middle.BackgroundTransparency = 1;
	middle.Parent = gui;
	const scale = new Instance("UIScale");
	scale.Parent = middle;
	const pieces = new Array<Frame>();
	for (let i = 0; i < PIECES; i++) {
		const angle = ((i + 0.5) / PIECES) * math.pi * 2;
		const piece = new Instance("Frame");
		piece.AnchorPoint = new Vector2(0.5, 0.5);
		piece.Position = UDim2.fromScale(0.5 + math.sin(angle) * 0.42, 0.5 - math.cos(angle) * 0.42);
		piece.Size = UDim2.fromOffset(9, 6);
		piece.Rotation = math.deg(angle);
		piece.BorderSizePixel = 0;
		const corner = new Instance("UICorner");
		corner.CornerRadius = new UDim(0, 2);
		corner.Parent = piece;
		const edge = new Instance("UIStroke");
		edge.Color = GONE;
		edge.Thickness = 1;
		edge.Parent = piece;
		piece.Parent = middle;
		pieces.push(piece);
	}
	gui.Parent = Players.LocalPlayer.FindFirstChild("PlayerGui");
	return { gui, pieces, scale, shown: 1, left: 1 };
}

export class BalanceRings {
	private readonly rings = new Map<string, Ring>();

	constructor() {
		RunService.RenderStepped.Connect((dt) => this.draw(dt));
	}

	public refresh(fighters: ReadonlyArray<FighterView>): void {
		const present = new Set<string>();
		for (const { balance, down, encounter, id, mine, model } of fighters) {
			const head = model?.FindFirstChild("Head");
			if (mine || down || encounter === 0 || balance >= 1 || head?.IsA("BasePart") !== true) continue;
			present.add(id);
			let ring = this.rings.get(id);
			if (ring === undefined || ring.gui.Adornee !== head) {
				ring?.gui.Destroy();
				ring = build(head);
				this.rings.set(id, ring);
			}
			ring.left = balance;
		}
		for (const [id, ring] of this.rings) {
			if (present.has(id)) continue;
			ring.gui.Destroy();
			this.rings.delete(id);
		}
	}

	private draw(dt: number): void {
		for (const [, ring] of this.rings) {
			ring.shown += (ring.left - ring.shown) * (1 - math.exp(-CATCHES_UP * dt));
			this.paint(ring);
		}
	}

	private paint({ pieces, scale, shown, left }: Ring): void {
		const reeling = left <= 0;
		const beat = isCalm() ? 1 : 0.5 + 0.5 * math.sin(os.clock() * 16);
		const color = reeling ? LOW.Lerp(WHITE, beat * 0.7) : LOW.Lerp(FULL, shown);
		pieces.forEach((piece, i) => {
			const lit = reeling || i < shown * PIECES - 0.25;
			piece.BackgroundColor3 = lit ? color : GONE;
			piece.BackgroundTransparency = lit ? 0 : 0.45;
		});
		scale.Scale = reeling && !isCalm() ? 1.15 + beat * 0.15 : 1;
	}
}
