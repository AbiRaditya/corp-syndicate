/** Short notices, what people say, and the few buttons that only matter in the seconds before a raid. */

import { BODY, FADED, isCompact, MANILA, PAPER, STRONG } from "client/ui/family/theme";
import { edged, pad, panel, plate, round, words } from "client/ui/plates";

const Players = game.GetService("Players");
const UserInputService = game.GetService("UserInputService");

const NOTICE_SECONDS = 4;
/** Long enough for a slow reader on a small screen. */
const READ_SECONDS = 1.2;
const READ_PER_LETTER = 0.035;
const GLANCE_SECONDS = 2.2;
/** After this long they say it anyway: it may be about the work. */
const MOST_HUSHED_SECONDS = 10;

export class AlertButtons {
	private readonly gui = new Instance("ScreenGui");
	/** Below the menus, so nobody talks over a page. Alarms stay above them. */
	private readonly speech = new Instance("ScreenGui");
	private readonly notice: TextLabel;
	private readonly alarm = panel(this.gui, "Alarm");
	private noticeId = 0;
	private readonly caption: TextLabel;
	/** Lines still to be shown, so nobody is cut off by the next one. */
	private readonly lines = new Array<string>();
	private speaking = false;
	/** In the middle of a fight on a small screen, talk can wait. */
	private hushed = false;
	/** Set once the Boss has answered, so the question does not come back. */
	private answered = false;
	/** Raiders switch to the other way in while preparing. */
	public readonly entry: TextButton;
	public onDefend: () => void = () => {};

