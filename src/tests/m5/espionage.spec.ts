/**
 * M5 gates: the EspionageService validation chain — trespass-gated scans,
 * intel staleness, detainment, brig capacity, jail sentences and bail.
 * All time is injected via tick(dt); no os.clock/os.time anywhere.
 */

import { PLOT_SIZE } from "shared/plot";
import { bailPrice as bailPriceFor, cellFromStuds, chebyshev, lineClear, sentenceSeconds } from "shared/spy";
import { GridCell } from "shared/types";
import { EspionageService } from "server/services/EspionageService";
import { describe, expect, it } from "../framework";

const STRIDE = PLOT_SIZE + 24; // world-x stride between plot origins
const SPY = 100;
const OWNER = 200;
const BYSTANDER = 300;

interface Harness {
	esp: EspionageService;
	cells: Map<number, GridCell>;
	owners: Map<number, number>;
	digests: Map<number, string>;
	turrets: Map<number, number>;
	subjects: Set<string>;
	blocked: Set<string>;
	transfers: Array<{ from: number; to: number; amount: number }>;
	setTransferOk: (ok: boolean) => void;
	layoutChanged: (plotIndex: number) => void;
}

function harness(): Harness {
	const cells = new Map<number, GridCell>();
	const owners = new Map<number, number>();
	const digests = new Map<number, string>();
	const turrets = new Map<number, number>();
	const subjects = new Set<string>();
	const blocked = new Set<string>();
	const transfers = new Array<{ from: number; to: number; amount: number }>();
	let transferOk = true;
	let onLayout: ((plotIndex: number) => void) | undefined;
	const esp = new EspionageService({
		ownerOfPlot: (plotIndex) => owners.get(plotIndex),
		characterCellOf: (userId) => cells.get(userId),
		layoutDigestOf: (plotIndex) => digests.get(plotIndex) ?? `digest-${plotIndex}`,
		onLayoutChanged: (cb) => {
			onLayout = cb;
		},
		economyTransfer: (from, to, amount) => {
			transfers.push({ from, to, amount });
			return transferOk;
		},
		subjectAt: (plotIndex, localCell) => subjects.has(`${plotIndex}:${localCell.x},${localCell.z}`),
		blockedAt: (plotIndex, localCell) => blocked.has(`${plotIndex}:${localCell.x},${localCell.z}`),
		turretCountOf: (plotIndex) => turrets.get(plotIndex) ?? 0,
		userIds: () => {
			const all = new Array<number>();
			for (const [id] of cells) all.push(id);
			return all;
		},
	});
	return {
		esp,
		cells,
		owners,
		digests,
		turrets,
		subjects,
		blocked,
		transfers,
		setTransferOk: (ok) => {
			transferOk = ok;
		},
		layoutChanged: (plotIndex) => onLayout?.(plotIndex),
	};
}

/** World cell on plot 1 with the given LOCAL coordinates. */
function local1(lx: number, lz: number): GridCell {
	return { x: STRIDE + lx, z: lz };
}

/** Standard scene: plot 1 owned by OWNER, SPY trespassing at local (4,10), valid subject at local (7,10). */
function stageTrespass(h: Harness): void {
	h.owners.set(1, OWNER);
	h.cells.set(SPY, local1(4, 10));
	h.subjects.add("1:7,10");
}

function startValidScan(h: Harness): { ok: boolean; reason?: string } {
	return h.esp.startScan(SPY, 1, STRIDE + 7, 10);
}

function runTicks(h: Harness, seconds: number): void {
	for (let i = 0; i < seconds; i++) h.esp.tick(1);
}

