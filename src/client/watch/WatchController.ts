/** Sneaking, as the player sees and hears it: who wonders, what was tossed, whether they are out of sight, and when it gets loud. */

import { isCalm } from "client/combat/comfort";
import { NoiseName, playAt, playEverywhere } from "client/combat/sounds";
import { CombatController } from "client/controllers/CombatController";
import { bind } from "client/input";
import { CREAM, HEADING, isCompact, STRONG } from "client/ui/family/theme";
import { Hud } from "client/ui/Hud";
import { edged, words } from "client/ui/plates";
import { Eye } from "client/watch/Eye";
import { Flight } from "client/watch/Flight";
import { Marks } from "client/watch/Marks";
import { FighterView, lookAlong, watchMood } from "client/world";
import { RemoteName, waitForRemote } from "shared/remotes";
import { WatchEvent, WatchState } from "shared/watch/events";
import { TOSS_AGAIN } from "shared/watch/toss";

const Players = game.GetService("Players");
const RunService = game.GetService("RunService");
const TweenService = game.GetService("TweenService");

/** One for every step, so that a glance away costs nothing. */
const STEPS: Partial<Record<WatchState, NoiseName>> = {
	curious: "wonders",
	searching: "searches",
	alarmed: "knows",
};
const LOUD_SECONDS = 2.2;

export class WatchController {
	private readonly gui = new Instance("ScreenGui");
	private readonly marks = new Marks(this.gui);
	private readonly flight = new Flight();
	private readonly states = new Map<string, WatchState>();
	private readonly word = words(this.gui, "Loud", 52, HEADING, CREAM);
	private readonly because = words(this.gui, "Why", 20, STRONG, CREAM);
	private readonly hidden = new Instance("Frame");
	private tossedAt = -math.huge;
	private me: FighterView | undefined;

	constructor(
		private readonly hud: Hud,
		private readonly combat: CombatController,
	) {
		const { because, gui, hidden, word } = this;
		gui.Name = "Watch";
		gui.ResetOnSpawn = false;
		gui.ScreenInsets = Enum.ScreenInsets.DeviceSafeInsets;
		for (const [label, y] of [
			[word, 0.3],
			[because, 0.3],
		] as const) {
			label.AnchorPoint = new Vector2(0.5, label === word ? 1 : 0);
			label.Position = UDim2.fromScale(0.5, y);
			label.Size = new UDim2(0.8, 0, 0, label === word ? 56 : 26);
			label.TextXAlignment = Enum.TextXAlignment.Center;
			label.Visible = false;
			edged(label, 1.2);
		}
		// A shut eye and one word, out of the way at the top.
		hidden.Name = "Hidden";
		hidden.AnchorPoint = new Vector2(0.5, 0);
		hidden.BackgroundTransparency = 1;
		hidden.Size = UDim2.fromOffset(120, 44);
		hidden.Position = UDim2.fromScale(0.5, 0.14);
		hidden.Visible = false;
		const eye = new Eye(hidden);
		eye.frame.Position = new UDim2(0.5, 0, 0, 10);
		eye.show(0, "calm");
		const says = words(hidden, "Word", 17, STRONG);
		says.Text = "Out of sight";
		says.TextXAlignment = Enum.TextXAlignment.Center;
		says.Position = UDim2.fromOffset(0, 20);
		says.Size = new UDim2(1, 0, 0, 22);
		edged(says);
		hidden.Parent = gui;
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
		this.hidden.Visible = quiet && this.me?.hidden === true;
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
		for (let after = 0; after < seconds; after += 1.6) task.delay(after, () => playAt("phone", at));
	}

	/** One word, and who told everybody. Then it is over with words. */
	private getLoud({ bell, who, why }: Extract<WatchEvent, { kind: "loud" }>): void {
		const { because, gui, word } = this;
		const small = isCompact(gui.AbsoluteSize);
		word.TextSize = small ? 38 : 52;
		because.TextSize = small ? 16 : 20;
		word.Text = "Loud";
		because.Text = who !== undefined ? `${who} ${why}` : why;
		if (bell) for (let i = 0; i < 3; i++) task.delay(i * 0.8, () => playEverywhere("alarm"));
		const fade = new TweenInfo(isCalm() ? 0 : 0.5, Enum.EasingStyle.Quad, Enum.EasingDirection.In);
		for (const label of [word, because]) {
			label.Visible = true;
			label.TextTransparency = 0;
			const edge = label.FindFirstChildOfClass("UIStroke");
			if (edge !== undefined) edge.Transparency = 0.3;
			task.delay(LOUD_SECONDS, () => {
				TweenService.Create(label, fade, { TextTransparency: 1 }).Play();
				if (edge !== undefined) TweenService.Create(edge, fade, { Transparency: 1 }).Play();
				task.delay(fade.Time, () => (label.Visible = false));
			});
		}
	}
}
