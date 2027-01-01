/**
 * The things at home that answer when somebody touches them. This finds what
 * a Boss is standing at, lets them have it for as long as it takes, and makes
 * sure nobody gets in anybody's way. What each of them does is in toys/, and
 * where they are is in shared/family/home/toys.ts.
 */

import { Family } from "server/services/FamilyService";
import { Body, FighterService } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { Hall } from "server/services/home/Hall";
import { bags } from "server/services/home/toys/bags";
import { cat } from "server/services/home/toys/cat";
import { coffee } from "server/services/home/toys/coffee";
import { lights } from "server/services/home/toys/lights";
import { paperBin } from "server/services/home/toys/paperBin";
import { photograph } from "server/services/home/toys/photograph";
import { piano } from "server/services/home/toys/piano";
import { safe } from "server/services/home/toys/safe";
import { seats } from "server/services/home/toys/seats";
import { street } from "server/services/home/toys/street";
import { telephone } from "server/services/home/toys/telephone";
import { giveProp } from "server/world/HandProps";
import { Workbench } from "server/world/Workbench";
import { Point } from "shared/carry/carryRules";
import { Strike } from "shared/combat/weapons";
import { GestureId, writeGesture } from "shared/family/home/gestures";
import { Prop } from "shared/family/home/spots";
import { ToyEffect } from "shared/family/home/solo";
import { ToyAsk, ToyNews } from "shared/family/home/toyNews";
import { Clip, NoiseId, TOY_NOISES } from "shared/family/home/toyNoises";
import { nearestToy, Toy, Turns } from "shared/family/home/toys";
import { RemoteName } from "shared/remotes";
import { Rng } from "shared/rng";
import { FighterAttribute } from "shared/tags";
import { homeSite, SITES } from "shared/world/sites";
import { toLocal, toWorld } from "shared/world/worldMap";

const Debris = game.GetService("Debris");

/** Somebody of the family who uses one of these things by themselves. */
export interface User {
	readonly id: number;
	readonly name: string;
	readonly model: Model | undefined;
	readonly at: Point;
}

/** What one thing does that the others do not. Everything in here may be left out. */
export interface Play {
	readonly toy: Toy;
	/** What the button says now. Nothing when there is nothing to do here at the moment. */
	readonly label?: (by: Body) => string | undefined;
	/** Returns false when nothing came of it after all. */
	readonly begin?: (by: Body) => boolean | void;
	/** The button once more, while they still have it. */
	readonly again?: (by: Body) => void;
	/** They let go of it, or were called away. */
	readonly end?: (by: Body) => void;
	readonly asked?: (by: Body, ask: ToyAsk) => void;
	/** They swing at it. */
	readonly struck?: (by: Body, strike: Strike) => void;
	/** One of the family does this here in their free time. */
	readonly used?: (by: User, effect: ToyEffect) => void;
	/** A few times a second. */
	readonly step?: (now: number) => void;
	readonly close?: () => void;
}

/** What every one of them can work with. */
export interface Ground {
	readonly family: Family;
	readonly fighters: FighterService;
	readonly hall: Hall;
	readonly rng: Rng;
	readonly make: Workbench;
	/** The block itself, for whatever stands there already. */
	readonly block: Instance | undefined;
	/** For every screen. */
	readonly tell: (news: ToyNews) => void;
	readonly tellOne: (by: Body, news: ToyNews) => void;
	readonly say: (who: string, line: string) => void;
	readonly noise: (id: NoiseId, at: Vector3) => Sound;
	/** What a Boss does with their hands, for everybody to see. Until told otherwise without `seconds`. */
	readonly hands: (by: Body, gesture: GestureId | undefined, seconds?: number) => void;
	readonly hold: (by: Body, prop: Prop) => void;
	/** Where somebody is, in the studs of the block. */
	readonly spotOf: (by: Body) => Point;
	readonly letGo: (by: Body, toy: string) => void;
	/** Small things on their way, for every screen to draw. */
	readonly glides: RemoteEvent;
	/** Something was kept: let the family's own screens know. */
	readonly publish: () => void;
	readonly holdersOf: (toy: string) => Array<Body>;
}

