/**
 * EspionageService: trespass tracking, scan sessions → intel reports,
 * suspicion pings, detainment, the brig and bail (GDD §2.7).
 *
 * Like BuildService the core is Instance-free: everything the world knows
 * (plot ownership, character cells, layout digests, credit movement) is
 * injected, so headless tests exercise the exact validation chain hostile
 * SpyAction remotes would hit. Every public method validates its inputs
 * and answers with a `{ ok, reason }` verdict — never throws, never
 * partially mutates. Time comes only from `tick(dt)`; no os.clock/os.time.
 */

import { PLOT_COUNT, plotIndexOf, worldToLocal } from "shared/plot";
import {
	BRIG_CAPACITY,
	CreditTransfer,
	IntelReport,
	MAX_INTEL_REPORTS,
	SCAN_DURATION_SECONDS,
	SCAN_RANGE_CELLS,
	bailPrice,
	chebyshev,
	lineClear,
	sentenceSeconds,
} from "shared/spy";
import { GridCell, SpyResult, SuspicionPing } from "shared/types";

export interface EspionageDeps {
	/** plotIndex → owning userId, or undefined when unclaimed. */
	readonly ownerOfPlot: (plotIndex: number) => number | undefined;
	/** userId → current character WORLD cell, or undefined when absent. */
	readonly characterCellOf: (userId: number) => GridCell | undefined;
	/** Canonical digest of a plot's current layout (changes on any edit). */
	readonly layoutDigestOf: (plotIndex: number) => string;
	/** Integrator wires layout-edit invalidation through this. */
	readonly onLayoutChanged: (cb: (plotIndex: number) => void) => void;
	/** The single credit pipe bail flows through (payer → jailer). */
	readonly economyTransfer: CreditTransfer;
	/** Optional: is this plot-LOCAL cell a scannable subject (HQ/turret/munitions)? Default: nothing is. */
	readonly subjectAt?: (plotIndex: number, localCell: GridCell) => boolean;
	/** Optional: does this plot-LOCAL cell block scanner line-of-sight? Default: nothing blocks. */
	readonly blockedAt?: (plotIndex: number, localCell: GridCell) => boolean;
	/** Optional: turrets on a plot for intel reports. Default 0. */
	readonly turretCountOf?: (plotIndex: number) => number;
	/** Optional: all userIds to consider when enumerating trespassers. Default: users this service has seen. */
	readonly userIds?: () => ReadonlyArray<number>;
}

interface ActiveScan {
	readonly spyUserId: number;
	readonly plotIndex: number;
	/** Subject cell in WORLD coordinates. */
	readonly subject: GridCell;
	readonly startedAtTick: number;
}

interface JailRecord {
	/** Absolute service tick at which the sentence expires. */
	readonly untilTick: number;
	readonly jailerUserId: number;
	readonly plotIndex: number;
}

const MAX_COORD = 1_000_000;
const MAX_PINGS = 64;

function intId(value: number): number | undefined {
	if (!typeIs(value, "number")) return undefined;
	if (value !== value || value === math.huge || value === -math.huge) return undefined;
	if (value !== math.floor(value) || value < 0) return undefined;
	return value;
}

function intCoord(value: number): number | undefined {
	if (!typeIs(value, "number")) return undefined;
	if (value !== value || value === math.huge || value === -math.huge) return undefined;
	if (value !== math.floor(value) || math.abs(value) > MAX_COORD) return undefined;
	return value;
}

function refused(action: SpyResult["action"], reason: string): SpyResult {
	return { ok: false, reason, action };
}

export class EspionageService {
	private readonly deps: EspionageDeps;
	private readonly scans = new Map<number, ActiveScan>();
	private readonly completions = new Map<number, number>();
	private readonly intel = new Map<number, Array<IntelReport>>();
	private readonly jail = new Map<number, JailRecord>();
	private readonly knownUsers = new Set<number>();
	private pings: Array<SuspicionPing> = [];
	private nowTick = 0;

	constructor(deps: EspionageDeps) {
		this.deps = deps;
		deps.onLayoutChanged((plotIndex) => this.invalidateIntel(plotIndex));
	}

	// ── Scanning ────────────────────────────────────────────────────────

