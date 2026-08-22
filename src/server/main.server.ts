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
import { NodeKind, PlacedNodeSchema } from "shared/types";
import { Conveyor } from "./factory/nodes/Conveyor";
import { DeliveryTerminal } from "./factory/nodes/DeliveryTerminal";
import { Simulation } from "./factory/Simulation";
import { Broadcaster } from "./replication/Broadcaster";
import { BuildService } from "./services/BuildService";
import { DefenseService } from "./services/DefenseService";
import { EconomyService } from "./services/EconomyService";
import { PlotService } from "./services/PlotService";
import { PlayerContext } from "./services/PlayerContext";
import { ProfileStore, bindCloseSave, startAutosave } from "./services/PlayerProfile";
import { RemoteGuard } from "./services/RemoteGuard";
import { techById } from "shared/tech";
import { TechService } from "./services/TechService";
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
				acc = 0;
				cb(acc);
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
	if (verdict.ok) broadcaster.layoutChanged(playerPlot);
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
	if (verdict.ok) broadcaster.layoutChanged(playerPlot);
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
		return respond({ ok: true, action, collected });
	}
	if (action === "tech") {
		const techId = typeIs(rec.techId, "string") ? rec.techId : "";
		const verdict = tech.purchase(userId, techId);
		if (verdict.ok) {
			const def = techById(techId);
			if (def !== undefined) contexts.get(userId)?.notifyTechPurchased(def.cost);
		}
		return respond({ ok: verdict.ok, reason: verdict.reason, action });
	}
	respond({ ok: false, reason: "unknown_action", action });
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
	grid.place(NodeKind.Extractor, { x: 4, z: 8 }, NodeKind.Conveyor === NodeKind.Conveyor ? 1 : 1, { extractedItem: 0, extractInterval: 2 });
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
		broadcaster.releasePlayer(player);
		guard.forget(player);
	}
}

const players = game.GetService("Players");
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
