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
	private readonly moods = new Map<string, number>();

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

	/** Hold a gesture, for a while or until told otherwise. */
	public show({ record, setup }: Body, mood: Mood | undefined, seconds?: number): void {
		const turn = (this.moods.get(setup.id) ?? 0) + 1;
		this.moods.set(setup.id, turn);
		if (record.GetAttribute(FighterAttribute.Mood) !== mood) record.SetAttribute(FighterAttribute.Mood, mood);
		if (seconds === undefined || mood === undefined) return;
		task.delay(seconds, () => {
			if (this.moods.get(setup.id) === turn) record.SetAttribute(FighterAttribute.Mood, undefined);
		});
	}

	public forget(id: string): void {
		this.spoke.delete(id);
		this.last.delete(id);
		this.moods.delete(id);
	}
}
