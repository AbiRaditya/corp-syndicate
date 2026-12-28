/** One place that ties a key and an on-screen button to the same action. */

const Players = game.GetService("Players");

const context = new Instance("InputContext");
context.Name = "StreetInput";
context.Parent = Players.LocalPlayer;

export interface Control {
	readonly name: string;
	readonly key: Enum.KeyCode;
	readonly button?: GuiButton;
}

export function bind(control: Control, pressed: () => void, released?: () => void): void {
	const action = new Instance("InputAction");
	action.Name = control.name;
	action.Type = Enum.InputActionType.Bool;
	const keyboard = new Instance("InputBinding");
	keyboard.KeyCode = control.key;
	keyboard.Parent = action;
	if (control.button !== undefined) {
		const touch = new Instance("InputBinding");
		touch.UIButton = control.button;
		touch.Parent = action;
	}
	action.Pressed.Connect(pressed);
	if (released !== undefined) action.Released.Connect(released);
	action.Parent = context;
}
