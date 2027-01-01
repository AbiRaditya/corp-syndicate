/** Short notices, what people say, and the few buttons that only matter in the seconds before a raid. */

import { BODY, STRONG } from "client/ui/family/theme";
import { isTouch, Stage } from "client/ui/field/Stage";
import { arrive } from "client/ui/motion";
import { capsule, fins, plate, words } from "client/ui/plates";
import { piecesOf } from "shared/ui/speech";

const NOTICE_SECONDS = 4;
/** Long enough for a slow reader on a small screen. */
const READ_SECONDS = 1.2;
const READ_PER_LETTER = 0.035;
const GLANCE_SECONDS = 2.2;
/** After this long they say it anyway: it may be about the work. */
const MOST_HUSHED_SECONDS = 10;
/** Names in brass, inside a line of speech. */
const NAME_COLOR = "#f6bf55";
/** Room at both ends of a capsule. */
const PAD = 24;

/** One breath of what somebody says. */
interface Piece {
	readonly text: string;
	/** More of the same. It waits until the one before has been read. */
	readonly goesOn: boolean;
}

/** As many letters as two lines have room for. */
const TWO_LINES = { small: 56, large: 118 };

/** A capsule that is as large as the words in it. */
class Sign {
	public readonly frame: Frame;
	private readonly label: TextLabel;
	private readonly wings: ReadonlyArray<Frame>;
	private most = 400;
	private bounds = Vector2.zero;

	constructor(
		private readonly stage: Stage,
		name: string,
	) {
		this.frame = capsule(stage.frame, name, false, 22);
		this.frame.Visible = false;
		this.wings = [fins(this.frame, "left"), fins(this.frame, "right")];
		this.label = words(this.frame, "Words", 18, STRONG);
		this.label.RichText = true;
		this.label.TextWrapped = true;
		this.label.TextXAlignment = Enum.TextXAlignment.Center;
		this.label.Position = UDim2.fromOffset(PAD, 0);
		this.label.Size = new UDim2(1, -PAD * 2, 1, 0);
		// Words that were still loading change their size once.
		this.label.GetPropertyChangedSignal("TextBounds").Connect(() => {
			if (this.label.TextBounds.sub(this.bounds).Magnitude > 1) this.fit();
		});
	}

	public place(at: UDim2, most: number, size: number, winged: boolean): void {
		this.frame.Position = at;
		this.most = most;
		this.label.TextSize = size;
		for (const wing of this.wings) wing.Visible = winged;
		this.fit();
	}

	public say(text: string): void {
		this.label.Text = text;
		this.fit();
		if (!this.frame.Visible) arrive(this.frame, new Vector2(0, 10));
		this.frame.Visible = true;
	}

	private fit(): void {
		const { frame, label, most } = this;
		// All the width there is, to see how much of it the words take.
		frame.Size = UDim2.fromOffset(most, 200);
		this.bounds = label.TextBounds;
		// Letters are measured as they are drawn, and the glass is larger on a large screen.
		const { X, Y } = this.bounds.div(this.stage.zoom);
		const tall = label.TextSize * 1.9;
		frame.Size = UDim2.fromOffset(math.min(most, X + PAD * 2 + 4), math.max(tall, Y + label.TextSize * 0.8));
	}
}

export class AlertButtons {
	private readonly stage = new Stage("Alerts", 2);
	/** Below the menus, so nobody talks over a page. Alarms stay above them. */
	private readonly speech = new Stage("Speech");
	private readonly notice = new Sign(this.stage, "Notice");
	private readonly alarm = capsule(this.stage.frame, "Alarm", true, 22);
	private noticeId = 0;
	private readonly caption = new Sign(this.speech, "Caption");
	/** Lines still to be shown, so nobody is cut off by the next one. */
	private readonly lines = new Array<Piece>();
	private speaking = false;
	/** In the middle of a fight on a small screen, talk can wait. */
	private hushed = false;
	/** Set once the Boss has answered, so the question does not come back. */
	private answered = false;
	/** Raiders switch to the other way in while preparing. */
	public readonly entry: TextButton;
	public onDefend: () => void = () => {};

