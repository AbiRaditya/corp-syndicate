/**
 * TutorialService: server-authoritative guided onboarding (GDD §2.8).
 *
 * Beats advance only when their objective is satisfied by REAL game events:
 * placements/removals come from BuildService verdicts, collections from the
 * economy, tech buys from TechService, contract completions from
 * ContractManager payouts. The only client-reported objective is the rotate
 * keypress, which has no server-visible effect to hook.
 *
 * State: per-player current beat index + skipped flag; persisted via the
 * profile store by the integrator.
 */

import { TUTORIAL_BEATS } from "shared/tutorial";
import { NodeKind } from "shared/types";
import type { TutorialObjectiveType } from "shared/types";

export interface TutorialPlayerState {
	currentIndex: number;
	skipped: boolean;
}

export interface TutorialView {
	readonly currentIndex: number;
	readonly total: number;
	readonly skipped: boolean;
	readonly beatId: string;
	readonly title: string;
	readonly lines: ReadonlyArray<string>;
	/** Machine kind the client should spotlight, if any. */
	readonly highlightKind?: NodeKind;
	readonly done: boolean;
}

function viewFor(state: TutorialPlayerState): TutorialView {
	const index = state.currentIndex;
	if (index >= TUTORIAL_BEATS.size()) {
		return {
			currentIndex: index,
			total: TUTORIAL_BEATS.size(),
			skipped: state.skipped,
			beatId: "done",
			title: "TUTORIAL COMPLETE",
			lines: [],
			done: true,
		};
	}
	const beat = TUTORIAL_BEATS[index];
	return {
		currentIndex: index,
		total: TUTORIAL_BEATS.size(),
		skipped: state.skipped,
		beatId: beat.id,
		title: beat.title,
		lines: beat.lines,
		highlightKind: beat.highlightKind,
		done: false,
	};
}

export class TutorialService {
	private readonly states = new Map<number, TutorialPlayerState>();
	private readonly onChange: (userId: number, view: TutorialView) => void;

	constructor(onChange: (userId: number, view: TutorialView) => void) {
		this.onChange = onChange;
	}

	public ensurePlayer(userId: number, resumeAtIndex = 0): void {
		if (!this.states.has(userId)) {
			this.states.set(userId, {
				currentIndex: math.max(0, math.min(resumeAtIndex, TUTORIAL_BEATS.size())),
				skipped: false,
			});
			this.emit(userId);
		}
	}

	public releasePlayer(userId: number): void {
		this.states.delete(userId);
	}

	public stateOf(userId: number): TutorialPlayerState | undefined {
		return this.states.get(userId);
	}

	public viewOf(userId: number): TutorialView | undefined {
		const state = this.states.get(userId);
		return state === undefined ? undefined : viewFor(state);
	}

	public skip(userId: number): void {
		const state = this.states.get(userId);
		if (state === undefined) return;
		state.skipped = true;
		state.currentIndex = TUTORIAL_BEATS.size();
		this.emit(userId);
	}

	public restart(userId: number): void {
		const state = this.states.get(userId);
		if (state === undefined) return;
		state.skipped = false;
		state.currentIndex = 0;
		this.emit(userId);
	}

	/**
	 * Report a gameplay event. Manual beats ("next") are advanced by
	 * `requestNext` instead — everything else maps onto real events here.
	 */
	public notifyEvent(userId: number, eventType: TutorialObjectiveType, placedKind?: NodeKind): void {
		const state = this.states.get(userId);
		if (state === undefined || state.skipped) return;
		if (state.currentIndex >= TUTORIAL_BEATS.size()) return;
		const beat = TUTORIAL_BEATS[state.currentIndex];
		const obj = beat.objective;

		let satisfied = false;
		if (obj.type === eventType) {
			if (obj.type === "place_kind") {
				satisfied = placedKind !== undefined && placedKind === obj.kind;
			} else if (obj.type !== "next") {
				satisfied = true;
			}
		}
		// A manual beat also yields when any real event arrives? No — manual
		// means the player explicitly continues. Keep strict.
		if (!satisfied) return;
		this.advance(state, userId);
	}

	/** Player pressed Continue on a manual beat. */
	public requestNext(userId: number): void {
		const state = this.states.get(userId);
		if (state === undefined || state.skipped) return;
		const beat = TUTORIAL_BEATS[state.currentIndex];
		if (beat === undefined) return;
		if (beat.objective.type !== "next") return; // must earn action beats
		this.advance(state, userId);
	}

	private advance(state: TutorialPlayerState, userId: number): void {
		state.currentIndex += 1;
		this.emit(userId);
	}

	private emit(userId: number): void {
		const view = this.viewOf(userId);
		if (view !== undefined) this.onChange(userId, view);
	}
}
