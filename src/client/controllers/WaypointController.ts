/**
 * Where to go next: the loot while hands are empty, the car or van once they
 * are full. Labels stick to the edge of the screen when the place is out of view.
 */

import { BRASS, INK, STRONG } from "client/ui/family/theme";
import { FighterView, flat, isGuarding, myRaid, raidLoot } from "client/world";
import { distance, LootKind, Point } from "shared/carry/carryRules";

const Players = game.GetService("Players");
const RunService = game.GetService("RunService");
const Workspace = game.GetService("Workspace");
/** Close up, the thing itself is easier to see than its label. */
const HIDE_WITHIN = 14;
/** Share of the screen kept free on each side: left, right, top, bottom. The HUD lives there. */
const EDGE = { left: 0.2, right: 0.2, top: 0.24, bottom: 0.36 };

const LABELS: Record<LootKind, string> = { cash: "Cash", crate: "Crate", jewel: "Jewelry" };

interface Waypoint {
	readonly label: TextLabel;
	target: Vector3;
}

export class WaypointController {
	private readonly gui = new Instance("ScreenGui");
	private readonly waypoints = new Map<string, Waypoint>();

	constructor() {
		this.gui.Name = "Waypoints";
		this.gui.ResetOnSpawn = false;
		this.gui.ScreenInsets = Enum.ScreenInsets.None;
		this.gui.DisplayOrder = -1;
		this.gui.Parent = Players.LocalPlayer.WaitForChild("PlayerGui");
		RunService.RenderStepped.Connect(() => this.follow());
	}

	public refresh(fighters: ReadonlyArray<FighterView>): void {
		const shown = new Set<string>();
		const me = fighters.find((each) => each.mine && each.slot === 0);
		const raid = myRaid();
		const show = (id: string, text: string, at: Point, height: number) => {
			const gap = distance(flat(me!.root!.Position), at);
			if (gap < HIDE_WITHIN) return;
			shown.add(id);
			const waypoint = this.waypointFor(id);
			waypoint.target = new Vector3(at.x, height, at.z);
			waypoint.label.Text = `${text}  ${math.floor(gap / 3)} m`;
		};
		if (me?.root !== undefined && raid?.phase === "raid") {
			for (const each of fighters) {
				if (!each.mine || each.slot === 0 || !each.down || each.carried || each.root === undefined) continue;
				if (each.encounter === me.encounter) show(each.id, each.name, flat(each.root.Position), 6);
			}
		}
		if (me?.root !== undefined && raid?.phase === "raid" && isGuarding(raid.role)) {
			for (const item of raidLoot()) {
				if (item.state === "dropped") show(tostring(item.id), "Recover", item.position, 5);
			}
			if (me.holding === "person" && raid.car !== undefined) show("car", "Safety", raid.car, 8);
		} else if (me?.root !== undefined && raid?.phase === "raid") {
			const job = raid.role !== "attacker";
			const loot = raidLoot();
			const free = loot.filter((item) => item.state === "home" || item.state === "dropped");
			if (me.holding === "") {
				for (const item of free) {
					show(tostring(item.id), job ? "Case" : LABELS[item.kind], item.position, 5);
				}
			}
			const loaded = loot.some((item) => item.state === "delivered");
			// On a job there may be nothing to take yet, and then the car is not the place to go.
			const heading = me.holding !== "" || (raid.role === "job" ? loaded : free.size() === 0 || (job && loaded));
			const place = raid.role === "takeover" ? "Here" : job ? "Car" : "Van";
			if (raid.goal !== undefined) show("goal", raid.goal.label, raid.goal.at, 8);
			else if (raid.car !== undefined && heading) show("car", place, raid.car, 8);
		}
		for (const [id, waypoint] of this.waypoints) {
			if (shown.has(id)) continue;
			waypoint.label.Destroy();
			this.waypoints.delete(id);
		}
	}

	private follow(): void {
		const camera = Workspace.CurrentCamera;
		if (camera === undefined) return;
		const { X: width, Y: height } = camera.ViewportSize;
		for (const [, { label, target }] of this.waypoints) {
			const [seen] = camera.WorldToViewportPoint(target);
			// Behind the camera everything is mirrored, so turn it back and push it out to the side.
			const behind = seen.Z < 0;
			const x = behind ? (seen.X < width / 2 ? width : 0) : seen.X;
			const y = behind ? height : seen.Y;
			label.Position = UDim2.fromOffset(
				math.clamp(x, width * EDGE.left, width * (1 - EDGE.right)),
				math.clamp(y, height * EDGE.top, height * (1 - EDGE.bottom)),
			);
		}
	}

	private waypointFor(id: string): Waypoint {
		const known = this.waypoints.get(id);
		if (known !== undefined) return known;
		const label = new Instance("TextLabel");
		label.Name = "Waypoint";
		label.AnchorPoint = new Vector2(0.5, 0.5);
		label.Size = UDim2.fromOffset(104, 22);
		label.BackgroundColor3 = INK;
		label.BackgroundTransparency = 0.2;
		label.BorderSizePixel = 0;
		label.FontFace = STRONG;
		label.TextSize = 14;
		label.TextColor3 = BRASS;
		const corner = new Instance("UICorner");
		corner.CornerRadius = new UDim(0, 3);
		corner.Parent = label;
		label.Parent = this.gui;
		const waypoint: Waypoint = { label, target: Vector3.zero };
		this.waypoints.set(id, waypoint);
		return waypoint;
	}
}
