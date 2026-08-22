/**
 * Tutorial beat definitions (GDD §2.8): the scripted first session.
 *
 * Every beat is gated by DOING, not reading — objectives are validated
 * server-side from real game events, never from client claims (except the
 * rotate keypress, which has no server-visible effect).
 *
 * The tour walks the player through every system in gameplay order:
 * purpose → plot → machines (each distinctly spotlighted) → build mode →
 * economy → tech → defense → audits → espionage → raids → valuation goal.
 */

import { NodeKind } from "./types";
import type { TutorialBeat } from "./types";

export const TUTORIAL_BEATS: ReadonlyArray<TutorialBeat> = [
	{
		id: "welcome",
		title: "WELCOME TO THE SYNDICATE",
		lines: [
			"You are a corporation.",
			"Build automated factories. Fulfill contracts. Grow your VALUATION until your corp is #1 IN THE WORLD.",
			"But every credit you stack makes you a target — defend what you build.",
		],
		objective: { type: "next" },
	},
	{
		id: "your_plot",
		title: "YOUR PLOT",
		lines: [
			"This island is yours. Everything on it earns for the corp; everything you place is built from your factory's output.",
			"A starter line is already running so money comes in while you learn.",
			"WALK to the glowing machines ahead.",
		],
		objective: { type: "next" },
	},
	{
		id: "hq_core",
		title: "HQ CORE — your vault & heart",
		lines: [
			"The big white-gold core is your HEADQUARTERS.",
			"It holds your uncollected VAULT and it is the objective of every raid: if it falls in PvP, loot doubles.",
			"Spot it anywhere by the rotating ring.",
		],
		objective: { type: "next" },
		highlightKind: NodeKind.HQCore,
	},
	{
		id: "extractor",
		title: "EXTRACTOR — raw income",
		lines: [
			"The teal DRILL is an EXTRACTOR: it pulls raw ore (Ferrite) out of the ground on a timer.",
			"No inputs needed — extractors are where every production chain begins.",
			"Starved/blocked status lights never apply here; if its belt jams it simply halts.",
		],
		objective: { type: "next" },
		highlightKind: NodeKind.Extractor,
	},
	{
		id: "conveyor",
		title: "CONVEYOR — logistics is the game",
		lines: [
			"The dark belt with chevrons moves items one cell at a time.",
			"Belts back up when downstream is full — a jammed belt is a visible bottleneck, and bottleneck hunting IS the core skill of this game.",
		],
		objective: { type: "next" },
		highlightKind: NodeKind.Conveyor,
	},
	{
		id: "processor",
		title: "PROCESSOR — refine & multiply value",
		lines: [
			"The blue box with the chimney is a PROCESSOR: one input item → one refined output after a fixed time (here: Ferrite Ore → Ferrite Ingot).",
			"Refined items are worth far more on contracts.",
		],
		objective: { type: "next" },
		highlightKind: NodeKind.Processor,
	},
	{
		id: "terminal",
		title: "DELIVERY TERMINAL — get paid",
		lines: [
			"The green pad with the beacon is a DELIVERY TERMINAL.",
			"Items pushed in count toward your ACTIVE CONTRACTS (top-left HUD). Completed contracts pay into your VAULT.",
		],
		objective: { type: "next" },
		highlightKind: NodeKind.DeliveryTerminal,
	},
	{
		id: "build_extractor",
		title: "DO IT: place an EXTRACTOR",
		lines: [
			"Press 1 (Extractor), aim at an empty cell, LEFT-CLICK to place.",
			"Placing charges credits — income must cover construction. Go on.",
		],
		objective: { type: "place_kind", kind: NodeKind.Extractor },
		highlightKind: NodeKind.Extractor,
	},
	{
		id: "rotate",
		title: "DO IT: rotate with R",
		lines: [
			"Machines have direction — arrows show their output side.",
			"Press R to rotate the ghost before placing. Rotation is permanent per placement.",
		],
		objective: { type: "rotate" },
	},
	{
		id: "delete",
		title: "DO IT: delete something (X)",
		lines: [
			"Press X to toggle DELETE MODE, then click one of your nodes.",
			"Deletions refund 80% — mistakes are cheap, layouts are never lost.",
		],
		objective: { type: "remove_any" },
	},
	{
		id: "collect",
		title: "DO IT: COLLECT your vault",
		lines: [
			"Contract payouts land in the VAULT (top bar). Uncollected vault is raid-lootable; banked credits are safe.",
			"Click the COLLECT button now.",
		],
		objective: { type: "collect" },
	},
	{
		id: "tech_buy",
		title: "DO IT: buy your first TECH",
		lines: [
			"Press T to open R&D. Buy 'Programmatic Logistics' (150).",
			"Tech never boosts machines for free — it UNLOCKS options: new buildings and recipes. Throughput still comes from layout.",
		],
		objective: { type: "tech_buy" },
	},
	{
		id: "logistics_nodes",
		title: "LOGISTICS NODES — shape the flow",
		lines: [
			"Now unlocked: SMART SPLITTER (purple wedge, routes by item type), LOAD BALANCER (cyan Y, even split), OVERFLOW VALVE (yellow wheel, primary first, spill the rest).",
			"These are how one line feeds many machines without jamming.",
		],
		objective: { type: "next" },
		highlightKind: NodeKind.SmartSplitter,
	},
	{
		id: "assembler",
		title: "ASSEMBLER — ratios are bottlenecks",
		lines: [
			"The orange striped box is an ASSEMBLER: multiple inputs at EXACT ratios → products (buy 'Automated Assembly' tech).",
			"Feed one ingredient faster than the other and the surplus REFUSES at the port — watch belts back up. That refusal is the bottleneck made visible.",
		],
		objective: { type: "place_kind", kind: NodeKind.Assembler },
		highlightKind: NodeKind.Assembler,
	},
	{
		id: "defense",
		title: "DEFENSE — turrets starve like machines",
		lines: [
			"GUN TURRET (gray barrel), MORTAR (squat green tube), ARC PYLON (tall coil tower), BARRIER WALLS (concrete blocks).",
			"Turrets eat AMMO FROM BELTS. No ammo = yellow = silent. Your munitions supply line is your defense.",
			"Place a GunTurret now (it needs 'Automated Assembly' era ammo later — walls work from day one).",
		],
		objective: { type: "place_kind", kind: NodeKind.BarrierWall },
		highlightKind: NodeKind.GunTurret,
	},
	{
		id: "audits",
		title: "REGULATORY AUDITS — PvE sieges",
		lines: [
			"Every 8 minutes an AUDIT wave spawns at your plot edges and chews toward your HQ.",
			"Survive them: they scale with your VALUATION. Damaged machines auto-restore afterwards for a fee.",
		],
		objective: { type: "contract_complete" },
	},
	{
		id: "espionage",
		title: "RIVALS WALK YOUR FLOOR",
		lines: [
			"Other players can enter your plot, SCAN your defenses for intel, and you can DETAIN them — they sit in your BRIG unless they pay bail INTO YOUR VAULT.",
			"Catching spies is a revenue stream. Visiting rival plots works both ways…",
		],
		objective: { type: "next" },
	},
	{
		id: "raids",
		title: "HOSTILE TAKEOVERS — the endgame",
		lines: [
			"At the raid terminal: scout targets in your valuation band, buy waves (Drones/Mechs/Auditors), launch vs their SNAPSHOT while their factory keeps producing.",
			"Loot = 20% of their uncollected vault (×2 if HQ falls). Shields, daily caps, replays — raids are a gamble, not an ATM.",
		],
		objective: { type: "next" },
	},
	{
		id: "valuation_goal",
		title: "THE GOAL: #1 IN THE WORLD",
		lines: [
			"VALUATION = banked credits + installed industry + tech spend + contract legacy.",
			"It ranks you on the WORLD LEADERBOARD in the Exchange Plaza. Build bigger, route smarter, defend harder.",
			"Good luck, CEO. The syndicate is watching.",
		],
		objective: { type: "next" },
	},
];

export const TUTORIAL_BEAT_COUNT = TUTORIAL_BEATS.size();
