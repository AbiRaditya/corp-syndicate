/** The one action button, running, and the lines at the top of the screen. */

import { bind } from "client/input";
import { Hud } from "client/ui/Hud";
import { crateCount, FighterView, LootView, money, myBalance, myRaid, raidLoot, RaidView } from "client/world";
import { nextStep } from "shared/family/guidance";
import { FamilyView } from "shared/family/messages";
import { RemoteName, waitForRemote } from "shared/remotes";

const UserInputService = game.GetService("UserInputService");
/** Things that do not take a moment. */
const INSTANT: ReadonlyArray<string> = [
	"Put down",
	"Talk to",
	"Knock",
	"Read the",
	"Open the",
	"Car, suit",
	"Hide ",
	"Come out",
	"Grab the",
	"Throw the",
	"Flip the",
	"Roll the",
	"Push the",
	"Pull the shelf",
	"Pull the switch",
	"Slam the",
	"Shove the",
	"Turn the",
];

function isInstant(offer: string): boolean {
	return INSTANT.some((start) => offer.sub(1, start.size()) === start);
}

function clock(seconds: number): string {
	return "%d:%02d".format(math.floor(seconds / 60), seconds % 60);
}

function describeRaid(raid: RaidView): string {
	const { role, rival, secondsLeft, task } = raid;
	const preparing = raid.phase === "prepare";
	if (role === "job" || role === "takeover") return task;
	if (role === "last stand") return `${clock(secondsLeft)} · ${task}`;
	if (role === "attacker") {
		return preparing ? `Raiding ${rival}. Go in ${secondsLeft}` : `${clock(secondsLeft)} to get it to the van`;
	}
	if (role === "defender") {
		return preparing ? `Get ready. They come in ${secondsLeft}` : `${clock(secondsLeft)} to hold them off`;
	}
	return preparing ? `${rival} is raiding you! ${secondsLeft}` : `Your guards have it. ${clock(secondsLeft)} left`;
}

function sum(loot: ReadonlyArray<LootView>, kind: LootView["kind"], deliveredOnly: boolean): number {
	let total = 0;
	for (const item of loot) {
		if (item.kind === kind && (!deliveredOnly || item.state === "delivered")) total += item.amount;
	}
	return total;
}

function describeHaul(loot: ReadonlyArray<LootView>): string {
	const parts = [`${money(sum(loot, "cash", true))} of ${money(sum(loot, "cash", false))}`];
	const crates = sum(loot, "crate", false);
	if (crates > 0) parts.push(`${sum(loot, "crate", true)} of ${crateCount(crates)}`);
	if (sum(loot, "jewel", true) > 0) parts.push("jewelry");
	return parts.join(", ");
}

export class HandsController {
	private running = false;
	private advice: string | undefined;
	/** For whatever should be seen before the server has answered. */
	public onPress: () => void = () => {};
	private readonly sprint = waitForRemote(RemoteName.Sprint);
	private readonly action = waitForRemote(RemoteName.Action);

	constructor(private readonly hud: Hud) {
		bind(
			{ name: "Context", key: Enum.KeyCode.E, button: hud.context },
			() => {
				this.action.FireServer(true);
				this.onPress();
			},
			() => this.action.FireServer(false),
		);
		bind(
			{ name: "Run", key: Enum.KeyCode.LeftShift },
			() => this.setRunning(true),
			() => this.setRunning(false),
		);
		hud.run.Activated.Connect(() => this.setRunning(!this.running));
		waitForRemote(RemoteName.Family).OnClientEvent.Connect((view) => {
			this.advice = nextStep((view as FamilyView).state);
		});
		// Switching windows swallows the key release.
		UserInputService.WindowFocusReleased.Connect(() => {
			this.setRunning(false);
			this.action.FireServer(false);
		});
	}

	public refresh(fighters: ReadonlyArray<FighterView>): void {
		const raid = myRaid();
		this.hud.setHeadline(this.headline(raid));
		// Someone running out of time matters more than anything else.
		const urgent = fighters.find((each) => each.mine && each.down && !each.carried && each.rescueIn !== undefined);
		const advice = raid !== undefined ? describeRaid(raid) : this.advice;
		this.hud.setMessage(
			urgent !== undefined && raid?.role !== "away"
				? `Get ${urgent.name} to safety: ${urgent.rescueIn} seconds`
				: advice,
		);

		const me = fighters.find((each) => each.mine && each.slot === 0);
		if (me === undefined) return;
		this.hud.setRun(this.running, me.holding === "");
		if (me.down || me.offer === "") this.hud.setContext("", false);
		else this.hud.setContext(me.offer, true, !isInstant(me.offer));
		this.hud.setProgress(me.progress);
	}

	private headline(raid: RaidView | undefined): string {
		if (raid === undefined || raid.role === "away") {
			const { cash, crates } = myBalance();
			return `${money(cash)}   ${crateCount(crates)}`;
		}
		const loot = raidLoot();
		if (raid.role === "attacker" || raid.role === "defender") {
			return `${raid.role === "attacker" ? "Van" : "They have"}: ${describeHaul(loot)}`;
		}
		if (raid.role === "last stand" || loot.size() === 0) return raid.rival;
		const loaded = loot.filter((item) => item.state === "delivered").size();
		return `${raid.rival}: ${loaded} of ${loot.size()} loaded`;
	}

	private setRunning(on: boolean): void {
		if (this.running === on) return;
		this.running = on;
		this.sprint.FireServer(on);
	}
}
