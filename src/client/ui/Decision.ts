/** One question with two answers, over the street. Only for what cannot be taken back. */

import { isScreenOpen, openScreen } from "client/ui/curtain";
import { capitals } from "client/ui/letters";
import { BODY, HEADING } from "client/ui/family/theme";
import { outline, panel, plate, round, words } from "client/ui/plates";

const Players = game.GetService("Players");
const UserInputService = game.GetService("UserInputService");
const WIDE = 330;

export class Decision {
	private readonly gui = new Instance("ScreenGui");
	private readonly box = panel(this.gui, "Decision");
	private readonly question = words(this.box, "Question", 22, HEADING);
	private readonly detail = words(this.box, "Detail", 16, BODY);
	private readonly yes = plate(this.box, "Yes", "", 18);
	private readonly no = plate(this.box, "No", "", 18);
	private answer: ((yes: boolean) => void) | undefined;

	constructor() {
		const { gui, box, question, detail, yes, no } = this;
		gui.Name = "Decision";
		gui.ResetOnSpawn = false;
		gui.ScreenInsets = Enum.ScreenInsets.DeviceSafeInsets;
		gui.DisplayOrder = 5;
		gui.Enabled = false;
		box.AnchorPoint = new Vector2(1, 0.5);
		box.Size = UDim2.fromOffset(WIDE, 148);
		box.Position = new UDim2(1, -20, 0.5, 0);
		outline(box);
		question.Position = UDim2.fromOffset(18, 10);
		question.Size = new UDim2(1, -30, 0, 26);
		detail.Position = UDim2.fromOffset(18, 38);
		detail.Size = new UDim2(1, -30, 0, 38);
		detail.TextWrapped = true;
		detail.TextYAlignment = Enum.TextYAlignment.Top;
		// Keeping things as they are is on the left, away from the thumb.
		no.button.Position = new UDim2(0, 16, 1, -60);
		yes.button.Position = new UDim2(0.5, 6, 1, -60);
		for (const { button } of [yes, no]) {
			button.Size = new UDim2(0.5, -20, 0, 48);
			round(button, 4);
		}
		yes.setMain(true);
		yes.button.Activated.Connect(() => this.close(true));
		no.button.Activated.Connect(() => this.close(false));
		gui.Parent = Players.LocalPlayer.WaitForChild("PlayerGui");
	}

	public isOpen(): boolean {
		return isScreenOpen(this.gui);
	}

	public ask(
		{ question, detail, yes, no }: Record<"question" | "detail" | "yes" | "no", string>,
		answer: (yes: boolean) => void,
	): void {
		this.question.Text = capitals(question);
		this.detail.Text = detail;
		this.yes.button.Text = capitals(yes);
		this.no.button.Text = capitals(no);
		const touch = UserInputService.PreferredInput === Enum.PreferredInput.Touch;
		this.box.Position = touch ? new UDim2(1, -20, 0.5, 0) : new UDim2(1, -80, 0.5, 0);
		this.answer = answer;
		openScreen(this.gui, true);
	}

	public close(yes = false): void {
		if (!this.isOpen()) return;
		openScreen(this.gui, false);
		const { answer } = this;
		this.answer = undefined;
		answer?.(yes);
	}
}
