/** Hearing the alarm, picking a way in, and being moved from place to place. */

import { AlertButtons } from "client/ui/AlertButtons";
import { myRaid, RaidRole } from "client/world";
import { RemoteName, waitForRemote } from "shared/remotes";
import { FACTORY_ARRIVAL } from "shared/world/factoryLayout";
import { SITES } from "shared/world/sites";

const Players = game.GetService("Players");
const Workspace = game.GetService("Workspace");

/** Being moved to another place leaves the camera pointing wherever it was, so swing it round. */
function lookAhead(ahead: Vector3 | undefined): void {
	const root = Players.LocalPlayer.Character?.FindFirstChild("HumanoidRootPart") as BasePart | undefined;
	const camera = Workspace.CurrentCamera;
	if (root === undefined || camera === undefined) return;
	const behind = (ahead ?? root.CFrame.LookVector).mul(-14).add(new Vector3(0, 5, 0));
	// The touch camera keeps its own direction unless it is taken away and handed back.
	camera.CameraType = Enum.CameraType.Scriptable;
	camera.CFrame = CFrame.lookAt(root.Position.add(behind), root.Position);
	task.wait(0.1);
	camera.CameraType = Enum.CameraType.Custom;
}

/** Which way to look on arriving, in the place's own directions. */
function viewFor(role: RaidRole): { readonly x: number; readonly z: number } {
	if (role === "job") return FACTORY_ARRIVAL;
	return role === "defender" || role === "last stand" ? { x: -1, z: 0 } : { x: 0, z: -1 };
}

export class RaidController {
	private readonly buttons = new AlertButtons();
	/** Where this player was when last looked: a place and a role, or home. */
	private lastPlace = "";

	constructor() {
		const entry = waitForRemote(RemoteName.Entry);
		const defend = waitForRemote(RemoteName.Defend);
		this.buttons.entry.Activated.Connect(() => entry.FireServer());
		this.buttons.onDefend = () => defend.FireServer();
		waitForRemote(RemoteName.Notice).OnClientEvent.Connect((message) => this.buttons.showNotice(message as string));
	}

	public refresh(): void {
		const raid = myRaid();
		const place = raid === undefined || raid.role === "away" ? "" : `${raid.site}${raid.role}${raid.entry ?? ""}`;
		if (place !== this.lastPlace) {
			// Losing only the choice of entrance means the fight has begun, not that anyone moved.
			const moved = place === "" || this.lastPlace === "" || raid?.entry !== undefined;
			this.lastPlace = place;
			if (moved) {
				const sign = raid !== undefined && place !== "" && SITES[raid.site].turned ? -1 : 1;
				const view = raid !== undefined && place !== "" ? viewFor(raid.role) : undefined;
				const ahead = view && new Vector3(view.x * sign, 0, view.z * sign);
				// A moment for the move itself to reach this screen.
				task.delay(0.3, () => lookAhead(ahead));
			}
		}
		this.buttons.setEntry(raid?.entry);
		this.buttons.setAlarm(raid?.role === "away" && raid.phase === "prepare" ? raid.secondsLeft : undefined);
	}
}