describe("pure spy helpers", () => {
	it("computes Chebyshev distances", () => {
		expect(chebyshev({ x: 0, z: 0 }, { x: 3, z: 4 })).toBe(4);
		expect(chebyshev({ x: -2, z: 7 }, { x: 1, z: 3 })).toBe(4);
		expect(chebyshev({ x: 5, z: 5 }, { x: 5, z: 5 })).toBe(0);
	});

	it("converts stud positions to cells with floor division", () => {
		expect(cellFromStuds(13, 15).x).toBe(3);
		expect(cellFromStuds(13, 15).z).toBe(3);
		expect(cellFromStuds(8, 7.9).x).toBe(2);
		expect(cellFromStuds(8, 7.9).z).toBe(1);
		expect(cellFromStuds(-1, -16).x).toBe(-1);
		expect(cellFromStuds(-1, -16).z).toBe(-4);
	});

	it("walks grid line-of-sight around blockers, endpoints never blocking", () => {
		expect(lineClear({ x: 0, z: 0 }, { x: 4, z: 0 }, () => false)).toBe(true);
		expect(lineClear({ x: 0, z: 0 }, { x: 4, z: 0 }, (c) => c.x === 2 && c.z === 0)).toBe(false);
		expect(lineClear({ x: 0, z: 0 }, { x: 4, z: 4 }, (c) => c.x === 2 && c.z === 2)).toBe(false);
		expect(lineClear({ x: 0, z: 0 }, { x: 4, z: 4 }, (c) => c.x === 2 && c.z === 1)).toBe(true);
		expect(lineClear({ x: 0, z: 0 }, { x: 3, z: 0 }, (c) => c.x === 0 || c.x === 3)).toBe(true);
		expect(lineClear({ x: 1, z: 1 }, { x: 1, z: 1 }, () => true)).toBe(true);
	});

	it("prices sentences and bail deterministically", () => {
		expect(sentenceSeconds(0)).toBe(600);
		expect(sentenceSeconds(2)).toBe(1200);
		expect(sentenceSeconds(-3)).toBe(600);
		expect(bailPriceFor(600)).toBe(1200);
		expect(bailPriceFor(0.5)).toBe(2);
		expect(bailPriceFor(0)).toBe(0);
	});
});

describe("EspionageService scanning", () => {
	it("requires trespassing, range and a valid subject", () => {
		const h = harness();
		expect(h.esp.startScan(SPY, 1.5, STRIDE + 7, 10).reason).toBe("bad_plot");
		expect(h.esp.startScan(SPY, 8, STRIDE + 7, 10).reason).toBe("bad_plot");
		expect(h.esp.startScan(0 / 0, 1, STRIDE + 7, 10).reason).toBe("bad_user");
		expect(startValidScan(h).reason).toBe("unclaimed_plot");

		h.owners.set(1, SPY); // your own plot is never a trespass target
		expect(startValidScan(h).reason).toBe("not_trespassing");
		h.owners.set(1, OWNER);

		h.cells.set(SPY, { x: 5, z: 5 }); // standing on plot 0 instead
		expect(startValidScan(h).reason).toBe("not_trespassing");
		h.cells.set(SPY, local1(4, 10));

		h.subjects.add("1:20,10"); // marked, but far away
		expect(h.esp.startScan(SPY, 1, STRIDE + 20, 10).reason).toBe("out_of_range");
		h.subjects.delete("1:20,10");

		expect(startValidScan(h).reason).toBe("no_subject"); // in range, not a subject

		h.blocked.add("1:6,10"); // wall between spy (4,10) and subject (7,10)
		h.subjects.add("1:7,10");
		expect(startValidScan(h).reason).toBe("no_line_of_sight");
		h.blocked.delete("1:6,10");

		expect(startValidScan(h).ok).toBe(true);
		expect(h.esp.startScan(SPY, 1, STRIDE + 7, 10).reason).toBe("already_scanning");
	});

	it("stores fresh intel on the spy after 10 s of continuous proximity", () => {
		const h = harness();
		stageTrespass(h);
		h.digests.set(1, "v1");
		h.turrets.set(1, 3);

		startValidScan(h);
		runTicks(h, 9);
		expect(h.esp.progressOf(SPY)!).toBeCloseTo(0.9);
		expect(h.esp.intelReportsOf(SPY).size()).toBe(0);

		runTicks(h, 1);
		expect(h.esp.progressOf(SPY)).toBeUndefined();
		const reports = h.esp.intelReportsOf(SPY);
		expect(reports.size()).toBe(1);
		expect(reports[0].targetUserId).toBe(OWNER);
		expect(reports[0].capturedAtTick).toBe(10);
		expect(reports[0].layoutDigest).toBe("v1");
		expect(reports[0].turretCount).toBe(3);
	});

	it("cancels scans when the spy leaves range or crosses the border", () => {
		const h = harness();
		stageTrespass(h);
		startValidScan(h);
		runTicks(h, 4);
		expect(h.esp.progressOf(SPY)!).toBeGreaterThan(0.3);

		h.cells.set(SPY, local1(20, 10)); // still on plot 1, out of range
		h.esp.tick(1);
		expect(h.esp.progressOf(SPY)).toBeUndefined();
		expect(
			h.esp
				.takePendingPings()
				.filter((p) => p.phase === "cancelled")
				.size(),
		).toBe(1);

		h.cells.set(SPY, local1(4, 10)); // back within range of the subject
		startValidScan(h);
		h.esp.takePendingPings(); // drop the "started" ping
		h.cells.set(SPY, { x: 5, z: 5 }); // crossed back onto plot 0
		h.esp.tick(1);
		expect(h.esp.progressOf(SPY)).toBeUndefined();
		expect(h.esp.intelReportsOf(SPY).size()).toBe(0);
		const pings = h.esp.takePendingPings();
		expect(pings.size()).toBe(1);
		expect(pings[0].phase).toBe("cancelled");
	});

	it("keeps at most 3 intel reports per spy (FIFO)", () => {
		const h = harness();
		stageTrespass(h);
		for (const version of ["v1", "v2", "v3", "v4"]) {
			h.digests.set(1, version);
			startValidScan(h);
			runTicks(h, 10);
		}
		const digests = h.esp.intelReportsOf(SPY).map((r) => r.layoutDigest);
		expect(digests.size()).toBe(3);
		expect(digests[0]).toBe("v2"); // v1 was pushed out
		expect(digests[2]).toBe("v4");
	});

	it("invalidates intel when the target's layout changes; stale intel never returns", () => {
		const h = harness();
		stageTrespass(h);
		h.digests.set(1, "v1");
		startValidScan(h);
		runTicks(h, 10);
		expect(h.esp.intelReportsOf(SPY).size()).toBe(1);

		h.layoutChanged(1); // integrator hook fired by a layout edit
		expect(h.esp.intelReportsOf(SPY).size()).toBe(0);

		h.digests.set(1, "v2");
		startValidScan(h);
		runTicks(h, 10);
		const reports = h.esp.intelReportsOf(SPY);
		expect(reports.size()).toBe(1);
		expect(reports[0].layoutDigest).toBe("v2");

		h.layoutChanged(3); // unclaimed plot / bad index: harmless no-ops
		h.layoutChanged(-1);
		expect(h.esp.intelReportsOf(SPY).size()).toBe(1);
	});
});

