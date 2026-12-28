/** Draws belts, carts and cabs every frame. The server only says which route they are on and since when. */

import { frameOn, MOVER_TAG, readTrack } from "shared/jobs/moving";
import { onTrack } from "shared/jobs/track";

const CollectionService = game.GetService("CollectionService");
const RunService = game.GetService("RunService");
const Workspace = game.GetService("Workspace");

export function startMovers(): void {
	RunService.RenderStepped.Connect(() => {
		const now = Workspace.GetServerTimeNow();
		for (const mover of CollectionService.GetTagged(MOVER_TAG)) {
			const track = mover.IsA("PVInstance") ? readTrack(mover) : undefined;
			if (track === undefined || !mover.IsA("PVInstance")) continue;
			const { at, ahead } = onTrack(track, now);
			mover.PivotTo(frameOn(at, ahead));
		}
	});
}
