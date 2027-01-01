/**
 * Where to go next: the loot while hands are empty, the car or van once they
 * are full. Labels stick to the edge of the screen when the place is out of view.
 */

import { isTouch } from "client/ui/field/Stage";
import { BRASS, GAUGE, IVORY, NIGHT } from "client/ui/family/theme";
import { edged, outline, words } from "client/ui/plates";
import { FighterView, flat, isGuarding, myRaid, raidLoot } from "client/world";
import { distance, LootKind, Point } from "shared/carry/carryRules";

const Players = game.GetService("Players");
const RunService = game.GetService("RunService");
const Workspace = game.GetService("Workspace");
/** This many have words and a distance beside their arrow. */
const WITH_WORDS = 2;
const SMALL = 0.62;
/** Somebody who is down, the goal and the way out come before any loot, however near that is. */
const FIRST = 100_000;
/** Close up, the thing itself is easier to see than its label. */
const HIDE_WITHIN = 14;
/** Share of the screen kept free on each side: left, right, top, bottom. The HUD lives there. */
const EDGE = { left: 0.14, right: 0.14, top: 0.24, bottom: 0.36 };
/** The corner where the crew is, as a part of the screen. Nothing else is drawn there. */
const CREW = { wide: 0.38, tall: 0.42 };
/** And the corner of the right thumb. */
const THUMBS = { from: 0.6, bottom: 0.52 };

const LABELS: Record<LootKind, string> = { cash: "Cash", crate: "Crate", jewel: "Jewelry" };

/** The strokes of the arrow, and how far apart they are. */
const STROKES = 2;
const DOWN = 11;
/** Between a name and the edge of the screen. */
const CLEAR = 10;
/** From the distance to the arrow. */
const UNDER = 26;

interface Waypoint {
	readonly holder: Frame;
	readonly label: TextLabel;
	/** Points down at the place, or towards it from the edge of the screen. */
	readonly arrow: Frame;
	readonly size: UIScale;
	target: Vector3;
}

/** How far above a thing its mark hangs. */
const OVER = 4;

