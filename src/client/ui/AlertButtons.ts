/** Short notices, what people say, and the few buttons that only matter in the seconds before a raid. */

const Players = game.GetService("Players");

const DARK = Color3.fromRGB(28, 26, 28);
const LIGHT = Color3.fromRGB(255, 240, 214);
const FADED = Color3.fromRGB(190, 176, 158);
const RED = Color3.fromRGB(146, 40, 48);
const ROW = Color3.fromRGB(52, 46, 46);
const NOTICE_SECONDS = 4;
/** Long enough for a slow reader on a small screen. */
const READ_SECONDS = 1.2;
const READ_PER_LETTER = 0.035;
const GLANCE_SECONDS = 2.2;

function round(target: Instance, radius: number): void {
	const corner = new Instance("UICorner");
	corner.CornerRadius = new UDim(0, radius);
	corner.Parent = target;
}

function button(parent: Instance, name: string, text: string, color: Color3): TextButton {
	const instance = new Instance("TextButton");
	instance.Name = name;
	instance.Text = text;
	instance.Font = Enum.Font.GothamBold;
	instance.TextSize = 15;
	instance.TextColor3 = LIGHT;
	instance.BackgroundColor3 = color;
	instance.BorderSizePixel = 0;
	instance.Parent = parent;
	round(instance, 8);
	return instance;
}

function label(parent: Instance, size: number, color: Color3): TextLabel {
	const instance = new Instance("TextLabel");
	instance.BackgroundTransparency = 1;
	instance.Font = Enum.Font.GothamBold;
	instance.TextSize = size;
	instance.TextColor3 = color;
	instance.TextWrapped = true;
	instance.Parent = parent;
	return instance;
}

export class AlertButtons {
	private readonly gui = new Instance("ScreenGui");
	private readonly notice: TextLabel;
	private readonly alarm = new Instance("Frame");
	private noticeId = 0;
	private readonly caption: TextLabel;
	/** Lines still to be shown, so nobody is cut off by the next one. */
	private readonly lines = new Array<string>();
	private speaking = false;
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

		this.entry = button(this.gui, "Entry", "", ROW);
		this.entry.AnchorPoint = new Vector2(0.5, 0);
		this.entry.Position = new UDim2(0.5, 0, 0, 126);
		this.entry.Size = UDim2.fromOffset(270, 40);
		this.entry.Visible = false;

		this.alarm.Name = "Alarm";
		this.alarm.AnchorPoint = new Vector2(0.5, 0);
		this.alarm.Position = new UDim2(0.5, 0, 0, 82);
		this.alarm.Size = UDim2.fromOffset(340, 112);
		this.alarm.BackgroundColor3 = DARK;
		this.alarm.BackgroundTransparency = 0.08;
		this.alarm.BorderSizePixel = 0;
		this.alarm.Visible = false;
		this.alarm.Parent = this.gui;
		round(this.alarm, 10);
		const warning = label(this.alarm, 13, FADED);
		warning.Position = UDim2.fromOffset(12, 8);
		warning.Size = new UDim2(1, -24, 0, 48);
		warning.Text =
			"Fight beside your guards and any you can't carry out in 30 seconds may die. Stay away and they only get hurt.";
		const join = button(this.alarm, "Join", "Defend it myself", RED);
		join.Position = UDim2.fromOffset(12, 62);
		join.Size = UDim2.fromOffset(154, 40);
		join.Activated.Connect(() => {
			this.answered = true;
			this.onDefend();
		});
		const stay = button(this.alarm, "Stay", "Leave it to them", ROW);
		stay.Position = UDim2.fromOffset(174, 62);
		stay.Size = UDim2.fromOffset(154, 40);
		stay.Activated.Connect(() => (this.answered = true));

		this.notice = label(this.gui, 16, LIGHT);
		this.notice.AnchorPoint = new Vector2(0.5, 0);
		this.notice.Position = new UDim2(0.5, 0, 0, 200);
		this.notice.Size = UDim2.fromOffset(380, 40);
		this.notice.BackgroundColor3 = DARK;
		this.notice.BackgroundTransparency = 0.2;
		this.notice.Visible = false;
		round(this.notice, 8);

		this.caption = label(this.gui, 15, LIGHT);
		this.caption.Name = "Caption";
		// Low, like subtitles: the top is where signs and landmarks are.
		this.caption.AnchorPoint = new Vector2(0.5, 1);
		this.placeCaption();
		this.gui.GetPropertyChangedSignal("AbsoluteSize").Connect(() => this.placeCaption());
		this.caption.AutomaticSize = Enum.AutomaticSize.Y;
		this.caption.RichText = true;
		this.caption.BackgroundColor3 = DARK;
		this.caption.BackgroundTransparency = 0.12;
		this.caption.Visible = false;
		round(this.caption, 8);
		const pad = new Instance("UIPadding");
		for (const side of ["PaddingTop", "PaddingBottom"] as const) pad[side] = new UDim(0, 7);
		for (const side of ["PaddingLeft", "PaddingRight"] as const) pad[side] = new UDim(0, 12);
		pad.Parent = this.caption;
		this.gui.Parent = Players.LocalPlayer.WaitForChild("PlayerGui");
	}

	public setEntry(entry: "street" | "lane" | undefined): void {
		this.entry.Visible = entry !== undefined;
		this.entry.Text =
			entry === "lane" ? "Going in by the service lane. Switch" : "Going in by the main road. Switch";
	}

	/** Seconds left to join the defense, or undefined when there is nothing to answer. */
	public setAlarm(secondsLeft: number | undefined): void {
		if (secondsLeft === undefined) this.answered = false;
		this.alarm.Visible = secondsLeft !== undefined && !this.answered;
	}

	/** Clear of the health bar, and between the thumbs on a phone. */
	private placeCaption(): void {
		const small = this.gui.AbsoluteSize.Y < 500;
		// Over the health bar, which sits left of the middle on a phone to leave room for the buttons.
		this.caption.Position = new UDim2(small ? 0.39 : 0.5, 0, 1, small ? -58 : -80);
		this.caption.Size = UDim2.fromOffset(small ? 272 : 460, 0);
		this.caption.TextSize = small ? 13 : 16;
	}

	/** The job is over, and so is whatever was being said. */
	public clearCaptions(): void {
		this.lines.clear();
		this.caption.Visible = false;
	}

	/** Someone speaks. Lines wait their turn. */
	public showCaption(who: string, line: string): void {
		this.lines.push(`<font color="#ecb62c">${who}</font>  ${line}`);
		if (this.speaking) return;
		this.speaking = true;
		task.spawn(() => {
			while (this.lines.size() > 0) {
				const text = this.lines.remove(0)!;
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
