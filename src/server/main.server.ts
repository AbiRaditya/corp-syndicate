/**
 * Server entry point: plots world, build-mode services, the shared
 * deterministic tick, subscription replication, per-player economy and
 * contracts, tech gating, valuation, and scheduled PvE audits.
 *
 * Loop: build (charged) → produce → deliver → contract pays vault →
 * collect → tech → unlock more. Defend it all in audit waves.
 */

import { CELL_SIZE } from "shared/constants";
import { nodeCost } from "shared/economy";
import { PLOT_COUNT } from "shared/plot";
import { createRemotes, RemoteName } from "shared/remotes";
import { NodeKind, PlacedNodeSchema, SpyResult } from "shared/types";
import { nodeHpFor } from "shared/combat-defs";
import { Conveyor } from "./factory/nodes/Conveyor";
import { DeliveryTerminal } from "./factory/nodes/DeliveryTerminal";
import { Simulation } from "./factory/Simulation";
import { Broadcaster } from "./replication/Broadcaster";
import { BuildService } from "./services/BuildService";
import { DefenseService } from "./services/DefenseService";
import { EconomyService } from "./services/EconomyService";
import { EspionageService } from "./services/EspionageService";
import { RaidService, type RaidSnapshotAdapter } from "./services/RaidService";
import { PlotService } from "./services/PlotService";
import { PlayerContext } from "./services/PlayerContext";
import { ProfileStore, bindCloseSave, startAutosave } from "./services/PlayerProfile";
import { RemoteGuard } from "./services/RemoteGuard";
import { techById } from "shared/tech";
import { TechService } from "./services/TechService";
import { TutorialService } from "./services/TutorialService";
import { ValuationService } from "./services/ValuationService";

function buildWorldShell(): void {
	const workspace = game.GetService("Workspace");

	const ground = new Instance("Part");
	ground.Name = "Ground";
	ground.Anchored = true;
	ground.Size = new Vector3(8 * 56 * CELL_SIZE, 1, 90 * CELL_SIZE);
	ground.Position = new Vector3(4 * 56 * CELL_SIZE, -0.75, 20 * CELL_SIZE);
	ground.Color = Color3.fromRGB(28, 31, 37);
	ground.Material = Enum.Material.Slate;
	ground.Parent = workspace;

	const spawn = new Instance("SpawnLocation");
	spawn.Anchored = true;
	spawn.Size = new Vector3(10, 1, 10);
	spawn.Position = new Vector3(4 * 56 * CELL_SIZE + CELL_SIZE / 2, 0.5, (32 + 12) * CELL_SIZE);
	spawn.Neutral = true;
	spawn.Parent = workspace;
}

buildWorldShell();

// ── Services ───────────────────────────────────────────────────────────────

const remotes = createRemotes();
const players = game.GetService("Players");
const guard = new RemoteGuard();
const economy = new EconomyService();
const profiles = new ProfileStore();
profiles.init();

/** userId → running total of placed-node costs (valuation input). */
const installedCosts = new Map<number, number>();
/** userId → per-player context (contracts etc.). */
const contexts = new Map<number, PlayerContext>();
/** plotIndex → owning userId. */
const plotOwners = new Map<number, number>();
/** userId → plotIndex (reverse of plotOwners for quick lookup). */
const userPlots = new Map<number, number>();

const plots = new PlotService();
plots.ensureGrids();

const geometryFolder = new Instance("Folder");
geometryFolder.Name = "PlotGeometry";
geometryFolder.Parent = game.GetService("Workspace");
plots.buildGeometry(geometryFolder);

const tech = new TechService(economy);
const defense = new DefenseService();
const tutorial = new TutorialService((userId, view) => {
	const player = players.GetPlayerByUserId(userId);
	if (player !== undefined) remotes.get(RemoteName.TutorialSync)?.FireClient(player, view);
});
const valuations = new ValuationService({
	bankedOf: (userId) => economy.balanceOf(userId).banked,
	installedCostOf: (userId) => installedCosts.get(userId) ?? 0,
	techSpendOf: (userId) => contexts.get(userId)?.techSpend ?? 0,
	lifetimeContractsOf: (userId) => economy.lifetimeContracts(userId),
});

