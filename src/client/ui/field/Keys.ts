/** Which keys do what here, in one strip at the corner. A key somebody has used a few times is known, and leaves. */

import { STRONG } from "client/ui/family/theme";
import { Stage } from "client/ui/field/Stage";
import { arrive } from "client/ui/motion";
import { capsule, keyCap, words } from "client/ui/plates";

const UserInputService = game.GetService("UserInputService");

/**
 * Where the Boss is, as far as the controls go. A quiet job is one without fighting, and sneaking is what comes before
 * a fight that nobody has to start. At the bag there is somebody to hit, and nobody to be afraid of.
 */
export type Setting = "fight" | "sneak" | "quiet job" | "home" | "bag" | "strip" | "wheel" | "rolling";
type Input = Enum.KeyCode | Enum.UserInputType;
/** What stands on the key, what it does, and what counts as having used it. */
type Hint = readonly [cap: string, does: string, input?: Input, other?: Input];

const { KeyCode, UserInputType } = Enum;
const CLICK = UserInputType.MouseButton1;
const OTHER = UserInputType.MouseButton2;
const ORDERS: Hint = ["1 / 2", "Orders", KeyCode.One, KeyCode.Two];
const RUN: Hint = ["Shift", "Run", KeyCode.LeftShift];
const RAIDS: Hint = ["T", "Raids", KeyCode.T];
const STRIKE: Hint = ["LMB", "Strike", CLICK];
const STEP: Hint = ["F", "Step", KeyCode.F];
const HAND: Hint = ["Space", "Handbrake", KeyCode.Space];
const STEER: Hint = ["A D", "Steer", KeyCode.A, KeyCode.D];
const HINTS: Record<Setting | "gun" | "order", ReadonlyArray<Hint>> = {
	fight: [STRIKE, ["RMB", "Guard", OTHER], STEP, RUN, ORDERS],
	sneak: [["Z", "Toss", KeyCode.Z], ["Shift", "Run, and be heard", KeyCode.LeftShift], STRIKE, ORDERS],
	gun: [
		["LMB", "Fire", CLICK],
		["RMB", "Aim", OTHER],
		["R", "Reload", KeyCode.R],
		["Q", "Shoulder", KeyCode.Q],
		["V", "Holster", KeyCode.V],
	],
	"quiet job": [RUN, ORDERS, ["G", "Regroup", KeyCode.G]],
	home: [RUN, ORDERS, RAIDS],
	bag: [STRIKE, STEP],
	strip: [RUN, RAIDS],
	wheel: [
		["W", "Gas", KeyCode.W],
		["S", "Brake, reverse", KeyCode.S],
		STEER,
		HAND,
		["H L", "Horn, lights", KeyCode.H, KeyCode.L],
	],
	/** A car without an engine has no gas, and nothing to back up with. */
	rolling: [["S", "Brake", KeyCode.S], STEER, HAND],
	/** Fighting waits while an order is being aimed, so its keys are not shown either. */
	order: [
		["LMB", "Choose"],
		["RMB", "Never mind"],
	],
};
const MOST = 5;
/** Used this often, a key is known for good. */
const KNOWN_AFTER = 3;
/** Nobody has to read for longer than this, whether they have tried it or not. */
const SHOWN_SECONDS = 14;
const SHOWN_TIMES = 3;
const PATIENCE = 45;
const SIZE = 15;

export class Keys {
	public readonly frame: Frame;
	private readonly rows = new Array<{ row: Frame; cap: TextLabel; word: TextLabel }>();
	private readonly used = new Map<string, number>();
	private readonly seen = new Map<string, number>();
	private which: keyof typeof HINTS | undefined;
	private since = 0;
	private until: number | undefined;
	private pressedAt = 0;

	constructor(stage: Stage) {
		this.frame = capsule(stage.frame, "Keys", false, 20);
		this.frame.AnchorPoint = new Vector2(1, 1);
		this.frame.AutomaticSize = Enum.AutomaticSize.X;
		this.frame.Size = UDim2.fromOffset(0, 42);
		this.frame.Visible = false;
		const inside = new Instance("UIPadding");
		inside.PaddingLeft = new UDim(0, 14);
		inside.PaddingRight = new UDim(0, 16);
		inside.Parent = this.frame;
		this.across(this.frame, 16);
		for (let index = 0; index < MOST; index++) {
			const row = new Instance("Frame");
			row.Name = `Hint${index + 1}`;
			row.BackgroundTransparency = 1;
			row.LayoutOrder = index;
			row.AutomaticSize = Enum.AutomaticSize.X;
			row.Size = UDim2.fromScale(0, 1);
			this.across(row, 7);
			const cap = keyCap(row, "", SIZE);
			const word = words(row, "Word", SIZE + 1, STRONG);
			word.LayoutOrder = 1;
			word.AutomaticSize = Enum.AutomaticSize.X;
			word.Size = UDim2.fromScale(0, 1);
			row.Parent = this.frame;
			this.rows.push({ row, cap, word });
		}
		UserInputService.InputBegan.Connect(({ KeyCode: key, UserInputType: kind }) => {
			this.pressedAt = os.clock();
			if (this.which === undefined || !this.frame.Visible) return;
			for (const [cap, , input, other] of HINTS[this.which]) {
				if (input === undefined || (input !== key && input !== kind && other !== key)) continue;
				this.used.set(cap, (this.used.get(cap) ?? 0) + 1);
				if (this.used.get(cap) === KNOWN_AFTER) this.fill();
			}
		});
	}

	private across(parent: Instance, gap: number): void {
		const list = new Instance("UIListLayout");
		list.FillDirection = Enum.FillDirection.Horizontal;
		list.VerticalAlignment = Enum.VerticalAlignment.Center;
		list.SortOrder = Enum.SortOrder.LayoutOrder;
		list.Padding = new UDim(0, gap);
		list.Parent = parent;
	}

	/** What is still new to them. */
	private fresh(): ReadonlyArray<Hint> {
		if (this.which === undefined) return [];
		return HINTS[this.which].filter(([cap]) => (this.used.get(cap) ?? 0) < KNOWN_AFTER);
	}

	private fill(): void {
		const list = this.fresh();
		this.rows.forEach(({ row, cap, word }, index) => {
			const hint = list[index] as Hint | undefined;
			row.Visible = hint !== undefined;
			if (hint !== undefined) [cap.Text, word.Text] = hint;
		});
	}

	public show(which: keyof typeof HINTS, away: boolean): void {
		const now = os.clock();
		if (which !== this.which) {
			this.which = which;
			this.since = now;
			const times = this.seen.get(which) ?? 0;
			this.seen.set(which, times + 1);
			this.until = times < SHOWN_TIMES || which === "order" ? undefined : 0;
			this.fill();
		}
		// They wait for somebody whose hands are on the keys: loading takes a while.
		const begun = this.pressedAt > this.since || now - this.since > PATIENCE;
		if (this.until === undefined && !away && begun) this.until = now + SHOWN_SECONDS;
		const shown = !away && this.fresh().size() > 0 && (this.until === undefined || now < this.until);
		if (shown && !this.frame.Visible) arrive(this.frame);
		this.frame.Visible = shown;
	}
}
