/** What the server and a screen tell each other about a cinematic, and who the server is still waiting for. */

import { CinematicId } from "shared/cinematic/library";

/** Somebody in it, and where they were when it began, in case this screen has not loaded them. */
export interface CastMember {
	readonly who?: PVInstance;
	readonly at: CFrame;
}

/** Server → client. */
export interface Show {
	readonly run: number;
	readonly id: CinematicId;
	/** Server time of the first picture. */
	readonly startsAt: number;
	readonly places: Readonly<Record<string, CFrame>>;
	readonly cast: Readonly<Record<string, CastMember>>;
	readonly words: Readonly<Record<string, string>>;
}

/** How it was over for one player. "interrupted" is anything that got in between, from a fall to a mistake in here. */
export type Ending = "ended" | "skipped" | "interrupted" | "left" | "no answer";
export type Answer = Extract<Ending, "ended" | "skipped" | "interrupted">;

export function readAnswer(value: unknown): Answer | undefined {
	return value === "ended" || value === "skipped" || value === "interrupted" ? value : undefined;
}

/** Clocks never agree exactly. */
const SLACK_SECONDS = 1;

/** Who has not finished watching yet. The first word on somebody counts. */
export class Watch {
	private readonly known = new Map<number, Ending>();
	/** Server time. Not known until every screen has what it needs. */
	public endsAt = math.huge;

	constructor(private readonly viewers: ReadonlyArray<number>) {}

	/** Returns whether this was news. */
	public settle(viewer: number, how: Ending, now: number): boolean {
		if (!this.isWaitingFor(viewer)) return false;
		// Nobody can have seen the end before it was shown.
		this.known.set(viewer, how === "ended" && now < this.endsAt - SLACK_SECONDS ? "skipped" : how);
		return true;
	}

	public isWaitingFor(viewer: number): boolean {
		return this.viewers.includes(viewer) && !this.known.has(viewer);
	}

	public isOver(): boolean {
		return this.known.size() >= this.viewers.size();
	}

	/** It is over for everybody who is still watching. */
	public close(how: Ending): ReadonlyMap<number, Ending> {
		for (const viewer of this.viewers) if (!this.known.has(viewer)) this.known.set(viewer, how);
		return this.known;
	}
}
