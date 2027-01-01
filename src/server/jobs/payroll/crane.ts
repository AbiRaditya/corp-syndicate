/** Foreman Crane on the night he trusts nobody: down the stairs with the case in his hand, stopping to count it, and off to his car. */

import { buildCase } from "server/jobs/payroll/fittings";
import { Goal, Scene } from "server/jobs/scene";
import { Body } from "server/services/FighterService";
import { Guard } from "server/watch/Guard";
import { Watch } from "server/watch/Watch";
import { isUp } from "shared/combat/combatRules";
import { CRANE_WALK, FOREMAN, OVER_THE_RAILING } from "shared/jobs/payroll";
import { GALLERY } from "shared/places/steelworks";
import { Spot } from "shared/world/districtLayout";

/** He looks round when somebody is this close. */
const NOTICES = 9;
const PACE = 9;
/** Longer than this on one leg, and something has taken his mind off it. */
const FORGETS = 9;
/** Longer than he waits anywhere. */
const STANDS_BY = 30;
const ARRIVED = 4;
/** The handle, and the long side along his leg. */
const IN_HIS_HAND = new CFrame(0, -0.2, 0).mul(CFrame.Angles(0, math.pi / 2, 0));

export class CraneWalk {
	private held: Model | undefined;
	private leg = 0;
	private sentAt = 0;
	private legUntil: number | undefined;

	constructor(
		private readonly scene: Scene,
		private readonly watch: Watch,
		/** The case lies here now, and anybody can take it. */
		private readonly dropped: (at: Spot) => void,
	) {}

	private guard(): Guard | undefined {
		return this.watch.guards.find(({ plan }) => plan.name === FOREMAN.name);
	}

	private body(): Body | undefined {
		return this.guard()?.body();
	}

	public goal(): Goal | undefined {
		const body = this.body();
		if (body === undefined) return undefined;
		const height = math.max(0, body.root.Position.Y - 3);
		return { at: this.scene.spotOf(body), label: FOREMAN.name, height };
	}

	public begin(level: Instance): void {
		const hand = this.body()?.model.FindFirstChild("RightHand");
		if (hand !== undefined && hand.IsA("BasePart")) {
			const held = buildCase(hand.CFrame.mul(IN_HIS_HAND), false, level);
			for (const part of held.GetChildren()) {
				if (!part.IsA("BasePart")) continue;
				const weld = new Instance("WeldConstraint");
				weld.Part0 = hand;
				weld.Part1 = part;
				weld.Parent = part;
				part.Massless = true;
				part.Anchored = false;
			}
			this.held = held;
		}
		this.send();
	}

	/** On his way again: at a stroll while it is quiet, and with his crowbar out when it is not. */
	public send(): void {
		const guard = this.guard();
		if (guard === undefined) return;
		const at = this.scene.world(CRANE_WALK[this.leg].at);
		this.sentAt = this.scene.now();
		if (this.watch.isLoud()) this.scene.on.crew.repost(guard.id, { ...at, floor: 0 });
		else guard.run([{ to: { ...at, y: 0 }, pace: PACE, seconds: STANDS_BY }]);
	}

	public step(): void {
		const { scene, watch } = this;
		const body = this.body();
		const upstairs = body !== undefined && body.root.Position.Y > GALLERY / 2;
		if (body === undefined || !isUp(body.fighter)) {
			if (upstairs) scene.say(FOREMAN.name, "My case! It went over the railing!");
			this.drop(body === undefined || upstairs ? OVER_THE_RAILING : scene.spotOf(body));
			return;
		}
		const boss = scene.boss();
		const close = boss !== undefined && boss.root.Position.sub(body.root.Position).Magnitude < NOTICES;
		if (close && !watch.isLoud()) {
			scene.say(FOREMAN.name, "Hey! Hands off my... off the company's case!");
			watch.raise("Crane holds on to his case");
		}
		const { at, waits } = CRANE_WALK[this.leg];
		if (upstairs || !scene.near(scene.spotOf(body), at, ARRIVED)) {
			const lost = scene.now() - this.sentAt > FORGETS;
			if (lost && (watch.isLoud() || this.guard()?.isFree() === true)) this.send();
			return;
		}
		if (this.leg === CRANE_WALK.size() - 1) {
			scene.say(FOREMAN.name, "In the trunk. Nobody touches my car.");
			watch.raise("Crane wants his car watched");
			this.drop(at);
			return;
		}
		const now = scene.now();
		this.legUntil ??= now + waits;
		if (now < this.legUntil) return;
		this.legUntil = undefined;
		this.leg += 1;
		this.send();
	}

	private drop(at: Spot): void {
		this.held?.Destroy();
		this.held = undefined;
		this.dropped(at);
	}
}
