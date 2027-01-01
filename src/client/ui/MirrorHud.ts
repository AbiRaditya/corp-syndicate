/**
 * The mirror over the windshield. Whoever is after you is in it: where behind
 * you, how near, and how much nerve is left. Bigger is nearer, lamps on and a
 * word mean he is coming, a question mark means he has lost sight of you.
 */

import { BRASS, CREAM, FRAME, HEADING, INK, isCompact } from "client/ui/family/theme";
import { openScreen } from "client/ui/curtain";
import { edged, outline, round, words } from "client/ui/plates";
import { Sign } from "shared/chase/wire";

const Players = game.GetService("Players");

export interface Follower {
	readonly id: number;
	readonly color: Color3;
	/** Ahead of you and to your right, in studs. */
	readonly front: number;
	readonly right: number;
	readonly sign: Sign;
	readonly nerve: number;
}

const MOST_NERVE = 4;
/** A car this near fills the glass. */
const FILLS = 17;
const LEAST = 0.3;
/** How far to the side the glass still shows, as a share of how far behind. */
const WIDE = 0.55;
const SINKS = 6;

/** The same metres as on every other sign. */
const METRES = 1 / 3;
const WORDS: Partial<Record<Sign, string>> = {
	warns: "Here he comes!",
	charges: "Here he comes!",
	blocks: "In front!",
	dazed: "Off the road!",
	searches: "?",
};

/** Next to you or further on, where no mirror shows him. */
function isBeside({ front, right }: Follower): boolean {
	return front > 4 || math.abs(right) > math.max(9, -front * 1.4);
}

interface Face {
	readonly frame: Frame;
	readonly body: ReadonlyArray<Frame>;
	readonly lamps: ReadonlyArray<Frame>;
	readonly word: TextLabel;
	readonly pips: ReadonlyArray<Frame>;
	x: number;
	size: number;
	/** Since when he has given up. */
	goneAt?: number;
}

function block(parent: Instance, color: Color3, x: number, y: number, width: number, height: number): Frame {
	const frame = new Instance("Frame");
	frame.BackgroundColor3 = color;
	frame.BorderSizePixel = 0;
	frame.Position = UDim2.fromScale(x, y);
	frame.Size = UDim2.fromScale(width, height);
	frame.Parent = parent;
	return frame;
}

const DARK_LAMP = Color3.fromRGB(150, 138, 112);
const LIT_LAMP = Color3.fromRGB(255, 244, 196);

export class MirrorHud {
	private readonly gui = new Instance("ScreenGui");
	private readonly glass = new Instance("CanvasGroup");
	private readonly rim = new Instance("Frame");
	private readonly faces = new Map<number, Face>();
	private shown: ReadonlyArray<Follower> = [];

	constructor() {
		const { gui, glass, rim } = this;
		gui.Name = "MirrorHud";
		gui.ResetOnSpawn = false;
		gui.ScreenInsets = Enum.ScreenInsets.DeviceSafeInsets;
		gui.Enabled = false;
		rim.Name = "Rim";
		rim.AnchorPoint = new Vector2(0.5, 0);
		rim.BackgroundColor3 = FRAME;
		rim.BorderSizePixel = 0;
		rim.Parent = gui;
		round(rim, 16);
		outline(rim, BRASS, 1.5).Transparency = 0.35;
		glass.Name = "Glass";
		glass.BackgroundColor3 = Color3.fromRGB(64, 66, 78);
		glass.BorderSizePixel = 0;
		glass.Position = UDim2.fromOffset(4, 4);
		glass.Size = new UDim2(1, -8, 1, -8);
		glass.Parent = rim;
		round(glass, 12);
		// The road behind, running together in the distance.
		const road = block(glass, Color3.fromRGB(44, 44, 52), 0, 0.42, 1, 0.58);
		road.Name = "Road";
		block(glass, Color3.fromRGB(120, 116, 120), 0, 0.4, 1, 0.03).Name = "Horizon";
		this.layout();
		gui.GetPropertyChangedSignal("AbsoluteSize").Connect(() => this.layout());
		gui.Parent = Players.LocalPlayer.WaitForChild("PlayerGui");
	}

	private layout(): void {
		const small = isCompact(this.gui.AbsoluteSize);
		this.rim.Size = small ? UDim2.fromOffset(216, 62) : UDim2.fromOffset(330, 92);
		this.rim.Position = new UDim2(0.5, 0, 0, small ? 52 : 76);
	}

	private faceOf({ id, color }: Follower): Face {
		const known = this.faces.get(id);
		if (known !== undefined) return known;
		const frame = new Instance("Frame");
		frame.Name = "Car";
		frame.AnchorPoint = new Vector2(0.5, 1);
		frame.BackgroundTransparency = 1;
		frame.Parent = this.glass;
		const shape = new Instance("UIAspectRatioConstraint");
		shape.AspectRatio = 1.35;
		shape.Parent = frame;
		const roof = block(frame, color, 0.2, 0.08, 0.6, 0.4);
		const pane = block(frame, Color3.fromRGB(150, 164, 176), 0.27, 0.16, 0.46, 0.24);
		const hood = block(frame, color, 0.04, 0.42, 0.92, 0.42);
		const grille = block(frame, Color3.fromRGB(196, 190, 178), 0.36, 0.5, 0.28, 0.26);
		const bumper = block(frame, Color3.fromRGB(206, 200, 188), 0, 0.8, 1, 0.1);
		const tires = [block(frame, INK, 0.08, 0.88, 0.16, 0.12), block(frame, INK, 0.76, 0.88, 0.16, 0.12)];
		round(roof, 4);
		round(hood, 4);
		round(bumper, 2);
		const lamps = [0.1, 0.72].map((x) => {
			const lamp = block(frame, DARK_LAMP, x, 0.5, 0.18, 0.25);
			round(lamp, new UDim(0.5, 0));
			outline(lamp, LIT_LAMP, 0);
			return lamp;
		});
		const word = words(this.rim, "Word", 15, HEADING, CREAM);
		word.AnchorPoint = new Vector2(0.5, 0);
		word.TextXAlignment = Enum.TextXAlignment.Center;
		word.AutomaticSize = Enum.AutomaticSize.XY;
		word.ZIndex = 4;
		edged(word);
		const row = new Instance("Frame");
		row.Name = "Nerve";
		row.BackgroundTransparency = 1;
		row.AnchorPoint = new Vector2(0.5, 0);
		row.Position = UDim2.fromScale(0.5, -0.16);
		row.Size = UDim2.fromScale(1, 0.1);
		row.Parent = frame;
		const pips = new Array<Frame>();
		for (let i = 0; i < MOST_NERVE; i++) pips.push(block(row, BRASS, i * 0.26, 0, 0.2, 1));
		const face: Face = {
			frame,
			body: [roof, pane, hood, grille, bumper, ...tires],
			lamps,
			word,
			pips,
			x: 0.5,
			size: LEAST,
		};
		this.faces.set(id, face);
		return face;
	}

