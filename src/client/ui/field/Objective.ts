/** The dispatch sign: what to do now, for which job, and whether anybody knows yet. */

import { BODY, BRASS, EMBER, ENAMEL, GAUGE, HEADING, IVORY, STRONG } from "client/ui/family/theme";
import { Stage } from "client/ui/field/Stage";
import { capitals } from "client/ui/letters";
import { strike, unfold } from "client/ui/motion";
import { capsule, fins, icon, measured, rim, round, showIcon, words } from "client/ui/plates";
import { onlyCounts } from "shared/ui/headline";

/** Longer than this is a sentence, and is set like one. */
const SHORT = 28;
/** And a name longer than this is set smaller. */
const LONG = 24;
const PAD = { x: 22, y: 7 };
const SETTLED = 0.3;

/** Quiet, and out of sight as well, or loud. */
export type Mood = "quiet" | "hidden" | "loud";

/** The speaker beside the word, in pixels. */
const SIGN = 18;

export class Objective {
	public readonly frame: Frame;
	private readonly title: TextLabel;
	private readonly under: TextLabel;
	private readonly tab: Frame;
	private readonly sign: Frame;
	private readonly word: TextLabel;
	private readonly wings: ReadonlyArray<Frame>;
	private mood: Mood | undefined;
	private wide = 420;

	constructor(private readonly stage: Stage) {
		this.frame = capsule(stage.frame, "Objective", false, 24);
		this.wings = [fins(this.frame, "left"), fins(this.frame, "right")];
		this.title = words(this.frame, "Title", 22, HEADING);
		this.under = words(this.frame, "Under", 14, STRONG, BRASS);
		for (const label of [this.title, this.under]) {
			label.TextXAlignment = Enum.TextXAlignment.Center;
			label.TextWrapped = true;
		}
		this.tab = new Instance("Frame");
		this.tab.Name = "Mood";
		this.tab.BorderSizePixel = 0;
		this.tab.AnchorPoint = new Vector2(0.5, 0);
		this.tab.ZIndex = 2;
		rim(this.tab, 15, false);
		this.sign = icon(this.tab, "quiet", 18, IVORY, ENAMEL);
		this.sign.Position = new UDim2(0, 13, 0.5, -9);
		this.sign.ZIndex = 2;
		this.word = words(this.tab, "Word", 17, GAUGE);
		this.word.Position = UDim2.fromOffset(37, 0);
		this.word.Size = new UDim2(1, -40, 1, 0);
		this.word.ZIndex = 2;
		this.tab.Parent = this.frame;
		this.tab.Visible = false;
	}

	public say(title: string, under: string): void {
		const short = title.size() <= SHORT;
		const said = short ? capitals(title) : title;
		if (said === this.title.Text && under === this.under.Text) return;
		const fresh = !onlyCounts(this.title.Text, said);
		this.title.Text = said;
		this.under.Text = under;
		this.layout(this.wide);
		if (!fresh || !this.frame.Visible) return;
		unfold(this.frame);
		// Letters that were still loading have their real size by now.
		task.delay(SETTLED, () => this.layout(this.wide));
	}

	/** A closed speaker while nobody knows, and an open one with the word beside it once they do. */
	public setMood(mood: Mood | undefined): void {
		if (mood === this.mood) return;
		const turned = this.mood !== undefined && mood === "loud";
		this.mood = mood;
		this.tab.Visible = mood !== undefined;
		if (mood === undefined) return;
		const loud = mood === "loud";
		const behind = loud ? EMBER : ENAMEL;
		this.tab.BackgroundColor3 = behind;
		this.word.Text = loud ? "LOUD" : mood === "hidden" ? "OUT OF SIGHT" : "QUIET";
		showIcon(this.sign, loud ? "loud" : "quiet", IVORY, behind);
		this.layoutTab();
		if (turned) strike(this.tab, 1.7);
	}

	/** As wide as its words, up to `most`. */
	public layout(most: number): void {
		this.wide = most;
		const { small, zoom } = this.stage;
		const short = this.title.Text.size() <= SHORT;
		const size = small ? 17 : short ? (this.title.Text.size() > LONG ? 21 : 27) : 21;
		this.title.FontFace = short ? HEADING : STRONG;
		this.title.TextSize = size;
		const weight = this.title.FindFirstChildOfClass("UIStroke");
		if (weight !== undefined) weight.Enabled = short;
		this.under.TextSize = small ? 15 : 18;
		this.under.FontFace = small ? BODY : STRONG;
		const room = most - PAD.x * 2;
		const title = measured(this.title, room, zoom);
		const under = measured(this.under, room, zoom);
		const lead = title.Y + (short && title.Y > 0 ? 2 : 0);
		const pad = small ? 5 : PAD.y;
		const inside = math.max(title.X, under.X, 90);
		this.frame.Size = UDim2.fromOffset(math.min(most, inside + PAD.x * 2), lead + under.Y + pad * 2);
		// Sign letters sit high in their line.
		this.title.Position = UDim2.fromOffset(PAD.x, pad + (short ? 3 : 0));
		this.title.Size = new UDim2(1, -PAD.x * 2, 0, lead);
		this.under.Position = UDim2.fromOffset(PAD.x, pad + lead);
		this.under.Size = new UDim2(1, -PAD.x * 2, 0, under.Y);
		this.layoutTab();
		for (const wing of this.wings) wing.Visible = !small;
		round(this.frame, small ? 20 : 24);
	}

	private layoutTab(): void {
		const { small } = this.stage;
		const loud = this.mood === "loud";
		const wide = this.mood === "hidden" ? 172 : loud ? 128 : 116;
		const tall = small ? 28 : loud ? 38 : 34;
		this.tab.Size = UDim2.fromOffset(small ? wide - 12 : wide, tall);
		this.tab.Position = new UDim2(0.5, 0, 1, small ? 4 : -2);
		const letters = small ? 17 : loud ? 27 : 20;
		this.word.TextSize = letters;
		// Sign and word stand in the middle together.
		const inside = SIGN + 7 + measured(this.word, wide, this.stage.zoom).X;
		const left = math.floor((this.tab.Size.X.Offset - inside) / 2);
		this.sign.Position = new UDim2(0, left, 0.5, -SIGN / 2);
		this.word.Position = UDim2.fromOffset(left + SIGN + 7, 0);
		this.word.Size = new UDim2(1, 0, 1, 0);
	}
}