const build = new BuildService({
	gridFor: (i) => plots.gridFor(i),
	guard,
	canPlaceKind: (kind, plotIndex) => {
		const owner = plotOwners.get(plotIndex);
		return owner !== undefined ? tech.canPlaceKind(kind as NodeKind, owner) : "no_plot";
	},
	chargeFor: (kind, plotIndex) => {
		const owner = plotOwners.get(plotIndex);
		if (owner === undefined) return false;
		const price = nodeCost(kind as NodeKind);
		if (!economy.charge(owner, price, "construct")) return false;
		installedCosts.set(owner, (installedCosts.get(owner) ?? 0) + price);
		return true;
	},
	refundFor: (kind, plotIndex) => {
		const owner = plotOwners.get(plotIndex);
		const refund = math.floor(nodeCost(kind as NodeKind) * 0.8);
		if (owner !== undefined && refund > 0) {
			economy.credit(owner, refund, "refund", true);
			installedCosts.set(owner, math.max(0, (installedCosts.get(owner) ?? 0) - nodeCost(kind as NodeKind)));
		}
	},
});

/** Per-plot edit counters: any layout edit bumps its digest (intel staleness). */
const plotEditCounters = new Map<number, number>();
function bumpPlotEdits(plotIndex: number): void {
	plotEditCounters.set(plotIndex, (plotEditCounters.get(plotIndex) ?? 0) + 1);
}

const espionage = new EspionageService({
	ownerOfPlot: (plotIndex) => plotOwners.get(plotIndex),
	characterCellOf: (userId) => {
		const player = players.GetPlayerByUserId(userId);
		const character = player?.Character;
		const root =
			character !== undefined
				? (character.FindFirstChild("HumanoidRootPart") as BasePart | undefined)
				: undefined;
		if (root === undefined) return undefined;
		return { x: math.floor(root.Position.X / CELL_SIZE), z: math.floor(root.Position.Z / CELL_SIZE) };
	},
	layoutDigestOf: (plotIndex) => {
		const grid = plots.gridFor(plotIndex);
		return grid === undefined
			? "void"
			: `${grid.getNodes().size()}:${grid.getSchemaNextId()}:e${plotEditCounters.get(plotIndex) ?? 0}`;
	},
	onLayoutChanged: () => {},
	economyTransfer: (fromUserId, toUserId, amount) => {
		if (!economy.charge(fromUserId, amount, "bail_paid")) return false;
		economy.credit(toUserId, amount, "bail_paid", true);
		return true;
	},
	subjectAt: (plotIndex, localCell) => {
		const grid = plots.gridFor(plotIndex);
		if (grid === undefined) return false;
		const node = grid.getNodeAt(localCell);
		return (
			node !== undefined &&
			(node.kind === NodeKind.HQCore ||
				node.kind === NodeKind.GunTurret ||
				node.kind === NodeKind.Mortar ||
				node.kind === NodeKind.ArcPylon)
		);
	},
	turretCountOf: (plotIndex) => {
		const grid = plots.gridFor(plotIndex);
		if (grid === undefined) return 0;
		let count = 0;
		for (const node of grid.getNodes()) {
			if (node.kind === NodeKind.GunTurret || node.kind === NodeKind.Mortar || node.kind === NodeKind.ArcPylon)
				count++;
		}
		return count;
	},
});

let sessionClock = 0; // advanced by heartbeatStep
const shieldStore = new Map<number, number>();

function defenseCellsFor(
	grid: NonNullable<ReturnType<PlotService["gridFor"]>>,
): Array<{ x: number; z: number; kind: number }> {
	const out: Array<{ x: number; z: number; kind: number }> = [];
	for (const node of grid.getNodes()) {
		if (node.kind === NodeKind.GunTurret || node.kind === NodeKind.Mortar || node.kind === NodeKind.ArcPylon) {
			out.push({ x: node.cell.x, z: node.cell.z, kind: node.kind as number });
		}
	}
	return out;
}

