/** A few words over somebody's head, for everybody near enough to hear them. */

const NAME = "Speech";
const SHOWS_SECONDS = 2.6;
const HEARD_WITHIN = 60;
const PAPER = Color3.fromRGB(245, 236, 214);
const INK = Color3.fromRGB(34, 28, 26);
const WIDEST = 210;
const TALL = 52;
/** Pixels from the middle of the name to the words. */
const OVER_NAME = 15;
const LETTER = 8;

export function speak(model: Model, text: string, seconds = SHOWS_SECONDS): void {
	const head = model.FindFirstChild("Head");
	if (head === undefined) return;
	head.FindFirstChild(NAME)?.Destroy();
	const gui = new Instance("BillboardGui");
	gui.Name = NAME;
	gui.Size = UDim2.fromOffset(WIDEST, TALL);
	// Its lower edge a little over the name, from near and from far alike.
	gui.StudsOffset = new Vector3(0, 1.9, 0);
	gui.SizeOffset = new Vector2(0, 0.5 + OVER_NAME / TALL);
	gui.MaxDistance = HEARD_WITHIN;
	const label = new Instance("TextLabel");
	label.AnchorPoint = new Vector2(0.5, 1);
	label.Position = UDim2.fromScale(0.5, 1);
	// As wide as the words need, and then down. Left to itself it wraps far too soon, and the end is cut off.
	label.AutomaticSize = Enum.AutomaticSize.Y;
	label.Size = UDim2.fromOffset(math.min(WIDEST, text.size() * LETTER + 20), 0);
	label.BackgroundColor3 = PAPER;
	label.BorderSizePixel = 0;
	label.FontFace = new Font("rbxasset://fonts/families/SourceSansPro.json", Enum.FontWeight.SemiBold);
	label.TextSize = 16;
	label.TextColor3 = INK;
	label.TextWrapped = true;
	label.Text = text;
	const limit = new Instance("UISizeConstraint");
	limit.MaxSize = new Vector2(WIDEST, TALL);
	limit.Parent = label;
	const inside = new Instance("UIPadding");
	[inside.PaddingLeft, inside.PaddingRight] = [new UDim(0, 8), new UDim(0, 8)];
	[inside.PaddingTop, inside.PaddingBottom] = [new UDim(0, 4), new UDim(0, 4)];
	inside.Parent = label;
	const round = new Instance("UICorner");
	round.CornerRadius = new UDim(0, 6);
	round.Parent = label;
	label.Parent = gui;
	gui.Parent = head;
	task.delay(seconds, () => gui.Destroy());
}
