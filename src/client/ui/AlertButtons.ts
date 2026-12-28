/** Short notices, and the few buttons that only matter in the seconds before a raid. */

const Players = game.GetService("Players");

const DARK = Color3.fromRGB(28, 26, 28);
const LIGHT = Color3.fromRGB(255, 240, 214);
const FADED = Color3.fromRGB(190, 176, 158);
const RED = Color3.fromRGB(146, 40, 48);
const ROW = Color3.fromRGB(52, 46, 46);
const NOTICE_SECONDS = 4;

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

	public showNotice(message: string): void {
		const id = ++this.noticeId;
		this.notice.Text = message;
		this.notice.Visible = true;
		task.delay(NOTICE_SECONDS, () => {
			if (id === this.noticeId) this.notice.Visible = false;
		});
	}
}
