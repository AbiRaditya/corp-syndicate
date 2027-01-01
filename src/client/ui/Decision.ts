/** One question with two answers, over the street. Only for what cannot be taken back. */

import { isScreenOpen, openScreen } from "client/ui/curtain";
import { BODY, HEADING } from "client/ui/family/theme";
import { isTouch, Stage } from "client/ui/field/Stage";
import { capitals } from "client/ui/letters";
import { arrive } from "client/ui/motion";
import { capsule, measured, plate, words } from "client/ui/plates";

const WIDE = 344;
const SIDE = 22;
const BUTTON = 48;

export class Decision {
	private readonly stage = new Stage("Decision", 5);
	private readonly box = capsule(this.stage.frame, "Box", true, 24);
	private readonly question = words(this.box, "Question", 21, HEADING);
	private readonly detail = words(this.box, "Detail", 17, BODY);
	private readonly yes = plate(this.box, "Yes", "", 18);
	private readonly no = plate(this.box, "No", "", 18);
	private answer: ((yes: boolean) => void) | undefined;

	constructor() {
		const { box, detail, no, question, stage, yes } = this;
		stage.gui.Enabled = false;
		box.AnchorPoint = new Vector2(1, 0.5);
		for (const label of [question, detail]) {
			label.TextWrapped = true;
			label.TextYAlignment = Enum.TextYAlignment.Top;
		}
		// Keeping things as they are is on the left, away from the thumb.
		no.button.Position = new UDim2(0, SIDE - 4, 1, -BUTTON - 18);
		yes.button.Position = new UDim2(0.5, 4, 1, -BUTTON - 18);
		for (const { button } of [yes, no]) button.Size = new UDim2(0.5, -SIDE, 0, BUTTON);
		yes.setMain(true);
		yes.button.Activated.Connect(() => this.close(true));
		no.button.Activated.Connect(() => this.close(false));
		stage.onLayout(() => this.layout());
	}

	private layout(): void {
		const { box, detail, question, stage } = this;
		const room = WIDE - SIDE * 2;
		const title = measured(question, room, stage.zoom).Y;
		const rest = measured(detail, room, stage.zoom).Y;
		question.Position = UDim2.fromOffset(SIDE, 20);
		question.Size = UDim2.fromOffset(room, title);
		detail.Position = UDim2.fromOffset(SIDE, 24 + title);
		detail.Size = UDim2.fromOffset(room, rest);
		box.Size = UDim2.fromOffset(WIDE, 24 + title + rest + 14 + BUTTON + 18);
		box.Position = new UDim2(1, isTouch() ? -16 : -72, 0.5, 0);
	}

	public isOpen(): boolean {
		return isScreenOpen(this.stage.gui);
	}

	public ask(
		{ question, detail, yes, no }: Record<"question" | "detail" | "yes" | "no", string>,
		answer: (yes: boolean) => void,
	): void {
		this.question.Text = capitals(question);
		this.detail.Text = detail;
		this.yes.button.Text = yes;
		this.no.button.Text = no;
		this.answer = answer;
		openScreen(this.stage.gui, true);
		this.layout();
		arrive(this.box, new Vector2(40, 0));
	}

	public close(yes = false): void {
		if (!this.isOpen()) return;
		openScreen(this.stage.gui, false);
		const { answer } = this;
		this.answer = undefined;
		answer?.(yes);
	}
}
