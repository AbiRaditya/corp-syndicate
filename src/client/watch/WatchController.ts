/** Sneaking, as the player sees and hears it: who wonders, what was tossed, whether they are out of sight, and when it gets loud. */

import { NoiseName, playAt, playEverywhere } from "client/combat/sounds";
import { CombatController } from "client/controllers/CombatController";
import { bind } from "client/input";
import { Shout } from "client/ui/field/Shout";
import { Hud } from "client/ui/Hud";
import { playTune } from "client/ui/tunes";
import { Flight } from "client/watch/Flight";
import { Marks } from "client/watch/Marks";
import { FighterView, lookAlong, watchMood } from "client/world";
import { RemoteName, waitForRemote } from "shared/remotes";
import { WatchEvent, WatchState } from "shared/watch/events";
import { TOSS_AGAIN } from "shared/watch/toss";

const Players = game.GetService("Players");
const RunService = game.GetService("RunService");

/** One for every step, so that a glance away costs nothing. */
const STEPS: Partial<Record<WatchState, NoiseName>> = {
	curious: "wonders",
	searching: "searches",
	alarmed: "knows",
};

export class WatchController {
	private readonly gui = new Instance("ScreenGui");
	private readonly marks = new Marks();
	private readonly flight = new Flight();
	private readonly states = new Map<string, WatchState>();
	private readonly shout = new Shout(this.gui);
	private tossedAt = -math.huge;
	private me: FighterView | undefined;

	constructor(
		private readonly hud: Hud,
		private readonly combat: CombatController,
	) {
		const { gui } = this;
		gui.Name = "Watch";
		gui.ResetOnSpawn = false;
		gui.ScreenInsets = Enum.ScreenInsets.DeviceSafeInsets;
		gui.ZIndexBehavior = Enum.ZIndexBehavior.Sibling;
		gui.Parent = Players.LocalPlayer.WaitForChild("PlayerGui");

		const remote = waitForRemote(RemoteName.Watch);
		bind({ name: "Toss", key: Enum.KeyCode.Z, button: hud.toss }, () => this.toss(remote));
		remote.OnClientEvent.Connect((event) => this.hear(event as WatchEvent));
		RunService.RenderStepped.Connect((dt) => {
			this.marks.draw(dt);
			this.flight.draw();
		});
	}

	public refresh(fighters: ReadonlyArray<FighterView>): void {
		const quiet = watchMood() === "quiet";
		this.me = fighters.find((each) => each.mine && each.slot === 0);
		const mood = watchMood();
		this.hud.setMood(mood === "quiet" && this.me?.hidden === true ? "hidden" : mood);
		this.marks.refresh(fighters, quiet);
		for (const { id, alert, root } of fighters) {
			const before = this.states.get(id);
			if (alert === before) continue;
			if (alert === undefined) {
				this.states.delete(id);
				continue;
			}
			this.states.set(id, alert);
			const sound = quiet ? STEPS[alert] : undefined;
			if (sound === undefined || root === undefined) continue;
			// Heard from where they are, so a sound alone says where to look.
			playAt(sound, root.Position);
		}
		for (const [id] of this.states) if (!fighters.some((each) => each.id === id)) this.states.delete(id);
		if (quiet) this.hud.setToss(math.clamp((os.clock() - this.tossedAt) / TOSS_AGAIN, 0, 1));
	}

	private toss(remote: RemoteEvent): void {
		const now = os.clock();
		const { me } = this;
		if (watchMood() !== "quiet" || me === undefined || me.holding !== "" || me.down) return;
		if (now - this.tossedAt < TOSS_AGAIN) return;
		this.tossedAt = now;
		const { position } = lookAlong(this.combat.pointer(), me.model !== undefined ? [me.model] : []);
		remote.FireServer(position);
	}

	private hear(event: WatchEvent): void {
		if (event.kind === "toss") this.flight.start(event.from, event.to, event.seconds);
		else if (event.kind === "gadget") {
			this.flight.spread(event.at.sub(new Vector3(0, 2.9, 0)), 26);
			if (event.noise === "phone") this.ring(event.at, event.seconds);
			else playAt("hiss", event.at);
		} else this.getLoud(event);
	}

	private ring(at: Vector3, seconds: number): void {
		for (let after = 0; after < seconds; after += 2.8) task.delay(after, () => playAt("phone", at));
	}

	/** One word, and who told everybody. Then it is over with words. */
	private getLoud({ bell, who, why }: Extract<WatchEvent, { kind: "loud" }>): void {
		this.shout.say("Loud!", who !== undefined ? `${who} ${why}` : why);
		playTune("horn");
		if (bell) for (let i = 0; i < 3; i++) task.delay(i * 0.8, () => playEverywhere("alarm"));
	}
}
