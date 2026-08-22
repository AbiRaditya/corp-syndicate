/**
 * Server entry point (M1): plots world, build-mode services, shared
 * deterministic tick, and subscription-based replication.
 *
 * Each joining player claims an empty plot with full build rights; the old
 * single shared demo factory is gone from boot — DemoFactory lives on as a
 * test fixture and the future onboarding generator.
 */

import { CELL_SIZE } from "shared/constants";
import { createRemotes, RemoteName } from "shared/remotes";
import { PLOT_COUNT, plotIndexOf } from "shared/plot";
import { ContractsUpdate, NodeKind, PlacedNodeSchema } from "shared/types";
import { ContractManager } from "./contracts/ContractManager";
import { Conveyor } from "./factory/nodes/Conveyor";
import { Simulation } from "./factory/Simulation";
import { BuildService } from "./services/BuildService";
import { PlotService } from "./services/PlotService";
import { RemoteGuard } from "./services/RemoteGuard";
import { Broadcaster } from "./replication/Broadcaster";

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

const remotes = createRemotes();
const contracts = new ContractManager(20260611);

const plots = new PlotService();
plots.ensureGrids();
const guard = new RemoteGuard();
const build = new BuildService({ gridFor: (i) => plots.gridFor(i), guard });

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
				if (node.kind === NodeKind.Conveyor) {
					conveyors.set(node.id, (node as Conveyor).packItems());
				} else {
					states.set(node.id, node.state);
				}
			}
		}
		return { conveyors, states };
	},
	(): ContractsUpdate => contracts.getUpdate(),
	remotes,
);

// ── Simulation: one heartbeat over all plot grids ──────────────────────────

const simulation = new Simulation(plots.orderedGrids());
simulation.onTick((dt) => contracts.tick(dt));

broadcaster.start(
	(cb) => simulation.onTick(cb),
	(cb) => {
		// Proximity polling rides Heartbeat directly at ~1 Hz.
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
	remote.OnServerEvent.Connect((player, ...args: unknown[]) => {
		handler(player, args);
	});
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

wireRemote(RemoteName.Inspect, (player, args) => {
	const [cellX, cellZ, tag] = args as [number, number, number | undefined];
	const playerPlot = plots.plotOfPlayer(player.UserId);
	if (playerPlot === undefined) return;
	if (!guard.allow(player, "inspect")) return;
	const verdict = build.inspect(playerPlot, cellX, cellZ);
	remotes.get(RemoteName.Inspect)!.FireClient(player, { ...verdict, tag });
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

// ── Player lifecycle ───────────────────────────────────────────────────────

const players = game.GetService("Players");
players.PlayerAdded.Connect((player) => {
	const plotIndex = plots.assign(player.UserId);
	if (plotIndex >= 0) {
		broadcaster.assignOwnPlot(player, plotIndex);
		// Teleport the character onto the claimed plot once it spawns.
		player.CharacterAdded.Connect((character) => {
			const root = character.WaitForChild("HumanoidRootPart") as BasePart;
			const spawnCell = plots.spawnCellFor(plotIndex);
			root.CFrame = new CFrame(spawnCell.position);
		});
		const character = player.Character;
		if (character !== undefined) {
			const root = character.FindFirstChild("HumanoidRootPart") as BasePart | undefined;
			if (root !== undefined) {
				const spawnCell = plots.spawnCellFor(plotIndex);
				root.CFrame = new CFrame(spawnCell.position);
			}
		}
		print(`[CorpSyndicate] ${player.Name} assigned plot ${plotIndex}`);
	} else {
		warn(`[CorpSyndicate] server full: ${player.Name} has no plot`);
	}
});

players.PlayerRemoving.Connect((player) => {
	plots.release(player.UserId);
	broadcaster.releasePlayer(player);
	guard.forget(player);
});

for (const player of players.GetPlayers()) {
	const plotIndex = plots.assign(player.UserId);
	if (plotIndex >= 0) broadcaster.assignOwnPlot(player, plotIndex);
}

print(
	`[CorpSyndicate] online: ${PLOT_COUNT} plots ready, ${plotIndexOf({ x: 0, z: 0 }) === 0 ? "world math OK" : "WORLD MATH BROKEN"}, sim ticking.`,
);
