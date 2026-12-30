/** One place that ties a key and an on-screen button to the same action. */

const Players = game.GetService("Players");

const context = new Instance("InputContext");
context.Name = "StreetInput";
context.Parent = Players.LocalPlayer;

/** Roblox sometimes reports one press twice within a few frames, which would pick loot up and drop it again. */
const REPEAT_SECONDS = 0.2;

export interface Control {
	readonly name: string;
	/** Missing for what only a thumb does. */
	readonly key?: Enum.KeyCode;
	readonly button?: GuiButton;
	/** Missing for the street. */
	readonly context?: InputContext;
}

/** While something else needs the same buttons. */
export function pauseInput(on: boolean): void {
	context.Enabled = !on;
}

export function bind(control: Control, pressed: () => void, released?: () => void): void {
	const action = new Instance("InputAction");
	action.Name = control.name;
	action.Type = Enum.InputActionType.Bool;
	if (control.key !== undefined) {
		const keyboard = new Instance("InputBinding");
		keyboard.KeyCode = control.key;
		keyboard.Parent = action;
	}
	if (control.button !== undefined) {
		const touch = new Instance("InputBinding");
		touch.UIButton = control.button;
		touch.Parent = action;
	}
	let held = false;
	let pressedAt = 0;
	action.Pressed.Connect(() => {
		const now = os.clock();
		if (held && now - pressedAt < REPEAT_SECONDS) return;
		held = true;
		pressedAt = now;
		pressed();
	});
	action.Released.Connect(() => {
		held = false;
		released?.();
	});
	action.Parent = control.context ?? context;
}