/** "the cash box" as it is written over it. */
function called(title: string): string {
	const name = title.gsub("^the ", "")[0];
	return name.sub(1, 1).upper() + name.sub(2);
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
		const shown = new Map<string, number>();
		const me = fighters.find((each) => each.mine && each.slot === 0);
		const raid = myRaid();
		const show = (id: string, text: string, at: Point, height: number, urgent = false) => {
			const gap = distance(flat(me!.root!.Position), at);
			if (gap < HIDE_WITHIN) return;
			shown.set(id, urgent ? gap - FIRST : gap);
			const waypoint = this.waypointFor(id);
			waypoint.target = new Vector3(at.x, height, at.z);
			waypoint.label.Text = `${text}  ${math.floor(gap / 3)} m`;
		};
		if (me?.root !== undefined && raid?.phase === "raid") {
			for (const each of fighters) {
				if (!each.mine || each.slot === 0 || !each.down || each.carried || each.root === undefined) continue;
				if (each.encounter === me.encounter) show(each.id, each.name, flat(each.root.Position), 6, true);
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
					show(
						tostring(item.id),
						job && item.kind !== "crate" ? called(item.title) : LABELS[item.kind],
						item.position,
						item.height + OVER,
					);
				}
			}
			const loaded = loot.some((item) => item.state === "delivered");
			// On a job there may be nothing to take yet, and then the car is not the place to go.
			const heading = me.holding !== "" || (raid.role === "job" ? loaded : free.size() === 0 || (job && loaded));
			const place = raid.role === "takeover" ? "Here" : job ? "Car" : "Van";
			if (raid.goal !== undefined) show("goal", raid.goal.label, raid.goal.at, (raid.goal.height ?? 0) + 8, true);
			else if (raid.car !== undefined && heading) show("car", place, raid.car, 8, true);
		}
		for (const [id, waypoint] of this.waypoints) {
			if (shown.has(id)) continue;
			waypoint.holder.Destroy();
			this.waypoints.delete(id);
		}
		// Too many words in the air hide the street. The nearest two have theirs, and the rest only point.
		const order = new Array<[id: string, gap: number]>();
		for (const [id, gap] of shown) order.push([id, gap]);
		order.sort(([, a], [, b]) => a < b);
		order.forEach(([id], index) => {
			const waypoint = this.waypoints.get(id);
			if (waypoint === undefined) return;
			const named = index < WITH_WORDS;
			waypoint.label.Visible = named;
			waypoint.size.Scale = named ? 1 : SMALL;
		});
	}

	private follow(): void {
		const camera = Workspace.CurrentCamera;
		if (camera === undefined) return;
		const { X: width, Y: height } = camera.ViewportSize;
		for (const [, { arrow, holder, label, target }] of this.waypoints) {
			const [seen] = camera.WorldToViewportPoint(target);
			// Behind the camera everything is mirrored, so turn it back and push it out to the side.
			const behind = seen.Z < 0;
			const x = behind ? (seen.X < width / 2 ? width : 0) : seen.X;
			const y = behind ? height : seen.Y;
			const across = math.clamp(x, width * EDGE.left, width * (1 - EDGE.right));
			const top = across < width * CREW.wide ? CREW.tall : EDGE.top;
			const bottom = across > width * THUMBS.from && isTouch() ? THUMBS.bottom : EDGE.bottom;
			const at = new Vector2(across, math.clamp(y, height * top, height * (1 - bottom)));
			holder.Position = UDim2.fromOffset(at.X, at.Y);
			// A long name at the edge of the screen leans inwards, and stays whole.
			const half = label.TextBounds.X / 2 + CLEAR;
			label.Position = UDim2.fromOffset(math.clamp(at.X, half, math.max(half, width - half)) - at.X, 0);
			const off = new Vector2(x, y).sub(at);
			const aside = off.Magnitude > 1;
			arrow.Rotation = aside ? math.deg(math.atan2(off.Y, off.X)) - 90 : 0;
		}
	}

	private waypointFor(id: string): Waypoint {
		const known = this.waypoints.get(id);
		if (known !== undefined) return known;
		const holder = new Instance("Frame");
		holder.Name = "Waypoint";
		holder.BackgroundTransparency = 1;
		holder.Size = UDim2.fromOffset(0, 0);
		const label = words(holder, "Where", 18, GAUGE, IVORY);
		label.AnchorPoint = new Vector2(0.5, 1);
		label.Size = UDim2.fromOffset(180, 22);
		label.TextXAlignment = Enum.TextXAlignment.Center;
		edged(label, 1.3);
		const arrow = new Instance("Frame");
		arrow.Name = "Arrow";
		arrow.BackgroundTransparency = 1;
		arrow.AnchorPoint = new Vector2(0.5, 0.5);
		arrow.Position = UDim2.fromOffset(0, UNDER - 10);
		arrow.Size = UDim2.fromOffset(30, 26);
		for (let index = 0; index < STROKES; index++)
			for (const side of [-1, 1]) {
				const stroke = new Instance("Frame");
				stroke.AnchorPoint = new Vector2(0.5, 0.5);
				stroke.Position = new UDim2(0.5, side * 7, 0, 8 + index * DOWN);
				stroke.Size = UDim2.fromOffset(20, 5);
				stroke.Rotation = side * -38;
				stroke.BackgroundColor3 = BRASS;
				stroke.BorderSizePixel = 0;
				outline(stroke, NIGHT, 1.5);
				stroke.Parent = arrow;
			}
		const size = new Instance("UIScale");
		size.Parent = arrow;
		arrow.Parent = holder;
		holder.Parent = this.gui;
		const waypoint: Waypoint = { holder, label, arrow, size, target: Vector3.zero };
		this.waypoints.set(id, waypoint);
		return waypoint;
	}
}