	/** Nobody after you: no mirror. */
	public show(followers: ReadonlyArray<Follower> | undefined, dt: number): void {
		const now = os.clock();
		const shown = followers ?? [];
		this.shown = shown;
		for (const [id, face] of this.faces) {
			if (shown.some((each) => each.id === id)) continue;
			face.frame.Destroy();
			face.word.Destroy();
			this.faces.delete(id);
		}
		this.place(shown, dt);
		let any = false;
		for (const follower of shown) if (this.draw(follower, now)) any = true;
		openScreen(this.gui, any);
	}

	/** Where in the glass he belongs, and how big. Two of them never stand in each other. */
	private place(shown: ReadonlyArray<Follower>, dt: number): void {
		const ease = 1 - math.exp(-12 * dt);
		const spots = shown.map((each) => {
			const { front, right } = each;
			const far = math.sqrt(front * front + right * right);
			const size = math.clamp(FILLS / math.max(FILLS, far), LEAST, 1);
			const across = math.clamp(right / math.max(7, -front * WIDE + 5), -1, 1);
			return { face: this.faceOf(each), size, x: isBeside(each) ? (right < 0 ? 0.1 : 0.9) : 0.5 + across * 0.33 };
		});
		spots.sort((a, b) => a.x < b.x);
		for (let i = 1; i < spots.size(); i++) {
			const room = 0.07 + 0.13 * (spots[i].size + spots[i - 1].size);
			const short = room - (spots[i].x - spots[i - 1].x);
			if (short <= 0) continue;
			spots[i].x = math.min(0.92, spots[i].x + short / 2);
			spots[i - 1].x = math.max(0.08, spots[i].x - room);
		}
		for (const { face, size, x } of spots) {
			face.x += (x - face.x) * ease;
			face.size += (size - face.size) * ease;
		}
	}

	/** Whether somebody nearer, or with something to say, already writes in the same spot. */
	private beside({ id, front, right }: Follower, face: Face): boolean {
		const far = front * front + right * right;
		return this.shown.some((other) => {
			if (other.id === id) return false;
			const nearer = other.front * other.front + other.right * other.right < far;
			return math.abs(this.faceOf(other).x - face.x) < 0.26 && (nearer || WORDS[other.sign] !== undefined);
		});
	}

	private draw(follower: Follower, now: number): boolean {
		const face = this.faceOf(follower);
		const { front, right, sign, nerve } = follower;
		const gone = sign === "gone";
		face.goneAt = gone ? (face.goneAt ?? now) : undefined;
		const since = face.goneAt !== undefined ? now - face.goneAt : 0;
		const beside = isBeside(follower);
		face.frame.Position = UDim2.fromScale(face.x, 0.5 + face.size * 0.46 + (gone ? since / SINKS : 0));
		face.frame.Size = UDim2.fromScale(1, 0.26 + face.size * 0.58);
		const hidden = gone ? math.min(1, since / 2.5) : sign === "searches" ? 0.55 : 0;
		for (const part of face.body) part.BackgroundTransparency = hidden;
		const coming = sign === "warns" || sign === "charges";
		const lit = coming && (sign === "charges" || now % 0.16 < 0.1);
		for (const lamp of face.lamps) {
			lamp.BackgroundColor3 = lit ? LIT_LAMP : DARK_LAMP;
			lamp.BackgroundTransparency = hidden;
			const glow = lamp.FindFirstChildOfClass("UIStroke");
			if (glow !== undefined) glow.Thickness = lit ? 3 + face.size * 3 : 0;
		}
		face.pips.forEach((pip, index) => (pip.BackgroundTransparency = index < nerve && !gone ? 0 : 0.85));
		const metres = `${math.floor(math.sqrt(front * front + right * right) * METRES + 0.5)} m`;
		const arrow = beside ? (right < 0 ? "◀ " : " ▶") : "";
		const text = WORDS[sign] ?? metres;
		face.word.Text = gone ? (since < 2.5 ? "Gone!" : "") : right < 0 ? arrow + text : text + arrow;
		// Two words on top of each other say nothing. The nearer one speaks, unless the other has news.
		const other = this.beside(follower, face);
		if (other && WORDS[sign] === undefined) face.word.Text = "";
		face.word.TextColor3 = coming || sign === "blocks" ? Color3.fromRGB(255, 176, 130) : CREAM;
		face.word.TextSize = coming ? 20 : 15;
		face.word.Position = new UDim2(face.x, 0, 1, 2);
		return since < 3;
	}
}
