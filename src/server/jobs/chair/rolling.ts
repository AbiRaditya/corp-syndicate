/** Rolling pickup: read the pager, find the deck, flash the lights, and let him hop in while you roll by. */

import { BOOKKEEPER, GarageJob } from "server/jobs/chair/garage";
import { Goal } from "server/jobs/scene";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { distance } from "shared/carry/carryRules";
import { curbOf, deckAt, DECKS, middleOfDeck } from "shared/jobs/chairLayout";
import { Pickup, planPickup } from "shared/jobs/chairRules";
import { Spot } from "shared/world/districtLayout";

export class RollingJob extends GarageJob {
	protected readonly startLabel = "Get in and read the pager";
	private readonly pickup = new Pickup(planPickup(this.scene.rng));

	protected furnish(): void {
		const { lamps, signs, deck } = this.pickup.plan;
		this.landmarks(lamps, signs);
		this.hide(deck);
		this.showRamp("loop", true);
		this.showRamp("service", true);
	}

	public begin(): void {
		this.scene.say(
			BOOKKEEPER,
			"I won't stand about waiting. You'll have a pager in the car. I'll be where it says.",
		);
	}

	protected started(): void {
		this.scene.say("The pager", this.pickup.pager());
		this.later(3, () => {
			if (!this.aboard)
				this.scene.say(BOOKKEEPER, "Flash your lights on my deck, then roll past the curb. Nice and slow!");
		});
	}

	protected onFoot(): Chore | undefined {
		return undefined;
	}

	protected atTheWheel(here: Spot): Chore | undefined {
		if (this.pickup.phase !== "hiding") return undefined;
		const deck = deckAt(here);
		if (deck === undefined) return undefined;
		return { key: `flash ${deck}`, label: "Flash the headlights", seconds: 0, done: () => this.flash(here) };
	}

	private flash(here: Spot): void {
		const deck = deckAt(here);
		if (deck === undefined) return;
		this.car.flash();
		const { scene, pickup } = this;
		const answer = pickup.flash(deck, os.clock());
		if (answer === "comes") {
			this.comesOut(deck);
			scene.say(BOOKKEEPER, "That's me! Along the lit curb, and don't race!");
		} else if (answer === "wrong deck") {
			scene.say("The stair hut", "Nobody. Only a pigeon, and he isn't talking.");
			scene.say("The pager", pickup.pager());
		}
	}

	protected frame(): void {
		if (this.aboard || !this.car.isDriven()) return;
		const { pickup, car, scene } = this;
		const { deck } = pickup.plan;
		const news = pickup.pass(distance(car.where(), curbOf(deck)), car.speed(), os.clock());
		if (news === "in") {
			this.board();
			scene.say(BOOKKEEPER, "Go, go! The loop is quick, the service exit is close. You choose, you're the Boss!");
		} else if (news !== undefined) {
			this.goesBack(deck);
			scene.say(
				BOOKKEEPER,
				news === "too fast"
					? "I'm a bookkeeper, not an acrobat! Slower! Flash again!"
					: "I can't stand here all night. Flash when you're ready.",
			);
		}
	}

	/** A Driver reads a garage like a book. */
	public pointed(recruit: Body): string | undefined {
		if (this.aboard || !this.is(recruit, "driver")) return undefined;
		const { deck, signs } = this.pickup.plan;
		return `He'll be by the ${signs[deck].lower()}. It's the only curb with a clean way out.`;
	}

	protected driving(): string {
		if (this.aboard) return "Out by the loop or the service exit";
		if (this.pickup.phase === "at curb") return "Roll past the lit curb, slowly";
		return this.pickup.pager().size() <= 28
			? `Pager: ${this.pickup.pager().lower()}`
			: "Read the pager, then flash your lights";
	}

	protected route(): Goal {
		if (this.aboard) return this.wayOut();
		const { phase, plan, wrong } = this.pickup;
		if (phase === "at curb") return { at: curbOf(plan.deck), label: "The curb" };
		const nearest = DECKS.find((deck) => !wrong.has(deck)) ?? plan.deck;
		return { at: { x: 0, z: middleOfDeck(nearest) }, label: "Which deck?" };
	}
}
