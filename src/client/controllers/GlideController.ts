/** Draws balls, darts and dominoes on their way. The server puts them where they end up. */

import { Glide, glideAt } from "shared/glide";
import { RemoteName, waitForRemote } from "shared/remotes";

const RunService = game.GetService("RunService");
const Workspace = game.GetService("Workspace");
/** Nobody can see a domino from the other side of the district. */
const FARTHEST = 130;

interface Running {
	readonly glide: Glide;
	readonly from: number;
}

export function startGlides(): void {
	let running = new Array<Running>();
	waitForRemote(RemoteName.Glide).OnClientEvent.Connect((glides: ReadonlyArray<Glide>) => {
		const now = os.clock();
		const eye = Workspace.CurrentCamera?.CFrame.Position ?? Vector3.zero;
		for (const glide of glides) {
			// Too far away to have been sent to this screen at all.
			const thing = glide.thing as PVInstance | undefined;
			if (thing === undefined || glide.way[0].Position.sub(eye).Magnitude > FARTHEST) continue;
			running.push({ glide, from: now + glide.after });
		}
	});
	RunService.RenderStepped.Connect(() => {
		if (running.size() === 0) return;
		const now = os.clock();
		const onward = new Array<Running>();
		for (const each of running) {
			const { glide, from } = each;
			if (glide.thing.Parent === undefined) continue;
			if (now >= from) glide.thing.PivotTo(glideAt(glide, (now - from) / glide.seconds));
			if (now < from + glide.seconds) onward.push(each);
		}
		running = onward;
	});
}