describe("EspionageService detention & jail", () => {
	it("lets only the plot owner detain a current trespasser", () => {
		const h = harness();
		stageTrespass(h);
		expect(h.esp.detain(BYSTANDER, SPY, 1).reason).toBe("not_owner");
		expect(h.esp.detain(OWNER, BYSTANDER, 1).reason).toBe("not_trespassing");
		expect(h.esp.detain(OWNER, OWNER, 1).reason).toBe("not_trespassing");

		const verdict = h.esp.detain(OWNER, SPY, 1);
		expect(verdict.ok).toBe(true);
		expect(verdict.jailedUntil!).toBe(600);
		expect(h.esp.isJailed(SPY)).toBe(true);
		expect(h.esp.detain(OWNER, SPY, 1).reason).toBe("already_jailed");
	});

	it("scales the sentence with completed scans", () => {
		const h = harness();
		stageTrespass(h);
		startValidScan(h);
		runTicks(h, 10);
		startValidScan(h);
		runTicks(h, 10);
		const verdict = h.esp.detain(OWNER, SPY, 1);
		expect(verdict.ok).toBe(true);
		expect(verdict.jailedUntil!).toBe(1220); // nowTick=20 + (600 + 2*300)
	});

	it("jail blocks spying until the sentence expires by ticks", () => {
		const h = harness();
		stageTrespass(h);
		h.esp.detain(OWNER, SPY, 1);
		expect(startValidScan(h).reason).toBe("jailed");
		runTicks(h, 599);
		expect(h.esp.isJailed(SPY)).toBe(true);
		h.esp.tick(1);
		expect(h.esp.isJailed(SPY)).toBe(false);
		expect(startValidScan(h).ok).toBe(true);
	});

	it("holds at most 4 prisoners per brig and frees slots on release", () => {
		const h = harness();
		stageTrespass(h);
		h.cells.set(105, local1(14, 12));
		for (let i = 0; i < 4; i++) {
			const id = 101 + i;
			h.cells.set(id, local1(8 + i, 12));
			expect(h.esp.detain(OWNER, id, 1).ok).toBe(true);
		}
		expect(h.esp.detain(OWNER, 105, 1).reason).toBe("brig_full");
		expect(h.esp.payBail(BYSTANDER, 103).ok).toBe(true); // a slot opens up
		expect(h.esp.detain(OWNER, 105, 1).ok).toBe(true);
	});

	it("pays bail into the jailer's balance and frees the prisoner", () => {
		const h = harness();
		stageTrespass(h);
		h.esp.detain(OWNER, SPY, 1);
		expect(h.esp.bailPrice(SPY)).toBe(1200);
		runTicks(h, 100);
		expect(h.esp.bailPrice(SPY)).toBe(1000);

		h.setTransferOk(false);
		expect(h.esp.payBail(BYSTANDER, SPY).reason).toBe("payment_failed");
		expect(h.esp.isJailed(SPY)).toBe(true);

		h.setTransferOk(true);
		expect(h.esp.payBail(BYSTANDER, SPY).ok).toBe(true);
		const paid = h.transfers[h.transfers.size() - 1];
		expect(paid.from).toBe(BYSTANDER);
		expect(paid.to).toBe(OWNER);
		expect(paid.amount).toBe(1000);
		expect(h.esp.isJailed(SPY)).toBe(false);
		expect(h.esp.bailPrice(SPY)).toBe(0);
		expect(h.esp.payBail(BYSTANDER, SPY).reason).toBe("not_jailed");
	});

	it("lets a prisoner post their own bail through an injected transfer fn", () => {
		const h = harness();
		stageTrespass(h);
		h.esp.detain(OWNER, SPY, 1);
		const seen = new Array<string>();
		const verdict = h.esp.payBail(SPY, SPY, (from, to, amount) => {
			seen.push(`${from}>${to}:${amount}`);
			return true;
		});
		expect(verdict.ok).toBe(true);
		expect(seen[0]).toBe(`${SPY}>${OWNER}:1200`);
		expect(h.esp.isJailed(SPY)).toBe(false);
	});
});

