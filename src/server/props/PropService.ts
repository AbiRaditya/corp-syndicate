/** Keeps the things of every place that has some, and connects them to hands, blows and the people who decide for themselves. */

import { PropMind } from "server/props/PropMind";
import { layOutThings } from "server/props/draw";
import { Room, RoomSetup, RoomTools } from "server/props/Room";
import { CarryService } from "server/services/CarryService";
import { CombatService } from "server/services/CombatService";
import { CrewService } from "server/services/CrewService";
import { Body, FighterService } from "server/services/FighterService";
import { Chore, HandsService } from "server/services/HandsService";
import { HELD } from "shared/props/held";
import { labelOf } from "shared/props/kinds";

const RunService = game.GetService("RunService");

export class PropService {
	/** By the numbered place they are in. */
	private readonly rooms = new Map<number, Room>();
	private readonly tools: RoomTools;
	private readonly mind: PropMind;
	private moving: RBXScriptConnection | undefined;

	constructor(
		fighters: FighterService,
		carry: CarryService,
		combat: CombatService,
		crew: CrewService,
		screens: RemoteEvent,
	) {
		layOutThings();
		this.tools = { fighters, carry, combat, tell: (event) => screens.FireAllClients(event) };
		this.mind = new PropMind(combat);
		combat.onLanded = (by, strike, touched) => this.roomOf(by)?.landed(by, strike, touched);
		combat.onShoved = (target, way, by) => {
			this.roomOf(target)?.shoved(target, way, by);
			this.follow();
		};
		combat.onShielded = (holder, blows) => this.roomOf(holder)?.wear(holder, blows);
		combat.onHandsNeeded = (body) => this.roomOf(body)?.putDown(body);
		combat.isDark = (at) => {
			for (const [, room] of this.rooms) if (room.isDark(at)) return true;
			return false;
		};
		crew.onBrawl = (body, foe, may) => {
			const room = this.roomOf(body);
			if (room === undefined) return undefined;
			const goal = this.mind.think(room, body, foe, may);
			this.follow();
			return goal;
		};
	}

	private roomOf(body: Body): Room | undefined {
		return this.rooms.get(body.site);
	}

	/** From now on these things are there, until the place is over. */
	public open(setup: RoomSetup): void {
		this.rooms.get(setup.site)?.close();
		this.rooms.set(setup.site, new Room(setup, this.tools));
	}

	/** The last thing a hand thinks of: whatever the job needs comes first. */
	public offerTo(hands: HandsService): void {
		hands.offer((body) => this.choreFor(body));
	}

	private choreFor(body: Body): Chore | undefined {
		const room = this.roomOf(body);
		if (room === undefined) return undefined;
		const held = room.holds(body);
		if (held !== undefined) {
			const name = HELD[held].label.lower();
			if (body.fighter.encounter === 0)
				return { key: "put", label: `Put down the ${name}`, seconds: 0, done: () => room.putDown(body) };
			return {
				key: "hurl",
				label: `Throw the ${name}`,
				seconds: 0,
				done: () => this.start(() => room.hurl(body)),
			};
		}
		const thing = room.find(body);
		if (thing === undefined) return undefined;
		const label = thing.placed?.label ?? labelOf(thing.id);
		return { key: "thing", label, seconds: 0, done: () => this.start(() => room.use(body, thing)) };
	}

	private start(what: () => void): void {
		what();
		this.follow();
	}

	/** While nobody knows, what the Boss holds goes where they point. Returns whether they held anything. */
	public toss(body: Body, aim: Vector3): boolean {
		const room = this.roomOf(body);
		if (room === undefined || room.holds(body) === undefined || body.fighter.encounter !== 0) return false;
		this.start(() => room.hurl(body, undefined, aim));
		return true;
	}

	/** Every frame, but only while something moves. */
	private follow(): void {
		if (this.moving !== undefined) return;
		this.moving = RunService.Heartbeat.Connect(() => {
			let still = true;
			for (const [, room] of this.rooms) {
				room.move();
				if (!room.isStill()) still = false;
			}
			if (!still) return;
			this.moving?.Disconnect();
			this.moving = undefined;
		});
	}

	/** Call it a few times a second. Whatever place is over ends here. */
	public step(): void {
		for (const [site, room] of this.rooms) {
			if (room.setup.isOver()) {
				room.close();
				this.rooms.delete(site);
				continue;
			}
			room.step();
			if (!room.isStill()) this.follow();
		}
	}

	public roomAt(site: number): Room | undefined {
		return this.rooms.get(site);
	}
}
