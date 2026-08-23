/**
 * Client entry point: subscribe to per-plot server feeds and render.
 * No simulation logic lives here — only interpolation of replicated math.
 * Build-mode UX (hotbar/ghost) is owned by BuildController.
 */

import { RemoteName, waitForRemote } from "shared/remotes";
import { ContractsUpdate, FactorySnapshot, PlacedNodeSchema } from "shared/types";
import { BuildController } from "./controllers/BuildController";
import { ContractsHud } from "./ContractsHud";
import { HudController } from "./controllers/HudController";
import { InspectController } from "./controllers/InspectController";
import { TutorialController } from "./controllers/TutorialController";
import { FactoryRenderer } from "./FactoryRenderer";

const renderer = new FactoryRenderer();
const hud = new ContractsHud();
const builder = new BuildController();

InspectController.init();
HudController.init();
TutorialController.init();

waitForRemote(RemoteName.PlotAssignment).OnClientEvent.Connect((assignment) => {
	const payload = assignment as { plotIndex: number };
	print(`[client] you own plot ${payload.plotIndex + 1}`);
});

waitForRemote(RemoteName.LayoutSync).OnClientEvent.Connect((plotIndex, layout) => {
	renderer.buildLayout(plotIndex as number, layout as Array<PlacedNodeSchema>);
});

waitForRemote(RemoteName.Snapshot).OnClientEvent.Connect((plotIndex, snapshot) => {
	renderer.applySnapshot(plotIndex as number, snapshot as FactorySnapshot);
});

waitForRemote(RemoteName.Contracts).OnClientEvent.Connect((update) => {
	hud.update(update as ContractsUpdate);
});

game.GetService("RunService").RenderStepped.Connect((dt) => {
	renderer.update(dt);
	builder.update();
});
