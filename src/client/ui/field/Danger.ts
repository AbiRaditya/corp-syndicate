/** Where a hit came from, where the next one will, the sights, and one word beside whoever it is about. */

import { isCalm } from "client/combat/comfort";
import { ALERT, BRASS, IGNITION, IVORY, NIGHT, SHOUT } from "client/ui/family/theme";
import { Stage } from "client/ui/field/Stage";
import { capitals } from "client/ui/letters";
import { move, strike } from "client/ui/motion";
import { CAPSULE, edged, outline, round, words } from "client/ui/plates";

const Debris = game.GetService("Debris");
const Workspace = game.GetService("Workspace");

const STRUCK_SECONDS = 0.7;
/** A word stays this long, and then goes. Parry has to be gone before the next strike. */
const WORD_SECONDS = 0.35;
const GOING_SECONDS = 0.3;
/** Said in orange, because they are bad news. */
const BAD_NEWS = ["Guard broken", "Vest broken", "Interrupted"];

/** Something at the edge of a circle around the middle, turned towards a place in the world. */
function around(stage: Stage, name: string, size: number): Frame {
	const holder = new Instance("Frame");
	holder.Name = name;
	holder.BackgroundTransparency = 1;
	holder.AnchorPoint = new Vector2(0.5, 0.5);
	holder.Position = UDim2.fromScale(0.5, 0.5);
	holder.Size = UDim2.fromOffset(size, size);
	holder.Visible = false;
	holder.Parent = stage.frame;
	return holder;
}

export class Danger {
	private readonly struck: Frame;
	private readonly edge = new Instance("Frame");
	private readonly threat: Frame;
	private readonly dot = new Instance("Frame");
	private readonly cross: TextLabel;
	private struckFrom = Vector3.zero;
	private struckAt = -math.huge;
	private threatFrom = Vector3.zero;
	private threatUntil = 0;

	constructor(private readonly stage: Stage) {
		const { dot, edge } = this;
		this.struck = around(stage, "Struck", 240);
		edge.AnchorPoint = new Vector2(0.5, 0);
		edge.Position = UDim2.fromScale(0.5, 0);
		edge.BackgroundColor3 = IGNITION;
		edge.BorderSizePixel = 0;
		round(edge, CAPSULE);
		outline(edge, NIGHT, 1.5);
		edge.Parent = this.struck;
		// Three strokes that point the way, as on the signs over a road.
		this.threat = around(stage, "Threat", 300);
		[0, 9, 18].forEach((down, index) => {
			for (const side of [-1, 1]) {
				const stroke = new Instance("Frame");
				stroke.AnchorPoint = new Vector2(0.5, 0.5);
				stroke.Position = new UDim2(0.5, side * 9, 0, down);
				stroke.Size = UDim2.fromOffset(26 - index * 4, 5);
				stroke.Rotation = side * 32;
				stroke.BackgroundColor3 = index === 0 ? ALERT : BRASS;
				stroke.BorderSizePixel = 0;
				outline(stroke, NIGHT, 1.5);
				stroke.Parent = this.threat;
			}
		});
		dot.Name = "Sights";
		dot.Size = UDim2.fromOffset(7, 7);
		dot.Position = UDim2.fromScale(0.5, 0.5);
		dot.AnchorPoint = new Vector2(0.5, 0.5);
		dot.BorderSizePixel = 0;
		dot.Visible = false;
		round(dot, CAPSULE);
		outline(dot, NIGHT, 2);
		dot.Parent = stage.frame;
		this.cross = words(stage.frame, "Blocked", 28, SHOUT, ALERT);
		this.cross.Text = "X";
		this.cross.TextXAlignment = Enum.TextXAlignment.Center;
		this.cross.Size = UDim2.fromOffset(30, 30);
		this.cross.Position = dot.Position;
		this.cross.AnchorPoint = dot.AnchorPoint;
		this.cross.Visible = false;
		edged(this.cross);
	}

	/** A mark at the edge of the middle, on the side the hit came from. */
	public struckBy(from: Vector3, heavy: boolean): void {
		this.struckFrom = from;
		this.struckAt = os.clock();
		this.edge.Size = UDim2.fromOffset(heavy ? 104 : 68, heavy ? 11 : 7);
	}

	/** Somebody behind you is about to strike. */
	public warn(from: Vector3, seconds: number): void {
		this.threatFrom = from;
		this.threatUntil = os.clock() + seconds;
	}

	public aim(shown: boolean, blocked: boolean, color = IVORY): void {
		this.dot.Visible = shown && !blocked;
		this.dot.BackgroundColor3 = color;
		this.cross.Visible = shown && blocked;
	}

	public step(): void {
		const now = os.clock();
		const camera = Workspace.CurrentCamera;
		const { struck, threat } = this;
		const age = now - this.struckAt;
		struck.Visible = age < STRUCK_SECONDS;
		threat.Visible = now < this.threatUntil;
		if (camera === undefined) return;
		const turnTo = (holder: Frame, from: Vector3) => {
			const way = camera.CFrame.VectorToObjectSpace(from);
			holder.Rotation = math.deg(math.atan2(way.X, -way.Z));
		};
		if (threat.Visible) turnTo(threat, this.threatFrom);
		if (!struck.Visible) return;
		turnTo(struck, this.struckFrom);
		this.edge.BackgroundTransparency = (age / STRUCK_SECONDS) ** 2;
	}

	/** Parry, blocked, off balance: beside the contact, never across a face. */
	public say(who: BasePart | undefined, word: string): void {
		if (who === undefined) return;
		const large = word.sub(-1) === "!";
		const sign = new Instance("BillboardGui");
		sign.Name = "Word";
		sign.Size = UDim2.fromOffset(200, 54);
		sign.StudsOffset = new Vector3(-2.6, 0.2, 0);
		sign.AlwaysOnTop = true;
		sign.LightInfluence = 0;
		sign.Adornee = who;
		const card = new Instance("Frame");
		card.BackgroundTransparency = 1;
		card.Size = UDim2.fromScale(1, 1);
		card.Rotation = -7;
		card.Parent = sign;
		const size = (large ? 34 : 24) * (this.stage.small ? 0.8 : 1);
		const label = words(card, "Word", size, SHOUT, BAD_NEWS.includes(word) ? ALERT : IVORY);
		label.TextXAlignment = Enum.TextXAlignment.Center;
		label.Size = UDim2.fromScale(1, 1);
		label.Text = capitals(word);
		const edge = edged(label, large ? 1.9 : 1.4);
		const stroke = new Instance("Frame");
		stroke.AnchorPoint = new Vector2(0.5, 0);
		stroke.Position = new UDim2(0.5, 8, 0.5, size * 0.46);
		stroke.Size = UDim2.fromOffset(size * 2.7, large ? 4 : 3);
		stroke.BackgroundColor3 = BRASS;
		stroke.BorderSizePixel = 0;
		stroke.Visible = large;
		stroke.Parent = card;
		sign.Parent = this.stage.gui;
		strike(card, 1.6);
		task.delay(WORD_SECONDS, () => {
			if (isCalm()) {
				sign.Destroy();
				return;
			}
			move(label, "fade", { TextTransparency: 1 });
			move(edge, "fade", { Transparency: 1 });
			move(stroke, "fade", { BackgroundTransparency: 1 });
		});
		Debris.AddItem(sign, WORD_SECONDS + GOING_SECONDS);
	}
}
