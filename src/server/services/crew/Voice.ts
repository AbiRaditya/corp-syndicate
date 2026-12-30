/** Lets recruits be themselves out loud, without ever getting in the way of what matters. */

import { Body, FighterService } from "server/services/FighterService";
import { speak } from "server/world/Speech";
import { isUp } from "shared/combat/combatRules";
import { Mood } from "shared/combat/moods";
import { Moment, OUTBURSTS, SIDE_SPEAKS_AGAIN, SPEAKS_AGAIN } from "shared/crew/lines";
import { FighterAttribute } from "shared/tags";

const MOOD_SECONDS = 1.3;

export class Voice {
	private readonly spoke = new Map<string, number>();
	private readonly sideSpoke = new Map<string, number>();
	private readonly last = new Map<string, string>();
	/** Gestures that are going on right now, and how each stands the rest of the time. */
	private readonly moods = new Map<string, number>();
	private readonly usual = new Map<string, string>();

	constructor(private readonly fighters: FighterService) {}

	/** Something happened that they may have an opinion about. Returns whether they said it. */
	public react(body: Body, moment: Moment): boolean {
		const { id, team } = body.setup;
		const { nature } = body.stats;
		const outburst = nature !== undefined ? OUTBURSTS[nature.trait]?.[moment] : undefined;
		if (outburst === undefined || !isUp(body.fighter)) return false;
		const now = os.clock();
		if (now - (this.spoke.get(id) ?? -math.huge) < SPEAKS_AGAIN) return false;
		if (now - (this.sideSpoke.get(team) ?? -math.huge) < SIDE_SPEAKS_AGAIN) return false;
		// Nobody jokes while one of them is lying there.
		if (this.fighters.alongside(body).some((other) => other.fighter.downSince !== undefined)) return false;
		this.spoke.set(id, now);
		this.sideSpoke.set(team, now);
		const fresh = outburst.lines.filter((line) => line !== this.last.get(id));
		const line = fresh[math.random(0, fresh.size() - 1)] ?? outburst.lines[0];
		this.last.set(id, line);
		speak(body.model, line);
		if (outburst.mood !== undefined) this.show(body, outburst.mood, MOOD_SECONDS);
		if (outburst.hops === true) body.humanoid.Jump = true;
		return true;
	}

	/** Whatever somebody else wants them to say, with a gesture if it calls for one. */
	public say(body: Body, line: string, mood?: Mood): void {
		speak(body.model, line);
		if (mood === undefined) return;
		this.show(body, mood, MOOD_SECONDS);
		if (mood === "startled") body.humanoid.Jump = true;
	}

	/** How they stand from now on, whenever nothing else is going on. */
	public settle(body: Body, mood: string | undefined): void {
		const { id } = body.setup;
		if (this.usual.get(id) === mood) return;
		if (mood === undefined) this.usual.delete(id);
		else this.usual.set(id, mood);
		if (!this.moods.has(id)) body.record.SetAttribute(FighterAttribute.Mood, mood);
	}

	/** One gesture, and then back to how they were. */
	public show({ record, setup }: Body, mood: Mood, seconds: number): void {
		const { id } = setup;
		const turn = os.clock();
		this.moods.set(id, turn);
		record.SetAttribute(FighterAttribute.Mood, mood);
		task.delay(seconds, () => {
			if (this.moods.get(id) !== turn) return;
			this.moods.delete(id);
			record.SetAttribute(FighterAttribute.Mood, this.usual.get(id));
		});
	}

	public forget(id: string): void {
		this.spoke.delete(id);
		this.last.delete(id);
		this.moods.delete(id);
		this.usual.delete(id);
	}
}
