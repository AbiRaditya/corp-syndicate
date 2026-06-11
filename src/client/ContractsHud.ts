/**
 * ContractsHud: minimal corporate terminal overlay showing active contracts,
 * live items-per-minute, and the credit balance.
 */

import { itemName } from "shared/items";
import { ContractsUpdate } from "shared/types";

export class ContractsHud {
	private readonly label: TextLabel;

	constructor() {
		const playerGui = game.GetService("Players").LocalPlayer.WaitForChild("PlayerGui") as PlayerGui;

		const gui = new Instance("ScreenGui");
		gui.Name = "ContractsHud";
		gui.ResetOnSpawn = false;

		const frame = new Instance("Frame");
		frame.Size = UDim2.fromOffset(380, 240);
		frame.Position = UDim2.fromOffset(12, 12);
		frame.BackgroundColor3 = Color3.fromRGB(10, 14, 18);
		frame.BackgroundTransparency = 0.25;
		frame.BorderSizePixel = 0;
		frame.Parent = gui;

		const label = new Instance("TextLabel");
		label.Size = UDim2.fromScale(1, 1);
		label.Position = UDim2.fromOffset(0, 0);
		label.BackgroundTransparency = 1;
		label.Font = Enum.Font.Code;
		label.TextSize = 14;
		label.TextColor3 = Color3.fromRGB(140, 255, 170);
		label.TextXAlignment = Enum.TextXAlignment.Left;
		label.TextYAlignment = Enum.TextYAlignment.Top;
		label.Text = "SYNDICATE UPLINK\nAwaiting contract feed...";
		label.Parent = frame;

		const padding = new Instance("UIPadding");
		padding.PaddingLeft = new UDim(0, 10);
		padding.PaddingTop = new UDim(0, 8);
		padding.Parent = frame;

		gui.Parent = playerGui;
		this.label = label;
	}

	public update(data: ContractsUpdate): void {
		const lines = new Array<string>();
		lines.push("SYNDICATE UPLINK");
		lines.push(`Credits: ${data.credits}`);
		lines.push("");
		lines.push("ACTIVE CONTRACTS");
		if (data.contracts.size() === 0) {
			lines.push("  (none — awaiting demand)");
		}
		for (const c of data.contracts) {
			const minutes = math.floor(c.remaining / 60);
			const seconds = math.floor(c.remaining % 60);
			lines.push(
				`  #${c.id} ${itemName(c.itemType)}: ${c.delivered}/${c.required}  ${string.format("%d:%02d", minutes, seconds)}  (+${c.reward})`,
			);
		}
		lines.push("");
		lines.push("THROUGHPUT (IPM)");
		for (const [itemType, ipm] of data.ipm) {
			if (ipm > 0) {
				lines.push(`  ${itemName(itemType)}: ${string.format("%.1f", ipm)}`);
			}
		}
		this.label.Text = lines.join("\n");
	}
}