	constructor() {
		this.gui.Name = "Alerts";
		this.gui.ResetOnSpawn = false;
		this.gui.DisplayOrder = 2;
		this.gui.ScreenInsets = Enum.ScreenInsets.DeviceSafeInsets;

		this.entry = plate(this.gui, "Entry", "", 17).button;
		round(this.entry, 4);
		this.entry.AnchorPoint = new Vector2(0.5, 0);
		this.entry.Position = new UDim2(0.5, 0, 0, 126);
		this.entry.Size = UDim2.fromOffset(330, 44);
		this.entry.Visible = false;

		this.alarm.AnchorPoint = new Vector2(0.5, 0);
		this.alarm.Position = new UDim2(0.5, 0, 0, 82);
		this.alarm.Size = UDim2.fromOffset(380, 124);
		this.alarm.BackgroundTransparency = 0;
		this.alarm.Visible = false;
		const warning = words(this.alarm, "Warning", 15, BODY, FADED);
		warning.Position = UDim2.fromOffset(16, 8);
		warning.Size = new UDim2(1, -28, 0, 60);
		warning.TextWrapped = true;
		warning.Text =
			"Fight beside your guards and any you can't carry out in 30 seconds may die. Stay away and they only get hurt.";
		const join = plate(this.alarm, "Join", "Defend it myself", 17);
		join.setMain(true);
		join.button.Position = UDim2.fromOffset(16, 72);
		join.button.Size = UDim2.fromOffset(170, 44);
		round(join.button, 4);
		join.button.Activated.Connect(() => {
			this.answered = true;
			this.onDefend();
		});
		const { button: stay } = plate(this.alarm, "Stay", "Leave it to them", 17);
		stay.Position = UDim2.fromOffset(196, 72);
		stay.Size = UDim2.fromOffset(170, 44);
		round(stay, 4);
		stay.Activated.Connect(() => (this.answered = true));

		this.notice = words(this.gui, "Notice", 17, STRONG);
		this.notice.AnchorPoint = new Vector2(0.5, 0);
		this.notice.Size = UDim2.fromOffset(520, 0);
		this.notice.AutomaticSize = Enum.AutomaticSize.Y;
		this.notice.TextWrapped = true;
		this.notice.TextXAlignment = Enum.TextXAlignment.Center;
		this.notice.BackgroundColor3 = MANILA;
		this.notice.BackgroundTransparency = 0;
		this.notice.TextColor3 = PAPER.text;
		this.notice.Visible = false;
		const under = new Instance("UIShadow");
		under.BlurRadius = new UDim(0, 14);
		under.Offset = UDim2.fromOffset(0, 6);
		under.Transparency = 0.5;
		under.Parent = this.notice;
		pad(this.notice, 18, 12);

		this.speech.Name = "Speech";
		this.speech.ResetOnSpawn = false;
		this.speech.ScreenInsets = Enum.ScreenInsets.DeviceSafeInsets;
		this.caption = words(this.speech, "Caption", 16, STRONG);
		this.caption.TextWrapped = true;
		this.caption.TextXAlignment = Enum.TextXAlignment.Center;
		// Low, like subtitles: the top is where signs and landmarks are.
		this.caption.AnchorPoint = new Vector2(0.5, 1);
		this.placeCaption();
		this.gui.GetPropertyChangedSignal("AbsoluteSize").Connect(() => this.placeCaption());
		UserInputService.GetPropertyChangedSignal("PreferredInput").Connect(() => this.placeCaption());
		this.caption.AutomaticSize = Enum.AutomaticSize.Y;
		this.caption.RichText = true;
		this.caption.Visible = false;
		edged(this.caption, 1.2);
		const screens = Players.LocalPlayer.WaitForChild("PlayerGui");
		this.gui.Parent = screens;
		this.speech.Parent = screens;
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

	/** Clear of the health bar and the action button. */
	private placeCaption(): void {
		const small = isCompact(this.gui.AbsoluteSize);
		const touch = UserInputService.PreferredInput === Enum.PreferredInput.Touch;
		this.caption.TextSize = small ? 15 : 19;
		this.notice.TextSize = small ? 15 : 18;
		this.notice.Position = new UDim2(0.5, 0, 0, small ? 52 : 68);
		if (small) {
			this.caption.Position = new UDim2(0.445, 0, 1, -76);
			this.caption.Size = UDim2.fromOffset(266, 0);
		} else {
			// Thumbs on a tablet need more room on the right.
			this.caption.Position = new UDim2(touch ? 0.42 : 0.5, 0, 1, touch ? -176 : -152);
			this.caption.Size = UDim2.fromOffset(touch ? 400 : 500, 0);
		}
	}

	/** The job is over, and so is whatever was being said. */
	public clearCaptions(): void {
		this.lines.clear();
		this.caption.Visible = false;
	}

	public setHushed(on: boolean): void {
		this.hushed = on && isCompact(this.gui.AbsoluteSize);
	}

	/** Someone speaks. Lines wait their turn. */
	public showCaption(who: string, line: string): void {
		this.lines.push(`<font color="#f3c774">${who}</font>  ${line}`);
		if (this.speaking) return;
		this.speaking = true;
		task.spawn(() => {
			while (this.lines.size() > 0) {
				const waitedFrom = os.clock();
				while (this.hushed && os.clock() - waitedFrom < MOST_HUSHED_SECONDS) task.wait(0.1);
				const text = this.lines.remove(0);
				if (text === undefined) break;
				this.caption.Text = text;
				this.caption.Visible = true;
				const since = os.clock();
				const enough = math.min(READ_SECONDS + text.size() * READ_PER_LETTER, 7);
				// Something new to say cuts an old line short, but never before it can be glanced at.
				while (os.clock() - since < (this.lines.size() > 0 ? math.min(enough, GLANCE_SECONDS) : enough))
					task.wait();
			}
			this.caption.Visible = false;
			this.speaking = false;
		});
	}

	public showNotice(message: string): void {
		const id = ++this.noticeId;
		this.notice.Text = message;
		this.notice.Visible = true;
		task.delay(NOTICE_SECONDS, () => {
			if (id === this.noticeId) this.notice.Visible = false;
		});
	}
}