const raids = new RaidService({
	now: () => sessionClock,
	valuationOf: (userId) => valuations.valuationOf(userId),
	vaultOf: (userId) => economy.balanceOf(userId).vault,
	snapshotOf: (userId) => {
		const plotIndex = userPlots.get(userId);
		const grid = plotIndex !== undefined ? plots.gridFor(plotIndex) : undefined;
		if (grid === undefined) return undefined;
		const hq = findHq(grid);
		if (hq === undefined) return undefined;
		const adapter: RaidSnapshotAdapter = {
			hqCell: hq,
			scan: (cx, cz) => {
				const node = grid.getNodeAt({ x: cx, z: cz });
				if (node === undefined) return { kind: -1, hp: 0 };
				return { kind: node.kind as number, hp: nodeHpFor(node.kind) };
			},
			defenseCells: () => defenseCellsFor(grid),
		};
		return adapter;
	},
	charge: (userId, amount, reason) => economy.charge(userId, amount, reason as "raid_cost"),
	pullVault: (userId, amount) => economy.pullVault(userId, amount),
	creditBanked: (userId, amount) => economy.credit(userId, amount, "raid_loot", true),
	setShield: (userId, untilSec) => {
		shieldStore.set(userId, untilSec);
		profiles.markDirty(userId);
	},
	shieldOf: (userId) => shieldStore.get(userId) ?? 0,
	nameOf: (userId) => players.GetPlayerByUserId(userId)?.Name ?? `Corp ${userId}`,
	candidateUserIds: () => {
		const ids: Array<number> = [];
		for (const [, ownerId] of plotOwners) ids.push(ownerId);
		return ids;
	},
});

// ── Replication wiring ─────────────────────────────────────────────────────

const layoutOf = (plotIndex: number): Array<PlacedNodeSchema> | undefined => {
	const grid = plots.gridFor(plotIndex);
	if (grid === undefined) return undefined;
	const out: Array<PlacedNodeSchema> = [];
	for (const node of grid.getNodes()) out.push(node.schema);
	return out;
};

const broadcaster = new Broadcaster(
	layoutOf,
	(plotIndex) => {
		const conveyors = new Map<number, Array<number>>();
		const states = new Map<number, number>();
		const grid = plots.gridFor(plotIndex);
		if (grid !== undefined) {
			for (const node of grid.getNodes()) {
				if (node.kind === NodeKind.Conveyor) conveyors.set(node.id, (node as Conveyor).packItems());
				else states.set(node.id, node.state);
			}
		}
		return { conveyors, states };
	},
	(player) => contexts.get(player.UserId)?.contracts.getUpdate(),
	remotes,
);

// ── Simulation: one heartbeat over all plot grids + contracts ──────────────

const simulation = new Simulation(plots.orderedGrids());
simulation.onTick((dt) => {
	for (const [, context] of contexts) context.contracts.tick(dt);
});

broadcaster.start(
	(cb) => simulation.onTick(cb),
	(cb) => {
		const runService = game.GetService("RunService");
		let acc = 0;
		runService.Heartbeat.Connect((dt) => {
			acc += dt;
			if (acc >= 1) {
				const step = acc;
				acc = 0;
				sessionClock += step;
				espionage.tick(step);
				for (const ping of espionage.takePendingPings()) {
					const owner = plotOwners.get(ping.plotIndex);
					if (owner === undefined) continue;
					const ownerPlayer = players.GetPlayerByUserId(owner);
					if (ownerPlayer !== undefined) {
						remotes.get(RemoteName.SuspicionPing)?.FireClient(ownerPlayer, ping);
					}
				}
				cb(step);
			}
		});
	},
);

simulation.start();

// ── Remotes: validated build requests ──────────────────────────────────────

const buildResult = remotes.get(RemoteName.BuildResult)!;

function wireRemote(name: RemoteName, handler: (player: Player, args: unknown[]) => void): void {
	const remote = remotes.get(name)!;
	remote.OnServerEvent.Connect((player, ...args: unknown[]) => handler(player, args));
}

wireRemote(RemoteName.BuildPlace, (player, args) => {
	const [cellX, cellZ, rotation, kind, config, tag] = args as [
		number,
		number,
		number,
		number,
		object | undefined,
		number | undefined,
	];
	const playerPlot = plots.plotOfPlayer(player.UserId);
	if (playerPlot === undefined) return buildResult.FireClient(player, { ok: false, reason: "no_plot", tag });
	if (!guard.allow(player, "place")) return buildResult.FireClient(player, { ok: false, reason: "rate", tag });
	const verdict = build.place(playerPlot, cellX, cellZ, rotation, kind, config, tag);
	if (verdict.ok) {
		broadcaster.layoutChanged(playerPlot);
		bumpPlotEdits(playerPlot);
		tutorial.notifyEvent(player.UserId, "place_kind", kind as NodeKind);
	}
	buildResult.FireClient(player, verdict);
});