describe("EspionageService surface hardening", () => {
	it("drains suspicion pings exactly once, in phase order", () => {
		const h = harness();
		stageTrespass(h);
		expect(h.esp.takePendingPings().size()).toBe(0);

		startValidScan(h);
		runTicks(h, 10); // completes
		startValidScan(h);
		expect(h.esp.cancelScan(SPY).ok).toBe(true);

		const pings = h.esp.takePendingPings();
		expect(pings.map((p) => p.phase).join(",")).toBe("started,completed,started,cancelled");
		for (const ping of pings) expect(ping.plotIndex).toBe(1);
		expect(pings[0].cellX).toBe(STRIDE + 4);
		expect(h.esp.takePendingPings().size()).toBe(0);
		expect(h.esp.cancelScan(SPY).reason).toBe("no_active_scan");
	});

	it("refuses hostile input without throwing or mutating state", () => {
		const h = harness();
		stageTrespass(h);
		expect(h.esp.startScan(SPY, -1, 1, 1).reason).toBe("bad_plot");
		expect(h.esp.startScan(SPY, 1, math.pi, math.huge).reason).toBe("bad_cell");
		expect(h.esp.startScan(-4, 1, 1, 1).reason).toBe("bad_user");
		expect(h.esp.cancelScan(999).reason).toBe("no_active_scan");

		h.esp.tick(math.huge);
		h.esp.tick(-1);
		h.esp.tick(math.pi);
		expect(h.esp.progressOf(SPY)).toBeUndefined();

		const hostileDetain = h.esp.detain as unknown as (
			a: unknown,
			b: unknown,
			c: unknown,
		) => {
			ok: boolean;
		};
		expect(hostileDetain("x", {}, false).ok).toBe(false);
		expect(hostileDetain(OWNER, SPY, "1").ok).toBe(false);
		expect(h.esp.payBail(0 / 0, SPY).ok).toBe(false);
		expect(h.esp.bailPrice(-5)).toBe(0);
		expect(h.esp.trespassersOf(-1).size()).toBe(0);

		expect(startValidScan(h).ok).toBe(true); // state survived the barrage
	});

	it("lists current trespassers per plot, excluding owner and jailed", () => {
		const h = harness();
		h.owners.set(1, OWNER);
		h.cells.set(SPY, local1(4, 10));
		h.cells.set(101, local1(6, 12));
		h.cells.set(102, { x: 5, z: 5 }); // on plot 0
		h.cells.set(OWNER, local1(2, 2)); // owners never trespass
		expect(h.esp.trespassersOf(1).size()).toBe(2);

		h.esp.detain(OWNER, SPY, 1);
		expect(h.esp.trespassersOf(1).size()).toBe(1);
		expect(h.esp.trespassersOf(3).size()).toBe(0); // unclaimed
	});
});