	public startScan(
		spyUserId: number,
		targetPlotIndex: number,
		subjectCellX: number,
		subjectCellZ: number,
	): SpyResult {
		const spy = intId(spyUserId);
		if (spy === undefined) return refused("scan", "bad_user");
		const plot = this.plotIndexOfValid(targetPlotIndex);
		if (plot === undefined) return refused("scan", "bad_plot");
		const x = intCoord(subjectCellX);
		const z = intCoord(subjectCellZ);
		if (x === undefined || z === undefined) return refused("scan", "bad_cell");
		this.knownUsers.add(spy);
		if (this.isJailed(spy)) return refused("scan", "jailed");
		if (this.scans.has(spy)) return refused("scan", "already_scanning");
		const owner = this.deps.ownerOfPlot(plot);
		if (owner === undefined) return refused("scan", "unclaimed_plot");
		if (owner === spy) return refused("scan", "not_trespassing");
		const spyCell = this.deps.characterCellOf(spy);
		if (spyCell === undefined || plotIndexOf(spyCell) !== plot) return refused("scan", "not_trespassing");
		const subject = { x, z };
		if (plotIndexOf(subject) !== plot) return refused("scan", "bad_subject");
		if (chebyshev(spyCell, subject) > SCAN_RANGE_CELLS) return refused("scan", "out_of_range");
		const isSubject = this.deps.subjectAt?.(plot, worldToLocal(plot, subject));
		if (isSubject !== true) return refused("scan", "no_subject");
		const clear = lineClear(
			spyCell,
			subject,
			(cell) => this.deps.blockedAt?.(plot, worldToLocal(plot, cell)) ?? false,
		);
		if (!clear) return refused("scan", "no_line_of_sight");

		this.scans.set(spy, { spyUserId: spy, plotIndex: plot, subject, startedAtTick: this.nowTick });
		this.ping(plot, spyCell, "started");
		return { ok: true, action: "scan", progress: 0 };
	}

	public cancelScan(spyUserId: number): SpyResult {
		const spy = intId(spyUserId);
		if (spy === undefined) return refused("scan", "bad_user");
		const scan = this.scans.get(spy);
		if (scan === undefined) return refused("scan", "no_active_scan");
		this.scans.delete(spy);
		this.ping(scan.plotIndex, this.deps.characterCellOf(spy) ?? scan.subject, "cancelled");
		return { ok: true, action: "scan" };
	}

	/** Scan progress [0..1], or undefined when the user has no active scan. */
	public progressOf(userId: number): number | undefined {
		const scan = this.scans.get(userId);
		if (scan === undefined) return undefined;
		return math.min(1, (this.nowTick - scan.startedAtTick) / SCAN_DURATION_SECONDS);
	}

	public intelReportsOf(userId: number): ReadonlyArray<IntelReport> {
		const list = this.intel.get(userId);
		const copy = new Array<IntelReport>();
		if (list !== undefined) for (const report of list) copy.push(report);
		return copy;
	}

	/** Drop every stored report about the owner of `plotIndex`; wired via onLayoutChanged. */
	public invalidateIntel(plotIndex: number): void {
		const plot = this.plotIndexOfValid(plotIndex);
		if (plot === undefined) return;
		const owner = this.deps.ownerOfPlot(plot);
		if (owner === undefined) return;
		const updated: Array<[number, Array<IntelReport>]> = [];
		for (const [spy, list] of this.intel) {
			const kept = list.filter((report) => report.targetUserId !== owner);
			if (kept.size() !== list.size()) updated.push([spy, kept]);
		}
		for (const [spy, kept] of updated) this.intel.set(spy, kept);
	}

	// ── Detainment, jail & bail ─────────────────────────────────────────

	public detain(detainerUserId: number, targetUserId: number, plotIndex: number): SpyResult {
		const detainer = intId(detainerUserId);
		if (detainer === undefined) return refused("detain", "bad_user");
		const target = intId(targetUserId);
		if (target === undefined) return refused("detain", "bad_user");
		const plot = this.plotIndexOfValid(plotIndex);
		if (plot === undefined) return refused("detain", "bad_plot");
		this.knownUsers.add(detainer);
		this.knownUsers.add(target);
		if (this.isJailed(detainer)) return refused("detain", "jailed");
		if (this.deps.ownerOfPlot(plot) !== detainer) return refused("detain", "not_owner");
		if (target === detainer) return refused("detain", "not_trespassing");
		if (this.isJailed(target)) return refused("detain", "already_jailed");
		const targetCell = this.deps.characterCellOf(target);
		if (targetCell === undefined || plotIndexOf(targetCell) !== plot) return refused("detain", "not_trespassing");
		if (this.brigCount(plot) >= BRIG_CAPACITY) return refused("detain", "brig_full");

		const untilTick = this.nowTick + sentenceSeconds(this.completions.get(target) ?? 0);
		this.jail.set(target, { untilTick, jailerUserId: detainer, plotIndex: plot });
		// A detained spy cannot finish whatever they were scanning.
		const active = this.scans.get(target);
		if (active !== undefined) {
			this.scans.delete(target);
			this.ping(active.plotIndex, targetCell, "cancelled");
		}
		return { ok: true, action: "detain", jailedUntil: untilTick };
	}

	public isJailed(userId: number): boolean {
		const record = this.jail.get(userId);
		if (record === undefined) return false;
		if (this.nowTick >= record.untilTick) {
			this.jail.delete(userId);
			return false;
		}
		return true;
	}

	/** Credits needed to free `userId` right now; 0 when not jailed. */
	public bailPrice(userId: number): number {
		const id = intId(userId);
		if (id === undefined) return 0;
		const record = this.jail.get(id);
		if (record === undefined) return 0;
		return bailPrice(record.untilTick - this.nowTick);
	}

