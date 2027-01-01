/**
 * Everything that takes a moment: picking up, loading, recovering, opening,
 * driving off. The server works out what the action button would do for each
 * Boss, tells their screen, and does it once the button was held long enough.
 */

import { Body, FighterService } from "server/services/FighterService";
import { ActionTimers } from "shared/combat/actionTimers";
import { isUp } from "shared/combat/combatRules";
import { isExposed } from "shared/combat/melee";
import { FighterAttribute, MOST_TEXT } from "shared/tags";

const Workspace = game.GetService("Workspace");

export interface Chore {
	/** What is being done to what. A different key starts over. */
	readonly key: string;
	/** On the button. */
	readonly label: string;
	/** 0 happens the moment the button is pressed. */
	readonly seconds: number;
	readonly done: () => void;
}

type Source = (body: Body) => Chore | undefined;

export class HandsService {
	private readonly timers = new ActionTimers();
	private readonly sources = new Array<Source>();
	private readonly pressing = new Set<string>();
	private readonly current = new Map<string, Chore>();

	/** Somebody finished something. */
	public onDone: (body: Body) => void = () => {};

	constructor(private readonly fighters: FighterService) {}

	/** What somebody is busy with right now. */
	public doing(id: string): string | undefined {
		return this.timers.running(id)?.key;
	}

	/** Somewhere a Boss's button can find something to do. The first with an answer wins. */
	public offer(source: Source): void {
		this.sources.push(source);
	}

	/** A Boss holds the button down, or lets go. */
	public press(id: string, on: boolean): void {
		if (!on) {
			this.pressing.delete(id);
			this.stop(id);
			return;
		}
		const body = this.fighters.get(id);
		const chore = body !== undefined ? this.find(body) : undefined;
		if (chore?.seconds === 0) {
			chore.done();
			if (body !== undefined) this.onDone(body);
		} else this.pressing.add(id);
	}

	/** Crew decide for themselves. Call every step with what they are doing, or nothing. */
	public work(body: Body, chore: Chore | undefined): void {
		const { id } = body.setup;
		if (chore === undefined || !this.able(body)) this.stop(id);
		else this.keepAt(id, chore);
	}

	/** A hit: start over. */
	public interrupt(id: string): void {
		this.stop(id);
	}

	public forget(id: string): void {
		this.pressing.delete(id);
		this.stop(id);
	}

	public step(): void {
		for (const body of this.fighters.all()) {
			if (!body.setup.isPlayer) continue;
			const { id } = body.setup;
			const chore = this.find(body);
			this.write(body, FighterAttribute.Offer, (chore?.label ?? "").sub(1, MOST_TEXT));
			this.write(body, FighterAttribute.OfferHeld, (chore?.seconds ?? 0) > 0);
			if (chore !== undefined && chore.seconds > 0 && this.pressing.has(id)) this.keepAt(id, chore);
			else this.stop(id);
		}
		const seconds = (id: string) => this.current.get(id)?.seconds ?? math.huge;
		for (const [id] of this.timers.finished(os.clock(), seconds)) {
			const chore = this.current.get(id);
			this.current.delete(id);
			// One press does one thing.
			this.pressing.delete(id);
			this.showProgress(id, undefined);
			chore?.done();
			const body = this.fighters.get(id);
			if (body !== undefined) this.onDone(body);
		}
	}

	private find(body: Body): Chore | undefined {
		if (!this.able(body)) return undefined;
		for (const source of this.sources) {
			const chore = source(body);
			if (chore !== undefined) return chore;
		}
		return undefined;
	}

	private able(body: Body): boolean {
		return isUp(body.fighter) && body.humanoid.Health > 0 && !isExposed(body.fighter.stance);
	}

	private keepAt(id: string, chore: Chore): void {
		const fresh = this.timers.running(id)?.key !== chore.key;
		this.timers.hold(id, chore.key, os.clock());
		this.current.set(id, chore);
		if (fresh) this.showProgress(id, chore.seconds);
	}

	private stop(id: string): void {
		if (this.timers.running(id) === undefined) return;
		this.timers.stop(id);
		this.current.delete(id);
		this.showProgress(id, undefined);
	}

	private showProgress(id: string, seconds: number | undefined): void {
		const body = this.fighters.get(id);
		if (body === undefined) return;
		const done = seconds !== undefined ? Workspace.GetServerTimeNow() + seconds : undefined;
		body.record.SetAttribute(FighterAttribute.WorkDoneAt, done);
		body.record.SetAttribute(FighterAttribute.WorkSeconds, seconds);
	}

	private write(body: Body, name: FighterAttribute, value: string | boolean): void {
		if (body.record.GetAttribute(name) !== value) body.record.SetAttribute(name, value);
	}
}