wireRemote(RemoteName.BuildPlaceBatch, (player, args) => {
	const [entries, tag] = args as [Array<unknown>, number | undefined];
	const playerPlot = plots.plotOfPlayer(player.UserId);
	if (playerPlot === undefined) return buildResult.FireClient(player, { ok: false, reason: "no_plot", tag });
	if (!guard.allow(player, "batch")) return buildResult.FireClient(player, { ok: false, reason: "rate", tag });
	const verdict = build.placeBatch(playerPlot, entries, tag);
	if (verdict.placed > 0) broadcaster.layoutChanged(playerPlot);
	buildResult.FireClient(player, {
		ok: verdict.ok,
		placed: verdict.placed,
		rejected: verdict.rejected,
		reason: "batch",
		tag,
	});
});

wireRemote(RemoteName.BuildRemove, (player, args) => {
	const [cellX, cellZ, tag] = args as [number, number, number | undefined];
	const playerPlot = plots.plotOfPlayer(player.UserId);
	if (playerPlot === undefined) return buildResult.FireClient(player, { ok: false, reason: "no_plot", tag });
	if (!guard.allow(player, "remove")) return buildResult.FireClient(player, { ok: false, reason: "rate", tag });
	const verdict = build.remove(playerPlot, cellX, cellZ, tag);
	if (verdict.ok) {
		broadcaster.layoutChanged(playerPlot);
		bumpPlotEdits(playerPlot);
		tutorial.notifyEvent(player.UserId, "remove_any");
	}
	buildResult.FireClient(player, verdict);
});

wireRemote(RemoteName.ConfigureSplitter, (player, args) => {
	const [cellX, cellZ, rules, defaultSide, tag] = args as [number, number, unknown, number, number | undefined];
	const playerPlot = plots.plotOfPlayer(player.UserId);
	if (playerPlot === undefined) return buildResult.FireClient(player, { ok: false, reason: "no_plot", tag });
	if (!guard.allow(player, "configure")) return buildResult.FireClient(player, { ok: false, reason: "rate", tag });
	const verdict = build.configureSplitter(playerPlot, cellX, cellZ, rules, defaultSide, tag);
	if (verdict.ok) broadcaster.layoutChanged(playerPlot);
	buildResult.FireClient(player, verdict);
});

function spreadOwned(set: ReadonlySet<string>): Array<string> {
	const out: Array<string> = [];
	for (const id of set) out.push(id);
	return out;
}

wireRemote(RemoteName.Economy, (player, args) => {
	const [payload] = args as [unknown];
	const userId = player.UserId;
	if (!typeIs(payload, "table")) return;
	const rec = payload as Record<string, unknown>;
	const action = typeIs(rec.action, "string") ? rec.action : "";
	const respond = (
		result: Partial<{ ok: boolean; reason: string; action: string; collected: number }> & Record<string, unknown>,
	) => {
		const balance = economy.balanceOf(userId);
		remotes.get(RemoteName.Economy)!.FireClient(player, {
			banked: balance.banked,
			vault: balance.vault,
			valuation: valuations.valuationOf(userId),
			unlockedTech: spreadOwned(tech.ownedTechs(userId)),
			...result,
		});
	};
	if (!guard.allow(player, "economy")) return respond({ ok: false, reason: "rate", action });

	if (action === "collect") {
		const collected = economy.collect(userId);
		if (collected > 0) tutorial.notifyEvent(userId, "collect");
		return respond({ ok: true, action, collected });
	}
	if (action === "tech") {
		const techId = typeIs(rec.techId, "string") ? rec.techId : "";
		const verdict = tech.purchase(userId, techId);
		if (verdict.ok) {
			const def = techById(techId);
			if (def !== undefined) contexts.get(userId)?.notifyTechPurchased(def.cost);
			tutorial.notifyEvent(userId, "tech_buy");
		}
		return respond({ ok: verdict.ok, reason: verdict.reason, action });
	}
	respond({ ok: false, reason: "unknown_action", action });
});

