/** Markers for what others have seen for you: rivals your Lookout spotted, and the bay Dock watch is calling about. */

import { BRASS, PETROL, STRONG } from "client/ui/family/theme";
import { capsule, words } from "client/ui/plates";
import { FighterView } from "client/world";
import { EffectName, RemoteName, waitForRemote } from "shared/remotes";
import { FighterAttribute, FIGHTERS_FOLDER } from "shared/tags";

const Players = game.GetService("Players");
const ReplicatedStorage = game.GetService("ReplicatedStorage");
const Workspace = game.GetService("Workspace");
const ABOVE_HEAD = new Vector3(0, 4.2, 0);
const DOCK_SECONDS = 3;

export class MarkController {
	private readonly player = Players.LocalPlayer;
	private readonly records = ReplicatedStorage.WaitForChild(FIGHTERS_FOLDER);
	private readonly markers = new Map<string, Attachment>();

	constructor() {
		waitForRemote(RemoteName.Effect).OnClientEvent.Connect((name, at) => {
			if ((name as EffectName) === "dock" && typeIs(at, "Vector3")) this.showDock(at);
		});
	}

	/** It stays at the bay, whoever has the crate by now. */
	private showDock(at: Vector3): void {
		const holder = new Instance("Attachment");
		holder.Name = "DockMark";
		holder.WorldPosition = at;
		const gui = new Instance("BillboardGui");
		gui.Size = UDim2.fromOffset(166, 40);
		gui.AlwaysOnTop = true;
		gui.Adornee = holder;
		const sign = capsule(gui, "Sign");
		sign.Position = UDim2.fromOffset(3, 3);
		sign.Size = new UDim2(1, -6, 1, -6);
		const label = words(sign, "Word", 17, STRONG, BRASS);
		label.Size = UDim2.fromScale(1, 1);
		label.TextXAlignment = Enum.TextXAlignment.Center;
		label.Text = "Crate taken here";
		gui.Parent = holder;
		holder.Parent = Workspace.Terrain;
		task.delay(DOCK_SECONDS, () => holder.Destroy());
	}

	public refresh(fighters: ReadonlyArray<FighterView>): void {
		const now = Workspace.GetServerTimeNow();
		const shown = new Set<string>();
		for (const each of fighters) {
			if (each.mine || each.down || each.encounter === 0) continue;
			const record = this.records.FindFirstChild(each.id);
			if (record?.GetAttribute(FighterAttribute.MarkOwner) !== this.player.UserId) continue;
			const markedUntil = record.GetAttribute(FighterAttribute.MarkUntil) as number;
			const at = record.GetAttribute(FighterAttribute.MarkAt) as Vector3;
			if (markedUntil <= now) continue;
			shown.add(each.id);
			this.markerFor(each.id).WorldPosition = at.add(ABOVE_HEAD);
		}
		for (const [id, marker] of this.markers) {
			if (shown.has(id)) continue;
			marker.Destroy();
			this.markers.delete(id);
		}
	}

	private markerFor(id: string): Attachment {
		const known = this.markers.get(id);
		if (known !== undefined) return known;
		const holder = new Instance("Attachment");
		holder.Name = "LookoutMark";
		const gui = new Instance("BillboardGui");
		gui.Size = UDim2.fromOffset(22, 22);
		// Seen through walls: that is what the Lookout is for.
		gui.AlwaysOnTop = true;
		gui.Adornee = holder;
		const shape = new Instance("Frame");
		shape.AnchorPoint = new Vector2(0.5, 0.5);
		shape.Position = UDim2.fromScale(0.5, 0.5);
		shape.Size = UDim2.fromOffset(13, 13);
		shape.Rotation = 45;
		shape.BackgroundColor3 = BRASS;
		shape.BorderSizePixel = 0;
		const edge = new Instance("UIStroke");
		edge.Color = PETROL;
		edge.Thickness = 2;
		edge.Parent = shape;
		shape.Parent = gui;
		gui.Parent = holder;
		holder.Parent = Workspace.Terrain;
		this.markers.set(id, holder);
		return holder;
	}
}