	public payBail(payerUserId: number, prisonerUserId: number, pay?: CreditTransfer): SpyResult {
		const payer = intId(payerUserId);
		if (payer === undefined) return refused("bail", "bad_user");
		const prisoner = intId(prisonerUserId);
		if (prisoner === undefined) return refused("bail", "bad_user");
		this.knownUsers.add(payer);
		this.knownUsers.add(prisoner);
		const record = this.jail.get(prisoner);
		if (record === undefined) return refused("bail", "not_jailed");
		const price = bailPrice(record.untilTick - this.nowTick);
		if (price > 0 && (pay ?? this.deps.economyTransfer)(payer, record.jailerUserId, price) !== true) {
			return refused("bail", "payment_failed");
		}
		this.jail.delete(prisoner);
		return { ok: true, action: "bail" };
	}

	// ── World queries ───────────────────────────────────────────────────

	/** Users currently trespassing on `plotIndex` (present, not the owner, not jailed). */
	public trespassersOf(plotIndex: number): ReadonlyArray<number> {
		const plot = this.plotIndexOfValid(plotIndex);
		if (plot === undefined) return new Array<number>();
		const owner = this.deps.ownerOfPlot(plot);
		if (owner === undefined) return new Array<number>();
		const out = new Array<number>();
		for (const candidate of this.candidateIds()) {
			if (candidate === owner || this.isJailed(candidate)) continue;
			const cell = this.deps.characterCellOf(candidate);
			if (cell !== undefined && plotIndexOf(cell) === plot) out.push(candidate);
		}
		return out;
	}

	public takePendingPings(): Array<SuspicionPing> {
		const drained = this.pings;
		this.pings = [];
		return drained;
	}

	// ── Heartbeat ───────────────────────────────────────────────────────

	/** Advances the clock, expires sentences, progresses/cancels/completes scans. */
	public tick(dt: number): void {
		if (!typeIs(dt, "number") || dt !== dt || dt === math.huge || dt < 0) return;
		this.nowTick += dt;

		const released = new Array<number>();
		for (const [prisoner, record] of this.jail) {
			if (this.nowTick >= record.untilTick) released.push(prisoner);
		}
		for (const prisoner of released) this.jail.delete(prisoner);

		const ended: Array<{ spy: number; scan: ActiveScan; completed: boolean }> = [];
		for (const [spy, scan] of this.scans) {
			const cell = this.deps.characterCellOf(spy);
			const onPlot = cell !== undefined && plotIndexOf(cell) === scan.plotIndex;
			const inRange = onPlot && cell !== undefined && chebyshev(cell, scan.subject) <= SCAN_RANGE_CELLS;
			if (!onPlot || !inRange) {
				ended.push({ spy, scan, completed: false }); // border-cross or broken proximity
			} else if (this.nowTick - scan.startedAtTick >= SCAN_DURATION_SECONDS) {
				ended.push({ spy, scan, completed: true });
			}
		}
		for (const entry of ended) {
			this.scans.delete(entry.spy);
			const at = this.deps.characterCellOf(entry.spy) ?? entry.scan.subject;
			if (entry.completed) {
				this.completeScan(entry.spy, entry.scan);
				this.ping(entry.scan.plotIndex, at, "completed");
			} else {
				this.ping(entry.scan.plotIndex, at, "cancelled");
			}
		}
	}

	// ── Internals ───────────────────────────────────────────────────────

	private plotIndexOfValid(value: number): number | undefined {
		const parsed = intCoord(value);
		if (parsed === undefined || parsed < 0 || parsed >= PLOT_COUNT) return undefined;
		return parsed;
	}

	private brigCount(plot: number): number {
		let count = 0;
		for (const [, record] of this.jail) {
			if (record.plotIndex === plot) count++;
		}
		return count;
	}

	private candidateIds(): Array<number> {
		const seen = new Set<number>();
		for (const id of this.knownUsers) seen.add(id);
		const online = this.deps.userIds?.();
		if (online !== undefined) {
			for (const id of online) {
				const valid = intId(id);
				if (valid !== undefined) seen.add(valid);
			}
		}
		const out = new Array<number>();
		for (const id of seen) out.push(id);
		return out;
	}

	private completeScan(spy: number, scan: ActiveScan): void {
		const target = this.deps.ownerOfPlot(scan.plotIndex);
		if (target === undefined) return; // unclaimed mid-scan: nothing to report on
		const report: IntelReport = {
			targetUserId: target,
			capturedAtTick: this.nowTick,
			layoutDigest: this.deps.layoutDigestOf(scan.plotIndex),
			turretCount: this.deps.turretCountOf?.(scan.plotIndex) ?? 0,
		};
		let list = this.intel.get(spy);
		if (list === undefined) {
			list = [];
			this.intel.set(spy, list);
		}
		list.push(report);
		while (list.size() > MAX_INTEL_REPORTS) list.shift();
		this.completions.set(spy, (this.completions.get(spy) ?? 0) + 1);
	}

	private ping(plotIndex: number, cell: GridCell, phase: SuspicionPing["phase"]): void {
		this.pings.push({ plotIndex, cellX: cell.x, cellZ: cell.z, phase });
		if (this.pings.size() > MAX_PINGS) this.pings.shift();
	}
}