wireRemote(RemoteName.SpyAction, (player, args) => {
	const [payload] = args as [unknown];
	const userId = player.UserId;
	if (!typeIs(payload, "table")) return;
	const rec = payload as Record<string, unknown>;
	const action = typeIs(rec.action, "string") ? rec.action : "";
	if (!guard.allow(player, "spy")) return;
	const respond = (result: Record<string, unknown> | SpyResult) => {
		remotes.get(RemoteName.SpyAction)!.FireClient(player, result);
	};
	if (isJailed(userId)) return respond({ ok: false, reason: "jailed", action });

	if (action === "scan") {
		const plotIndex = RemoteGuard_int(rec.plotIndex);
		const sx = RemoteGuard_int(rec.subjectCellX);
		const sz = RemoteGuard_int(rec.subjectCellZ);
		if (plotIndex === undefined || sx === undefined || sz === undefined) {
			return respond({ ok: false, reason: "bad_args", action });
		}
		return respond(espionage.startScan(userId, plotIndex, sx, sz));
	}
	if (action === "detain") {
		const target = RemoteGuard_int(rec.targetUserId);
		const plotIndex = RemoteGuard_int(rec.plotIndex);
		if (target === undefined || plotIndex === undefined) return respond({ ok: false, reason: "bad_args", action });
		return respond(espionage.detain(userId, target, plotIndex));
	}
	if (action === "bail") {
		const prisoner = RemoteGuard_int(rec.prisonerUserId);
		if (prisoner === undefined) return respond({ ok: false, reason: "bad_args", action });
		return respond(espionage.payBail(userId, prisoner));
	}
	respond({ ok: false, reason: "unknown_action", action });
});

wireRemote(RemoteName.RaidAction, (player, args) => {
	const [payload] = args as [unknown];
	const userId = player.UserId;
	if (!typeIs(payload, "table")) return;
	const rec = payload as Record<string, unknown>;
	const action = typeIs(rec.action, "string") ? rec.action : "";
	if (!guard.allow(player, "raid")) return;
	const respond = (result: Record<string, unknown>) => {
		remotes.get(RemoteName.RaidAction)!.FireClient(player, result);
	};
	if (isJailed(userId)) return respond({ ok: false, reason: "jailed", action });

	if (action === "scout") {
		return respond({
			ok: true,
			action,
			targets: raids.scout(userId),
			dailyLeft: raids.dailyRaidsLeft(userId),
		} as unknown as Record<string, unknown>);
	}
	if (action === "launch") {
		const target = RemoteGuard_int(rec.targetUserId);
		if (target === undefined || !typeIs(rec.composition, "table")) {
			return respond({ ok: false, reason: "bad_args", action });
		}
		const gate = RemoteGuard_int(rec.gate) ?? 0;
		const composition: Array<{ unitId: "drone" | "mech" | "auditor"; count: number }> = [];
		for (const entry of rec.composition as Array<unknown>) {
			if (!typeIs(entry, "table")) continue;
			const er = entry as Record<string, unknown>;
			const unitId = typeIs(er.unitId, "string") ? er.unitId : "";
			const count = typeIs(er.count, "number") ? math.floor(er.count) : 0;
			if ((unitId === "drone" || unitId === "mech" || unitId === "auditor") && count > 0 && count <= 60) {
				composition.push({ unitId, count });
			}
		}
		if (composition.size() === 0) return respond({ ok: false, reason: "bad_plan", action });
		const settlement = raids.launch(userId, target, composition, gate);
		if (settlement.ok) {
			return respond({
				ok: true,
				action,
				seed: settlement.seed,
				outcomeHash: settlement.outcomeHash,
				loot: settlement.loot,
				hqDestroyed: settlement.hqDestroyed,
			});
		}
		return respond({ ok: false, action, reason: settlement.reason });
	}
	respond({ ok: false, reason: "unknown_action", action });
});

function isJailed(userId: number): boolean {
	return espionage.isJailed(userId);
}

function RemoteGuard_int(value: unknown): number | undefined {
	if (!typeIs(value, "number")) return undefined;
	if (value !== value || value === math.huge || value === -math.huge) return undefined;
	if (value !== math.floor(value)) return undefined;
	return value === 0 ? 0 : value;
}

wireRemote(RemoteName.TutorialAction, (player, args) => {
	const [payload] = args as [unknown];
	if (!typeIs(payload, "table")) return;
	const rec = payload as Record<string, unknown>;
	const action = typeIs(rec.action, "string") ? rec.action : "";
	if (!guard.allow(player, "tutorial")) return;
	const userId = player.UserId;
	if (action === "next") tutorial.requestNext(userId);
	else if (action === "skip") tutorial.skip(userId);
	else if (action === "restart") tutorial.restart(userId);
	else if (action === "rotate") tutorial.notifyEvent(userId, "rotate");
});