const MAKERS: ReadonlyArray<(ground: Ground) => ReadonlyArray<Play>> = [
	...[seats, piano, coffee, bags, street, photograph],
	...[lights, telephone, paperBin, safe, cat],
];
/** Heard this far away when nothing else is said. */
const HEARD = 55;

export class ToyBox {
	private readonly folder = new Instance("Folder");
	private readonly turns = new Turns();
	private readonly plays = new Array<Play>();
	private readonly ground: Ground;
	private gestures = 0;
	private closed = false;

	constructor(
		private readonly family: Family,
		private readonly fighters: FighterService,
		private readonly hall: Hall,
		private readonly remotes: Map<RemoteName, RemoteEvent>,
		rng: Rng,
		block: Instance | undefined,
		parent: Instance,
		publish: () => void,
	) {
		this.folder.Name = `Toys ${family.id}`;
		const placement = SITES[homeSite(family.home)];
		this.ground = {
			...{ family, fighters, hall, rng, block },
			make: new Workbench((spot) => toWorld(placement, spot), this.folder),
			tell: (news) => this.remote().FireAllClients(news),
			tellOne: (by, news) => this.tellOne(by, news),
			say: (who, line) => {
				if (!family.gone) remotes.get(RemoteName.Caption)!.FireClient(family.player, who, line);
			},
			noise: (id, at) => this.noise(TOY_NOISES[id], at),
			hands: (by, gesture, seconds) => this.hands(by, gesture, seconds),
			hold: (by, prop) => giveProp(by.model, prop),
			spotOf: (by) => toLocal(placement, fighters.pointOf(by)),
			letGo: (by, toy) => this.letGo(by, toy),
			glides: remotes.get(RemoteName.Glide)!,
			publish,
			holdersOf: (toy) => this.holdersOf(toy),
		};
		for (const make of MAKERS) for (const play of make(this.ground)) this.plays.push(play);
		hall.onToy = (effect, by) => {
			for (const { used } of this.plays) used?.(by, effect);
		};
		this.folder.Parent = parent;
	}

	private remote(): RemoteEvent {
		return this.remotes.get(RemoteName.Toy)!;
	}

	private tellOne({ setup }: Body, news: ToyNews): void {
		const { family } = this;
		if (setup.owner === family.id && !family.gone) this.remote().FireClient(family.player, news);
	}

	private noise({ id, far, from, loops, pitch, to, volume }: Clip, at: Vector3): Sound {
		const spot = new Instance("Attachment");
		spot.Position = at;
		spot.Parent = game.GetService("Workspace").Terrain;
		const sound = new Instance("Sound");
		sound.SoundId = `rbxassetid://${id}`;
		sound.Volume = volume;
		sound.PlaybackSpeed = pitch ?? 1;
		sound.RollOffMinDistance = 9;
		sound.RollOffMaxDistance = far ?? HEARD;
		if (from !== undefined && to !== undefined) {
			const region = new NumberRange(from, to);
			sound.PlaybackRegionsEnabled = true;
			if (loops === true) sound.LoopRegion = region;
			else sound.PlaybackRegion = region;
		}
		sound.Looped = loops === true;
		sound.Parent = spot;
		sound.Play();
		// Whoever starts something that goes on puts an end to it as well.
		sound.Destroying.Connect(() => task.defer(() => spot.Destroy()));
		if (loops !== true) Debris.AddItem(spot, (to ?? 3) + 1);
		return sound;
	}

	private hands({ model, record }: Body, gesture: GestureId | undefined, seconds?: number): void {
		this.gestures += 1;
		const value = gesture !== undefined ? writeGesture(gesture, this.gestures) : undefined;
		record.SetAttribute(FighterAttribute.Mood, value);
		if (seconds === undefined) return;
		task.delay(seconds, () => {
			if (model.Parent !== undefined && record.GetAttribute(FighterAttribute.Mood) === value)
				record.SetAttribute(FighterAttribute.Mood, undefined);
		});
	}

