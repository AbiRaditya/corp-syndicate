/** Whether this player wants fights without flashes, shaking and vibration. */

import { PlayerAttribute } from "shared/tags";

const GuiService = game.GetService("GuiService");
const Players = game.GetService("Players");

export function isCalm(): boolean {
	return GuiService.ReducedMotionEnabled || Players.LocalPlayer.GetAttribute(PlayerAttribute.Calm) === true;
}