wireRemote(RemoteName.Inspect, (player, args) => {
	const [cellX, cellZ, tag] = args as [number, number, number | undefined];
	const playerPlot = plots.plotOfPlayer(player.UserId);
	if (playerPlot === undefined) return;
	if (!guard.allow(player, "inspect")) return;
	const verdict = build.inspect(playerPlot, cellX, cellZ);
	remotes.get(RemoteName.Inspect)!.FireClient(player, { ...verdict, tag });
});

// ── Player lifecycle ───────────────────────────────────────────────────────

function onJoin(player: Player): void {
	economy.openAccount(player.UserId);
	tech.ensurePlayer(player.UserId);

	const profile = profiles.acquire(player.UserId);
	if (profile.banked > 0 || profile.vault > 0) {
		// Restore persisted balances into the session ledger.
		economy.credit(player.UserId, profile.banked, "onboarding", true);
		economy.credit(player.UserId, profile.vault, "onboarding");
		for (const techId of profile.tech) tech.restoreOwned(player.UserId, techId);
	}

	const plotIndex = plots.assign(player.UserId);
	if (plotIndex < 0) {
		warn(`[CorpSyndicate] server full: ${player.Name} has no plot`);
		return;
	}
	plotOwners.set(plotIndex, player.UserId);
	userPlots.set(player.UserId, plotIndex);

	const context = new PlayerContext(player.UserId, plotIndex, economy);
	contexts.set(player.UserId, context);

	tutorial.ensurePlayer(player.UserId, profile.tutorialSkipped ? 999 : profile.tutorialStep);
	context.onContractCompleted = (uid) => tutorial.notifyEvent(uid, "contract_complete");

	// Wire this plot's delivery terminals into the player's contract pipeline.
	const grid = plots.gridFor(plotIndex)!;
	for (const node of grid.getNodes()) {
		if (node.kind === NodeKind.DeliveryTerminal) {
			const terminal = node as DeliveryTerminal;
			terminal.setDeliveryHandler((itemType, count) => context.contracts.onDelivery(itemType, count));
		}
	}

	// Onboarding: an empty plot gets the corporate starter kit — HQ plus a
	// working ore line, so the first contract is reachable within minutes.
	if (grid.getNodes().size() === 0) {
		placeStarterKit(grid);
		for (const node of grid.getNodes()) {
			if (node.kind === NodeKind.DeliveryTerminal) {
				const terminal = node as DeliveryTerminal;
				terminal.setDeliveryHandler((itemType, count) => context.contracts.onDelivery(itemType, count));
			}
		}
		broadcaster.layoutChanged(plotIndex);
	}

	broadcaster.assignOwnPlot(player, plotIndex);

	player.CharacterAdded.Connect((character) => {
		const root = character.WaitForChild("HumanoidRootPart") as BasePart;
		root.CFrame = new CFrame(plots.spawnCellFor(plotIndex).position);
	});
	const character = player.Character;
	if (character !== undefined) {
		const root = character.FindFirstChild("HumanoidRootPart") as BasePart | undefined;
		if (root !== undefined) root.CFrame = new CFrame(plots.spawnCellFor(plotIndex).position);
	}
	print(`[CorpSyndicate] ${player.Name} assigned plot ${plotIndex}`);
}

/** Starter kit: HQ core + extractor→smelter→terminal line, pre-rotated east. */
function placeStarterKit(grid: ReturnType<PlotService["gridFor"]>): void {
	if (grid === undefined) return;
	grid.place(NodeKind.HQCore, { x: 16, z: 16 }, 0);
	grid.place(NodeKind.Extractor, { x: 4, z: 8 }, NodeKind.Conveyor === NodeKind.Conveyor ? 1 : 1, {
		extractedItem: 0,
		extractInterval: 2,
	});
	grid.place(NodeKind.Conveyor, { x: 5, z: 8 }, 1);
	grid.place(NodeKind.Conveyor, { x: 6, z: 8 }, 1);
	grid.place(NodeKind.Processor, { x: 7, z: 8 }, 1, { recipeId: 0 });
	grid.place(NodeKind.Conveyor, { x: 8, z: 8 }, 1);
	grid.place(NodeKind.Conveyor, { x: 9, z: 8 }, 1);
	grid.place(NodeKind.DeliveryTerminal, { x: 10, z: 8 }, 0);
}

