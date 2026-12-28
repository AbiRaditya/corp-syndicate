/** The one context button (take, load, lift, put down), running, and the loot count. */

import { bind } from "client/input";
import { Hud } from "client/ui/Hud";
import { FighterView, flat, myLoot } from "client/world";
import { distance, resolveAction } from "shared/carry/carryRules";
import { RemoteName, waitForRemote } from "shared/remotes";
import { ROUND_MESSAGE_ATTRIBUTE } from "shared/tags";

const Players = game.GetService("Players");
const UserInputService = game.GetService("UserInputService");
const player = Players.LocalPlayer;

export class HandsController {
	private running = false;
	private readonly sprint = waitForRemote(RemoteName.Sprint);

	constructor(private readonly hud: Hud) {
		const action = waitForRemote(RemoteName.Action);
		bind({ name: "Context", key: Enum.KeyCode.E, button: hud.context }, () => action.FireServer());
		bind(
			{ name: "Run", key: Enum.KeyCode.LeftShift },
			() => this.setRunning(true),
			() => this.setRunning(false),
		);
		hud.run.Activated.Connect(() => this.setRunning(!this.running));
		// Switching windows swallows the key release.
		UserInputService.WindowFocusReleased.Connect(() => this.setRunning(false));
	}

	public refresh(fighters: ReadonlyArray<FighterView>): void {
		const loot = myLoot();
		this.hud.setProgress(loot.filter((item) => item.state === "delivered").size(), loot.size());
		this.hud.setMessage(player.GetAttribute(ROUND_MESSAGE_ATTRIBUTE) as string | undefined);
		const me = fighters.find((each) => each.mine && each.slot === 0);
		if (me?.root === undefined) return;
		if (me.down) {
			this.hud.setContext("Getting up", false);
			return;
		}
		const here = flat(me.root.Position);
		const carrying = me.holding !== "";
		this.hud.setRun(this.running, !carrying);

		let nearest: number | undefined;
		let what = "";
		for (const item of loot) {
			if (item.state !== "home" && item.state !== "dropped") continue;
			const gap = distance(here, item.position);
			if (nearest === undefined || gap < nearest) {
				nearest = gap;
				what = item.kind;
			}
		}
		for (const each of fighters) {
			if (!each.mine || each.slot === 0 || !each.down || each.carried || each.root === undefined) continue;
			const gap = distance(here, flat(each.root.Position));
			if (nearest === undefined || gap < nearest) {
				nearest = gap;
				what = each.name;
			}
		}
		const vanGap = me.van !== undefined ? distance(here, me.van) : math.huge;
		const button = resolveAction(carrying, vanGap, nearest);
		if (button === "pickup")
			this.hud.setContext(what === "cash" || what === "crate" ? `Take ${what}` : `Lift ${what}`, true);
		else if (button === "deliver")
			this.hud.setContext(me.holding === "person" ? "To safety" : `Load ${me.holding}`, true);
		else if (button === "drop") this.hud.setContext("Put down", true);
		else this.hud.setContext("Take", false);
	}

	private setRunning(on: boolean): void {
		if (this.running === on) return;
		this.running = on;
		this.sprint.FireServer(on);
	}
}
