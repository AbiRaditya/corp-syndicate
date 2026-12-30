/**
 * Starts a cinematic on the screens of one player, one family or everybody
 * near a place, all at the same moment, and says when it is over. It never
 * waits longer than it takes, so whoever does not answer holds nobody up.
 */

import { streamTo } from "server/services/FamilyService";
import { RemoteGuard } from "server/services/RemoteGuard";
import { CastMember, Ending, readAnswer, Show, Watch } from "shared/cinematic/showing";
import { CinematicId, CINEMATICS, Setting } from "shared/cinematic/library";
import { lengthOf } from "shared/cinematic/timeline";
import { RemoteName } from "shared/remotes";

const Players = game.GetService("Players");
const Workspace = game.GetService("Workspace");

/** Time for the message to arrive, and for every screen to go dark. */
const LEAD_SECONDS = 0.6;
/** Time for the last answer to come back. */
const ANSWER_SECONDS = 2;
/** Anything nearer than this is on their screen already. */
const LOADED_WITHIN = 150;
/** Asking for a place takes 5 seconds at most. */
const LOAD_SECONDS = 5;

/** A Family will do for one player. Somebody who is only nearby is left alone while they are watching something else. */
export type Audience =
	| { readonly player: Player }
	| { readonly players: ReadonlyArray<Player> }
	| { readonly near: Vector3; readonly within: number };

/** How it was over for each of them, by user id. */
export type Endings = ReadonlyMap<number, Ending>;

interface Showing {
	readonly players: ReadonlyArray<Player>;
	readonly watch: Watch;
	readonly over: (endings: Endings) => void;
}

function positionOf(player: Player): Vector3 | undefined {
	return player.Character?.GetPivot().Position;
}

/** Yields until everybody has the places it is set in, or for as long as that may take. */
function load(players: ReadonlyArray<Player>, spots: ReadonlyArray<Vector3>): void {
	let waiting = 0;
	for (const player of players) {
		const here = positionOf(player);
		for (const spot of spots) {
			if (here !== undefined && spot.sub(here).Magnitude < LOADED_WITHIN) continue;
			waiting++;
			task.spawn(() => {
				streamTo(player, { x: spot.X, z: spot.Z });
				waiting--;
			});
		}
	}
	const since = os.clock();
	while (waiting > 0 && os.clock() - since < LOAD_SECONDS) task.wait();
}

export class CinematicService {
	private readonly showings = new Map<number, Showing>();
	private runs = 0;
	private readonly remote: RemoteEvent;

	constructor(remotes: Map<RemoteName, RemoteEvent>, guard: RemoteGuard) {
		this.remote = remotes.get(RemoteName.Cinematic)!;
		this.remote.OnServerEvent.Connect((player, run, how) => {
			if (!guard.allow(player.UserId, RemoteName.Cinematic)) return;
			const answer = readAnswer(how);
			if (typeIs(run, "number") && answer !== undefined) this.settle(run, player, answer);
		});
		Players.PlayerRemoving.Connect((player) => {
			for (const run of this.runsNow()) this.settle(run, player, "left");
		});
	}

	/**
	 * Does not wait. `over` is told exactly once, also when nobody was there to
	 * see it. Returns how to cut it off early.
	 */
	public play<Id extends CinematicId>(
		id: Id,
		audience: Audience,
		setting: Setting<Id>,
		over: (endings: Endings) => void = () => {},
	): () => void {
		const run = ++this.runs;
		const players = this.playersOf(audience);
		const watch = new Watch(players.map((player) => player.UserId));
		this.showings.set(run, { players, watch, over });
		task.spawn(() => this.begin(run, id, setting));
		return () => this.close(run, "interrupted");
	}

	public isWatching(player: Player): boolean {
		return this.runsNow().some((run) => this.showings.get(run)!.watch.isWaitingFor(player.UserId));
	}

	private begin(run: number, id: CinematicId, setting: Setting): void {
		const { players, watch } = this.showings.get(run)!;
		const places = setting.places as Readonly<Record<string, CFrame>>;
		const cast: Record<string, CastMember> = {};
		// One request brings everything around it, so people beside each other share one.
		const spots = new Array<Vector3>();
		const visit = (at: Vector3) => {
			if (!spots.some((spot) => spot.sub(at).Magnitude < LOADED_WITHIN)) spots.push(at);
		};
		for (const [, place] of pairs(places)) visit(place.Position);
		for (const [role, who] of pairs(setting.cast as Readonly<Record<string, PVInstance>>)) {
			const at = who.GetPivot();
			cast[role] = { who, at };
			visit(at.Position);
		}
		load(players, spots);
		for (const player of players) if (player.Parent === undefined) this.settle(run, player, "left");
		// Everybody may have left, or it may have been cut off, before it began.
		if (!this.showings.has(run)) return;
		if (watch.isOver()) {
			this.close(run, "left");
			return;
		}
		const now = Workspace.GetServerTimeNow();
		const startsAt = now + LEAD_SECONDS;
		watch.endsAt = startsAt + lengthOf(CINEMATICS[id]);
		const show: Show = { run, id, startsAt, places, cast, words: setting.words };
		for (const player of players) {
			if (watch.isWaitingFor(player.UserId)) this.remote.FireClient(player, show);
		}
		task.delay(watch.endsAt - now + ANSWER_SECONDS, () => this.close(run, "no answer"));
	}

	private settle(run: number, player: Player, how: Ending): void {
		const watch = this.showings.get(run)?.watch;
		if (watch === undefined || !watch.settle(player.UserId, how, Workspace.GetServerTimeNow())) return;
		if (watch.isOver()) this.close(run, how);
	}

	/** `how` is for whoever is still watching. */
	private close(run: number, how: Ending): void {
		const showing = this.showings.get(run);
		if (showing === undefined) return;
		this.showings.delete(run);
		const { players, watch, over } = showing;
		for (const player of players) {
			if (watch.isWaitingFor(player.UserId)) this.remote.FireClient(player, run);
		}
		task.spawn(over, watch.close(how));
	}

	private runsNow(): Array<number> {
		const out = new Array<number>();
		for (const [run] of this.showings) out.push(run);
		return out;
	}

	private playersOf(audience: Audience): ReadonlyArray<Player> {
		if ("player" in audience) return [audience.player];
		if ("players" in audience) return audience.players;
		const { near, within } = audience;
		return Players.GetPlayers().filter((player) => {
			const at = positionOf(player);
			return at !== undefined && at.sub(near).Magnitude <= within && !this.isWatching(player);
		});
	}
}