	constructor() {
		this.entry = plate(this.stage.frame, "Entry", "", 17).button;
		this.entry.AnchorPoint = new Vector2(0.5, 0);
		this.entry.Position = new UDim2(0.5, 0, 0, 126);
		this.entry.Size = UDim2.fromOffset(330, 44);
		this.entry.Visible = false;

		this.alarm.AnchorPoint = new Vector2(0.5, 0);
		this.alarm.Position = new UDim2(0.5, 0, 0, 82);
		this.alarm.Size = UDim2.fromOffset(382, 136);
		this.alarm.Visible = false;
		const warning = words(this.alarm, "Warning", 15, BODY);
		warning.Position = UDim2.fromOffset(20, 12);
		warning.Size = new UDim2(1, -40, 0, 58);
		warning.TextWrapped = true;
		warning.Text =
			"Fight beside your guards and any you can't carry out in 30 seconds may die. Stay away and they only get hurt.";
		const join = plate(this.alarm, "Join", "Defend it myself", 17);
		join.setMain(true);
		join.button.Position = UDim2.fromOffset(16, 76);
		join.button.Size = UDim2.fromOffset(170, 44);
		join.button.Activated.Connect(() => {
			this.answered = true;
			this.onDefend();
		});
		const { button: stay } = plate(this.alarm, "Stay", "Leave it to them", 17);
		stay.Position = UDim2.fromOffset(196, 76);
		stay.Size = UDim2.fromOffset(170, 44);
		stay.Activated.Connect(() => (this.answered = true));

		this.notice.frame.AnchorPoint = new Vector2(0.5, 0);
		// Low, like subtitles: the top is where signs and landmarks are.
		this.caption.frame.AnchorPoint = new Vector2(0.5, 1);
		this.stage.onLayout(() => this.place());
		this.speech.onLayout(() => this.place());
	}

	public setEntry(entry: "street" | "lane" | undefined): void {
		this.entry.Visible = entry !== undefined;
		this.entry.Text = entry === "lane" ? "By the service lane. Switch" : "By the main road. Switch";
	}

	/** Seconds left to join the defense, or undefined when there is nothing to answer. */
	public setAlarm(secondsLeft: number | undefined): void {
		if (secondsLeft === undefined) this.answered = false;
		this.alarm.Visible = secondsLeft !== undefined && !this.answered;
	}

	/** Clear of the dial, the keys and both thumbs. */
	private place(): void {
		const { small, size } = this.stage;
		this.notice.place(new UDim2(0.5, 0, 0, small ? 112 : 132), math.min(size.X - 40, 560), small ? 15 : 19, !small);
		if (small) this.caption.place(new UDim2(0.385, 0, 1, -8), 256, 17, false);
		// Over the line with the dial and the keys, as low as it goes without lying on them.
		else this.caption.place(new UDim2(isTouch() ? 0.42 : 0.5, 0, 1, -114), isTouch() ? 420 : 600, 21, true);
	}

	/** The job is over, and so is whatever was being said. */
	public clearCaptions(): void {
		this.lines.clear();
		this.caption.frame.Visible = false;
	}

	public setHushed(on: boolean): void {
		this.hushed = on && this.stage.small;
	}

	/** Someone speaks. Lines wait their turn. */
	public showCaption(who: string, line: string): void {
		const most = this.stage.small ? TWO_LINES.small : TWO_LINES.large;
		// The name takes room as well, and is only said once.
		const pieces = piecesOf(`${who}: ${line}`, most);
		pieces.forEach((piece, index) => {
			const whole = index === pieces.size() - 1 || piece.match("[%.!%?]$")[0] !== undefined;
			const text = index === 0 ? piece.gsub("^(.-:)", `<font color="${NAME_COLOR}">%1</font>`)[0] : piece;
			this.lines.push({ text: whole ? text : `${text}...`, goesOn: index > 0 });
		});
		if (this.speaking) return;
		this.speaking = true;
		task.spawn(() => {
			while (this.lines.size() > 0) {
				const waitedFrom = os.clock();
				while (this.hushed && os.clock() - waitedFrom < MOST_HUSHED_SECONDS) task.wait(0.1);
				const piece = this.lines.remove(0);
				if (piece === undefined) break;
				const { text } = piece;
				this.caption.say(text);
				const since = os.clock();
				const enough = math.min(READ_SECONDS + text.size() * READ_PER_LETTER, 7);
				// Something new to say cuts an old line short, but never before it can be glanced at.
				const hurried = () => this.lines.size() > 0 && !this.lines[0].goesOn;
				while (os.clock() - since < (hurried() ? math.min(enough, GLANCE_SECONDS) : enough)) task.wait();
			}
			this.caption.frame.Visible = false;
			this.speaking = false;
		});
	}

	public showNotice(message: string): void {
		const id = ++this.noticeId;
		this.notice.say(message);
		task.delay(NOTICE_SECONDS, () => {
			if (id === this.noticeId) this.notice.frame.Visible = false;
		});
	}
}
