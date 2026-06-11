/**
 * Client entry point: subscribe to the three server feeds and render.
 * No simulation logic lives here — only interpolation of replicated math.
 */

import { RemoteName, waitForRemote } from "shared/remotes";
import { ContractsUpdate, FactorySnapshot, PlacedNodeSchema } from "shared/types";
import { ContractsHud } from "./ContractsHud";
import { FactoryRenderer } from "./FactoryRenderer";

const renderer = new FactoryRenderer();
const hud = new ContractsHud();

waitForRemote(RemoteName.LayoutSync).OnClientEvent.Connect((layout) => {
	renderer.buildLayout(layout as Array<PlacedNodeSchema>);
});

waitForRemote(RemoteName.Snapshot).OnClientEvent.Connect((snapshot) => {
	renderer.applySnapshot(snapshot as FactorySnapshot);
});

waitForRemote(RemoteName.Contracts).OnClientEvent.Connect((update) => {
	hud.update(update as ContractsUpdate);
});

game.GetService("RunService").RenderStepped.Connect((dt) => renderer.update(dt));
