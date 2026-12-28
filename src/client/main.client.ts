/** Client entry point: controls, screen and effects. The server owns every rule. */

import { CombatController } from "client/controllers/CombatController";
import { startEffects } from "client/controllers/EffectsController";
import { HandsController } from "client/controllers/HandsController";
import { OrderController } from "client/controllers/OrderController";
import { PoseController } from "client/controllers/PoseController";
import { Hud } from "client/ui/Hud";
import { allFighters } from "client/world";

const RunService = game.GetService("RunService");
const REFRESH_SECONDS = 0.05;

const hud = new Hud();
const combat = new CombatController(hud);
const orders = new OrderController(hud, combat);
const hands = new HandsController(hud);
const poses = new PoseController();
startEffects();

let elapsed = REFRESH_SECONDS;
RunService.Heartbeat.Connect((dt) => {
	elapsed += dt;
	if (elapsed < REFRESH_SECONDS) return;
	elapsed = 0;
	const fighters = allFighters();
	hands.refresh(fighters);
	combat.refresh(fighters);
	orders.refresh(fighters);
	poses.refresh(fighters);
});