	// ── The button ─────────────────────────────────────────────────────────

	/** What somebody could do right here, unless there is something else nearer than `gap`. */
	public choreFor(body: Body, gap: number): Chore | undefined {
		const now = os.clock();
		const { id } = body.setup;
		// Busy with something: the button belongs to that.
		const [held] = this.turns.heldBy(id);
		if (held !== undefined) {
			const { again, label } = this.plays.find(({ toy }) => toy.id === held) ?? {};
			const text = again !== undefined ? label?.(body) : undefined;
			return text !== undefined
				? { key: `toy ${held}`, label: text, seconds: 0, done: () => again?.(body) }
				: undefined;
		}
		const suits = (play: Play) =>
			this.turns.mayTouch(play.toy, id, now) && (play.label === undefined || play.label(body) !== undefined);
		const play = nearestToy(this.plays, this.ground.spotOf(body), gap, suits);
		if (play === undefined) return undefined;
		const { toy } = play;
		return {
			key: `toy ${toy.id}`,
			label: play.label?.(body) ?? toy.label,
			seconds: toy.seconds ?? 0,
			done: () => this.touch(play, body),
		};
	}

	private touch(play: Play, by: Body): void {
		const { toy } = play;
		const { id } = by.setup;
		if (this.closed || !this.turns.mayTouch(toy, id, os.clock())) return;
		for (const held of this.turns.heldBy(id)) this.letGo(by, held);
		// Taken first, so that whatever it starts can already let go of it.
		this.turns.touch(toy, id, os.clock());
		if (play.begin?.(by) === false) {
			this.turns.letGo(toy.id, id);
			return;
		}
		const { audience, hands, noise } = toy;
		if (hands !== undefined) {
			this.hands(by, hands.gesture, hands.seconds);
			if (hands.prop !== undefined) giveProp(by.model, hands.prop);
		}
		if (noise !== undefined) this.noise(TOY_NOISES[noise], by.root.Position);
		if (audience !== undefined) this.hall.notice(toy.at, audience);
	}

	private letGo(by: Body, toy: string): void {
		if (this.turns.letGo(toy, by.setup.id)) this.plays.find((each) => each.toy.id === toy)?.end?.(by);
	}

	private holdersOf(toy: string): Array<Body> {
		const out = new Array<Body>();
		for (const id of this.turns.holdersOf(toy)) {
			const body = this.fighters.get(id);
			if (body !== undefined) out.push(body);
		}
		return out;
	}

	/** What a player does on their own screen with the thing they have. */
	public ask(body: Body, ask: ToyAsk): void {
		for (const held of this.turns.heldBy(body.setup.id))
			this.plays.find(({ toy }) => toy.id === held)?.asked?.(body, ask);
	}

	public struck(body: Body, strike: Strike): void {
		for (const held of this.turns.heldBy(body.setup.id))
			this.plays.find(({ toy }) => toy.id === held)?.struck?.(body, strike);
	}

	/** Call it often. */
	public step(): void {
		const now = os.clock();
		for (const [toy, who] of this.turns.over(now)) {
			const body = this.fighters.get(who);
			if (body !== undefined) this.plays.find((each) => each.toy.id === toy)?.end?.(body);
		}
		for (const { step } of this.plays) step?.(now);
	}

	/** Everybody lets go of everything, and it is all put away. */
	public close(): void {
		if (this.closed) return;
		this.closed = true;
		for (const { toy } of this.plays) for (const body of this.holdersOf(toy.id)) this.letGo(body, toy.id);
		for (const { close } of this.plays) close?.();
		const boss = this.fighters.get(`boss:${this.family.id}`);
		if (boss !== undefined) giveProp(boss.model, "none");
		this.hall.onToy = undefined;
		this.folder.Destroy();
	}
}
