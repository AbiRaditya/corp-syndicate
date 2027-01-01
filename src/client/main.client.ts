/** Client entry point: controls, screen and effects. The server owns every rule. */

import { OcclusionFade } from "client/camera/OcclusionFade";
import { startWallGap } from "client/camera/wallGap";
import { BalanceRings } from "client/combat/BalanceRings";
import { BodyPoser } from "client/combat/BodyPoser";
import { Impact } from "client/combat/Impact";
import { startCinematics } from "client/controllers/CinematicController";
import { CombatController } from "client/controllers/CombatController";
import { startDriveCamera } from "client/controllers/DriveController";
import { FallController } from "client/controllers/FallController";
import { FamilyController } from "client/controllers/FamilyController";
import { startGlides } from "client/controllers/GlideController";
import { HandsController } from "client/controllers/HandsController";
import { MarkController } from "client/controllers/MarkController";
import { startMovers } from "client/controllers/MoverController";
import { OrderController } from "client/controllers/OrderController";
import { PoolController } from "client/controllers/PoolController";
import { RaidController } from "client/controllers/RaidController";
import { WaypointController } from "client/controllers/WaypointController";
import { FacePlayer } from "client/face/FacePlayer";
import { Hud } from "client/ui/Hud";
import { allFighters, colorPlates, residents } from "client/world";

const RunService = game.GetService("RunService");
const REFRESH_SECONDS = 0.05;

const hud = new Hud();
const faces = new FacePlayer();
const poser = new BodyPoser(faces);
const rings = new BalanceRings();
const impact = new Impact();
const combat = new CombatController(hud, poser, impact);
const orders = new OrderController(hud, combat);
const hands = new HandsController(hud);
const falls = new FallController();
const marks = new MarkController();
const waypoints = new WaypointController();
const raids = new RaidController();
new FamilyController(hud);
startMovers();
startGlides();
new PoolController(hud, poser.cues);
startDriveCamera();
startCinematics(poser, faces);
startWallGap();
const fade = new OcclusionFade();

let elapsed = REFRESH_SECONDS;
RunService.Heartbeat.Connect((dt) => {
	elapsed += dt;
	if (elapsed < REFRESH_SECONDS) return;
	elapsed = 0;
	const fighters = allFighters();
	hands.refresh(fighters);
	combat.refresh(fighters);
	orders.refresh(fighters);
	poser.refresh([...fighters, ...residents()]);
	impact.refresh(fighters);
	fade.refresh(fighters, combat.aimsAt());
	rings.refresh(fighters);
	falls.refresh(fighters);
	marks.refresh(fighters);
	waypoints.refresh(fighters);
	raids.refresh(combat.isPressed());
	colorPlates(fighters);
});
