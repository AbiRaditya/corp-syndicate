/**
 * Which version of a job comes next. The first run comes first. After that,
 * anything unseen, then a fresh round that never starts with the last one.
 */

import { FamilyState } from "shared/family/familyTypes";
import { JobId, JobVersion, releasedVersions } from "shared/jobs/catalog";
import { DangerId } from "shared/night/stops";
import { Rng } from "shared/rng";

/** What a family remembers about the calls from one client. */
export interface CallRecord {
	/** Versions played in this round. */
	seen: Array<string>;
	last?: string;
	/** A setup they failed, to try again exactly as it was. */
	retry?: Setup;
	/** How often each version was begun, so that something else goes wrong every time. */
	runs?: Record<string, number>;
}

/** One version, and the number that decides its details. */
export interface Setup {
	readonly version: string;
	readonly seed: number;
	/** Which of its surprises. They take turns, and everybody meets the first one first. */
	readonly twist?: number;
	/** What makes it harder, on a night. */
	readonly dangers?: ReadonlyArray<DangerId>;
	/** How good whoever fights there is tonight. */
	readonly nerve?: number;
}

/** Every job has this many things that can go wrong. */
export const TWISTS = 3;

const SEEDS = 1e6;

/** What the Boss may pick from: only the first run until it has been cleared. */
export function choices(state: FamilyState, job: JobId): ReadonlyArray<JobVersion> {
	const released = releasedVersions(job, state.everything);
	return state.cleared[job] === true ? released : released.filter((_, index) => index === 0);
}

export function recordOf(state: FamilyState, job: JobId): CallRecord {
	const known = state.calls[job];
	if (known !== undefined) return known;
	const fresh: CallRecord = { seen: [] };
	state.calls[job] = fresh;
	return fresh;
}

/** What they failed last time, unless that version is not played any more. */
export function retryOf(state: FamilyState, job: JobId): Setup | undefined {
	const retry = state.calls[job]?.retry;
	return retry !== undefined && choices(state, job).some((each) => each.id === retry.version) ? retry : undefined;
}

/** Pick for a Boss who wants to be surprised. */
export function surprise(state: FamilyState, job: JobId, rng: Rng): string | undefined {
	const open = choices(state, job);
	const { seen, last } = recordOf(state, job);
	let pool = open.filter((each) => !seen.includes(each.id));
	if (pool.size() === 0) pool = open.filter((each) => each.id !== last);
	if (pool.size() === 0) pool = [...open];
	return pool.size() > 0 ? pool[rng.nextInteger(0, pool.size() - 1)].id : undefined;
}

/**
 * Settle on a version and remember it was played. `wanted` is a favorite,
 * "retry" for the setup they failed, or missing for a surprise.
 */
export function commit(state: FamilyState, job: JobId, wanted: string | undefined, rng: Rng): Setup | undefined {
	const record = recordOf(state, job);
	const again = wanted === "retry" ? retryOf(state, job) : undefined;
	const id = again?.version ?? (wanted === undefined || wanted === "retry" ? surprise(state, job, rng) : wanted);
	if (id === undefined || choices(state, job).every((each) => each.id !== id)) return undefined;
	const setup = again ?? { version: id, seed: rng.nextInteger(1, SEEDS), twist: nextTwist(record, id) };
	if (record.seen.includes(id)) {
		const unseen = choices(state, job).some((each) => !record.seen.includes(each.id));
		if (!unseen) record.seen = [id];
	} else record.seen.push(id);
	record.last = id;
	record.retry = undefined;
	return setup;
}

function nextTwist(record: CallRecord, version: string): number {
	record.runs ??= {};
	const before = record.runs[version] ?? 0;
	record.runs[version] = before + 1;
	return before % TWISTS;
}

/** They have got there. Returns whether it was for the first time ever. */
export function noteVisit(state: FamilyState, job: JobId, version: string): boolean {
	const record = recordOf(state, job);
	record.runs ??= {};
	const before = record.runs[version] ?? 0;
	record.runs[version] = before + 1;
	return before === 0;
}

/** Keep a failed setup, so it can be tried again as it was. */
export function rememberFailure(state: FamilyState, job: JobId, setup: Setup): void {
	recordOf(state, job).retry = setup;
}
