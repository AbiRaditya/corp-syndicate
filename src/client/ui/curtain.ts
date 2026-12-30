/**
 * Lets everything on screen step aside for a moment and come back as if
 * nothing had happened. Whatever opens and closes by itself does so through
 * here: while the curtain is drawn that is only remembered, and shown later.
 */

const GuiService = game.GetService("GuiService");
const Players = game.GetService("Players");
const StarterGui = game.GetService("StarterGui");

/** Roblox puts its own controls among ours, and turns them on and off itself. */
const ROBLOX_CONTROLS = "TouchGui";

let drawn = false;
/** What would be open without the curtain. */
const wanted = new Map<ScreenGui, boolean>();
/** Screens that are always there, and were put aside. */
const aside = new Array<ScreenGui>();
let robloxWanted = true;

export function isDrawn(): boolean {
	return drawn;
}

export function openScreen(gui: ScreenGui, open: boolean): void {
	wanted.set(gui, open);
	gui.Enabled = open && !drawn;
}

/** Also when it is behind the curtain right now. */
export function isScreenOpen(gui: ScreenGui): boolean {
	return wanted.get(gui) === true;
}

function applyRoblox(): void {
	const shown = robloxWanted && !drawn;
	GuiService.TouchControlsEnabled = shown;
	StarterGui.SetCoreGuiEnabled(Enum.CoreGuiType.Chat, shown);
	StarterGui.SetCoreGuiEnabled(Enum.CoreGuiType.PlayerList, shown);
}

/** The thumbstick, chat and player list, which Roblox draws on top of everything. */
export function showRobloxScreens(shown: boolean): void {
	robloxWanted = shown;
	applyRoblox();
}

export function drawCurtain(except: ReadonlyArray<ScreenGui>): void {
	if (drawn) return;
	drawn = true;
	for (const gui of Players.LocalPlayer.WaitForChild("PlayerGui").GetChildren()) {
		if (!gui.IsA("ScreenGui") || !gui.Enabled || gui.Name === ROBLOX_CONTROLS || except.includes(gui)) continue;
		if (!wanted.has(gui)) aside.push(gui);
		gui.Enabled = false;
	}
	applyRoblox();
}

export function raiseCurtain(): void {
	if (!drawn) return;
	drawn = false;
	for (const gui of aside) gui.Enabled = true;
	aside.clear();
	for (const [gui, open] of wanted) gui.Enabled = open;
	applyRoblox();
}