function onLeave(player: Player): void {
	const userId = player.UserId;
	const plotIndex = userPlots.get(userId);
	if (plotIndex !== undefined) {
		profiles.markDirty(userId);
		profiles.save(userId, (profile) => {
			const balance = economy.balanceOf(userId);
			profile.banked = balance.banked;
			profile.vault = balance.vault;
			profile.tech = [];
			for (const id of tech.ownedTechs(userId)) profile.tech.push(id);
			const tState = tutorial.stateOf(userId);
			if (tState !== undefined) {
				profile.tutorialStep = tState.currentIndex;
				profile.tutorialSkipped = tState.skipped;
			}
			const grid = plots.gridFor(plotIndex);
			if (grid !== undefined) {
				const schema = grid.serialize();
				profile.layoutNodes = schema.nodes as unknown as Array<unknown>;
				profile.layoutNextId = schema.nextNodeId;
			}
		});
		plots.release(userId);
		plotOwners.delete(plotIndex);
		userPlots.delete(userId);
		contexts.delete(userId);
		tutorial.releasePlayer(userId);
		broadcaster.releasePlayer(player);
		guard.forget(player);
	}
}

players.PlayerAdded.Connect(onJoin);
players.PlayerRemoving.Connect(onLeave);
for (const player of players.GetPlayers()) onJoin(player);

// ── Autosave + shutdown flush ──────────────────────────────────────────────

startAutosave(profiles, 60, (userId) => {
	return (profile) => {
		const plotIndex = userPlots.get(userId);
		const balance = economy.balanceOf(userId);
		profile.banked = balance.banked;
		profile.vault = balance.vault;
		profile.tech = [];
		for (const id of tech.ownedTechs(userId)) profile.tech.push(id);
		const tState = tutorial.stateOf(userId);
		if (tState !== undefined) {
			profile.tutorialStep = tState.currentIndex;
			profile.tutorialSkipped = tState.skipped;
		}
		if (plotIndex !== undefined) {
			const grid = plots.gridFor(plotIndex);
			if (grid !== undefined) {
				const schema = grid.serialize();
				profile.layoutNodes = schema.nodes as unknown as Array<unknown>;
				profile.layoutNextId = schema.nextNodeId;
			}
		}
	};
});
bindCloseSave(profiles, (userId) => {
	return (profile) => {
		const balance = economy.balanceOf(userId);
		profile.banked = balance.banked;
		profile.vault = balance.vault;
	};
});

// ── Scheduled PvE audits (M4): every 8 minutes per owned plot ──────────────

task.spawn(() => {
	while (true) {
		task.wait(480);
		for (const [plotIndex, ownerId] of plotOwners) {
			const grid = plots.gridFor(plotIndex);
			if (grid === undefined || grid.getNodes().size() === 0) continue;
			const valuation = valuations.valuationOf(ownerId);
			const hqCell = findHq(grid);
			if (hqCell === undefined) continue; // no HQ placed yet → audit waived
			const result = defense.runAudit(grid, hqCell, valuation, () => {
				return true; // turret ammo integration lands with munitions lines
			});
			const repairFee = result.hqSurvived ? result.repairCost : math.floor(result.repairCost * 1.5);
			if (
				repairFee > 0 &&
				economy.charge(
					ownerId,
					math.min(repairFee, economy.balanceOf(ownerId).banked + economy.balanceOf(ownerId).vault),
					"repair",
				)
			) {
				economy.collect(ownerId);
			}
			print(
				`[Audit] plot ${plotIndex}: ${result.hqSurvived ? "survived" : "HQ breached"} · repairs ${repairFee}`,
			);
		}
	}
});

function findHq(grid: ReturnType<PlotService["gridFor"]>): { x: number; z: number } | undefined {
	if (grid === undefined) return undefined;
	for (const node of grid.getNodes()) {
		if (node.kind === NodeKind.HQCore) return { x: node.cell.x, z: node.cell.z };
	}
	return undefined;
}

print(`[CorpSyndicate] online: ${PLOT_COUNT} plots ready, sim ticking.`);
