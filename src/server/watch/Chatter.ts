/** Small talk. Two who meet on their rounds have eyes for nobody else for a while. */

import { Guard, Step } from "server/watch/Guard";
import { apart, footing, sameFloor, WatchTools } from "server/watch/tools";
import { Rng } from "shared/rng";
import { SMALL_TALK } from "shared/watch/lines";
import { At } from "shared/watch/senses";

const CHAT_REACH = 11;
const CHATS_AGAIN = 50;

export class Chatter {
	constructor(
		private readonly on: WatchTools,
		private readonly guards: ReadonlyArray<Guard>,
		private readonly rng: Rng,
	) {}

	/** Two who meet have something to say to each other, and eyes for nobody else. */
	public startChats(now: number): void {
		const free = this.guards.filter((guard) => guard.isFree() && now >= guard.chatsFrom);
		for (const one of free) {
			const here = one.body()!;
			const other = free.find((each) => {
				const body = each.body()!;
				const [a, b] = [footing(here), footing(body)];
				if (each === one || apart(a, b) > CHAT_REACH || !sameFloor(a, b)) return false;
				return this.on.combat.clearLine(here.root.Position, body.root.Position);
			});
			if (other === undefined) continue;
			const talk = SMALL_TALK[this.rng.nextInteger(0, SMALL_TALK.size() - 1)];
			const [a, b] = [footing(here), footing(other.body()!)];
			one.run(this.part(talk, 0, b, one));
			other.run(this.part(talk, 1, a, other));
			for (const each of [one, other]) each.chatsFrom = now + CHATS_AGAIN;
			return;
		}
	}

	private part(talk: ReadonlyArray<string>, turn: number, to: At, guard: Guard): Array<Step> {
		const steps: Array<Step> = [{ faces: to, act: turn === 0 ? "wave" : "nod", seconds: 1 }];
		talk.forEach((line, index) =>
			steps.push(
				index % 2 === turn
					? { faces: to, act: "chatting", says: line, seconds: 1.9 }
					: { faces: to, act: index === talk.size() - 1 ? "laugh" : undefined, seconds: 1.9 },
			),
		);
		steps.push({ act: "nod", seconds: 0.5, done: () => guard.resume() });
		return steps;
	}
}
