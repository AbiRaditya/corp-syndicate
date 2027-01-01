/** The front page of the Ironvale Ledger, held up in front of the Boss. Walk on, and it is gone. */

import { openScreen } from "client/ui/curtain";
import { BODY, HEADING, NEWSPRINT, PETROL, PRINT, STRONG } from "client/ui/family/theme";
import { bind } from "client/input";
import { Hud } from "client/ui/Hud";
import { capitals } from "client/ui/letters";
import { arrive } from "client/ui/motion";
import { plate, words } from "client/ui/plates";
import { Clipping } from "shared/jobs/deeds";

const Players = game.GetService("Players");
const RunService = game.GetService("RunService");
const SOFT = PRINT.faded;
const WALKS = 2.5;
const COLUMNS = 2;
const MASTHEAD = 78;
/** Room for the way out, under the paper. */
const BELOW = 64;

export class LedgerSheet {
	private readonly gui = new Instance("ScreenGui");
	private readonly context = new Instance("InputContext");
	private readonly sheet = new Instance("Frame");
	private readonly stories = new Instance("Frame");
	private readonly name = words(this.sheet, "Name", 30, HEADING, PETROL);
	private readonly away = plate(this.gui, "Away", "Put it back", 17);
	private from: Vector3 | undefined;
	private watching: RBXScriptConnection | undefined;

	constructor(private readonly hud: Hud) {
		const { away, context, gui, name, sheet, stories } = this;
		gui.Name = "Ledger";
		gui.ResetOnSpawn = false;
		gui.ScreenInsets = Enum.ScreenInsets.DeviceSafeInsets;
		gui.Enabled = false;
		context.Name = "LedgerInput";
		context.Enabled = false;
		context.Parent = Players.LocalPlayer;
		sheet.Name = "Sheet";
		sheet.AnchorPoint = new Vector2(0.5, 0.5);
		sheet.Position = UDim2.fromScale(0.5, 0.46);
		sheet.BackgroundColor3 = NEWSPRINT;
		sheet.BorderSizePixel = 0;
		sheet.Rotation = -0.8;
		sheet.Parent = gui;
		name.Text = capitals("The Ironvale Ledger");
		name.TextXAlignment = Enum.TextXAlignment.Center;
		name.Size = new UDim2(1, 0, 0, 40);
		name.Position = UDim2.fromOffset(0, 12);
		const rule = new Instance("Frame");
		rule.BackgroundColor3 = PETROL;
		rule.BorderSizePixel = 0;
		rule.Position = new UDim2(0, 18, 0, 48);
		rule.Size = new UDim2(1, -36, 0, 2);
		rule.Parent = sheet;
		const second = rule.Clone();
		second.Position = new UDim2(0, 18, 0, 70);
		second.Size = new UDim2(1, -36, 0, 1);
		second.Parent = sheet;
		const day = words(sheet, "Day", 14, STRONG, SOFT);
		day.Text = "Late edition      Tonight: dark. Tomorrow: lighter.      Five cents";
		day.TextXAlignment = Enum.TextXAlignment.Center;
		day.Position = new UDim2(0, 18, 0, 50);
		day.Size = new UDim2(1, -36, 0, 20);
		stories.BackgroundTransparency = 1;
		stories.Position = new UDim2(0, 18, 0, MASTHEAD);
		stories.Size = new UDim2(1, -36, 1, -MASTHEAD - 12);
		stories.Parent = sheet;
		away.button.AnchorPoint = new Vector2(0.5, 1);
		away.button.Size = UDim2.fromOffset(160, 46);
		bind({ name: "LedgerAway", key: Enum.KeyCode.E, button: away.button, context }, () => this.close());
		gui.Parent = Players.LocalPlayer.WaitForChild("PlayerGui");
	}

	public read(cuttings: ReadonlyArray<Clipping>): void {
		const { gui, sheet, stories } = this;
		stories.ClearAllChildren();
		const { X, Y } = gui.AbsoluteSize;
		const small = Y < 500;
		const wide = math.min(small ? 560 : 720, X - 40);
		const rows = math.ceil(cuttings.size() / COLUMNS);
		const tall = math.min(small ? 250 : 130 + rows * 150, Y - BELOW - 12);
		// Less to say, larger letters.
		const loud = rows === 1 ? 1.25 : 1;
		sheet.Size = UDim2.fromOffset(wide, tall);
		sheet.Position = new UDim2(0.5, 0, 0, (Y - BELOW) / 2);
		cuttings.forEach(({ headline, text }, index) => {
			const story = new Instance("Frame");
			story.BackgroundTransparency = 1;
			story.Position = UDim2.fromScale((index % COLUMNS) * 0.52, math.floor(index / COLUMNS) / rows);
			story.Size = new UDim2(0.48, 0, 1 / rows, -6);
			story.Parent = stories;
			const lead = words(story, "Headline", math.floor((small ? 17 : 23) * loud), HEADING, PETROL);
			lead.TextWrapped = true;
			lead.TextYAlignment = Enum.TextYAlignment.Top;
			lead.Size = UDim2.fromScale(1, 0);
			lead.AutomaticSize = Enum.AutomaticSize.Y;
			lead.Text = capitals(headline);
			const body = words(story, "Story", math.floor((small ? 14 : 18) * loud), BODY, PETROL);
			body.TextWrapped = true;
			body.TextYAlignment = Enum.TextYAlignment.Top;
			body.Size = UDim2.fromScale(1, 0);
			body.AutomaticSize = Enum.AutomaticSize.Y;
			body.LayoutOrder = 1;
			body.Text = text;
			const down = new Instance("UIListLayout");
			down.Padding = new UDim(0, small ? 2 : 5);
			down.SortOrder = Enum.SortOrder.LayoutOrder;
			down.Parent = story;
		});
		const { button } = this.away;
		button.Position = new UDim2(0.5, 0, 0, (Y - BELOW + tall) / 2 + 54);
		button.Text = this.hud.isTouch() ? "Put it back" : "E  Put it back";
		this.hud.setShown(false, "ledger");
		openScreen(gui, true);
		arrive(sheet, new Vector2(0, 60));
		this.context.Enabled = true;
		this.from = this.whereIAm();
		this.watching ??= RunService.Heartbeat.Connect(() => {
			const now = this.whereIAm();
			if (this.from === undefined || now === undefined || now.sub(this.from).Magnitude > WALKS) this.close();
		});
	}

	private whereIAm(): Vector3 | undefined {
		return Players.LocalPlayer.Character?.PrimaryPart?.Position;
	}

	private close(): void {
		this.watching?.Disconnect();
		this.watching = undefined;
		this.context.Enabled = false;
		openScreen(this.gui, false);
		this.hud.setShown(true, "ledger");
	}
}
