/**
 * Paid in Full, first run: print the proof and get both halves to Sal. The big
 * press is quick and loud: ride along on the catwalk and send each page down
 * the side Bell Street's man isn't on. The quiet ones print one half each, and
 * those have to be carried.
 */

import { DARK, HALF_COLORS, IRON, IVORY, PaperJob, RED, SOUTH } from "server/jobs/paid/paper";
import { Goal } from "server/jobs/scene";
import { Actor } from "server/jobs/tuesday/actor";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { box, buildBelt } from "server/world/JobProps";
import { buildSign } from "server/world/WorldBuilder";
import { isUp } from "shared/combat/combatRules";
import { HATCH } from "shared/jobs/paperLayout";
import {
	BAND_Z,
	BELT_HEIGHT,
	BELT_SPEED,
	BRANCH_SPEED,
	catchSpot,
	chute,
	CHUTE_SPEED,
	FIRST_PAGE,
	GRAB_REACH,
	Half,
	HEAVY_POST,
	hideout,
	LEVER,
	LEVER_REACH,
	LOUD_REACH,
	LOUD_SPOT,
	NOTICE_SECONDS,
	otherHalf,
	PAGE_GAP,
	planPress,
	plateSpot,
	PRESS_START,
	pressTask,
	PRINT_REACH,
	printSpot,
	Proof,
	RUNNER_POST,
	Side,
	SIDES,
	SIGN,
	tableOf,
	TO_FORK,
	toTable,
	toWindow,
	trayOf,
} from "shared/jobs/pressRules";
import { LootAttribute } from "shared/tags";
import { Spot } from "shared/world/districtLayout";

const NEON = Enum.Material.Neon;
const RUNNER = "Bell Street runner";
const PAGE_SIZE = new Vector3(2.6, 3.2, 0.3);
/** Lying on the belt, seen from the catwalk and from the street. */
const FLAT_PAGE = new Vector3(3, 0.4, 4);
/** Someone new to this gets a little longer to throw the lever. */
const EASY_NOTICE = 0.5;
/** From the middle of a body to the soles. */
const FEET = 3;
const BOOKKEEPER = "The bookkeeper";

export class PressJob extends PaperJob {
	public readonly start = PRESS_START;
	public readonly leave = "Shake hands with Sal";
	private readonly proof = new Proof(planPress(this.scene.rng));
	/** Halves lying about or being carried, by loot id. */
	private readonly loose = new Map<number, Half>();
	private readonly trays = new Map<Side, number>();
	/** On its way down a chute. */
	private readonly sliding = new Map<Side, Half>();
	private readonly plateSigns = new Map<Side, TextLabel>();
	private readonly arrows = new Map<Side, TextLabel>();
	private lever!: Part;
	private pressLamp!: Part;
	private bookkeeper!: Actor;
	private onBelt = 0;
	private runnerId: string | undefined;
	private pageInHand: Part | undefined;
	/** Where the runner has been told to go, and when he will have noticed. */
	private runsTo: Side | undefined;
	/** Recruits sent to a quiet press, by body. They print when they get there. */
	private readonly fixers = new Map<string, Side>();

	// ── Setting up ─────────────────────────────────────────────────────────

	protected furnish(level: Instance): void {
		const { scene, proof } = this;
		const at = (point: Vector3) => scene.place({ x: point.X, z: point.Z }, point.Y);
		buildBelt(TO_FORK.map(at), level);
		for (const side of SIDES) {
			buildBelt([...toTable(side), toWindow(side)[1]].map(at), level);
			buildBelt(chute(side).map(at), level);
			this.furnishPress(side, level);
			const arrow = scene.place({ x: SIGN[side] * 5.4, z: -99.4 }, BELT_HEIGHT + 3.4);
			this.arrows.set(side, buildSign(side === "west" ? "<<<" : ">>>", arrow, SOUTH, 8, level));
		}
		const band = scene.place({ x: 0, z: BAND_Z }, BELT_HEIGHT - 1.1);
		box("LastMoment", new Vector3(5, 0.3, 1.6), band, { color: RED, material: NEON }, level);
		const post = scene.place(LEVER, LEVER.y);
		const beside = (y: number) => post.add(new Vector3(-3, y, -1.4));
		box("LeverPost", new Vector3(0.8, 3, 0.8), beside(1.5), { color: IRON }, level);
		this.lever = box("BeltLever", new Vector3(0.5, 2.8, 0.5), beside(3.8), { color: IVORY }, level);
		buildSign("SEND IT LEFT OR RIGHT", beside(9.4), SOUTH, 15, level);
		this.showBelt();
		const lampAt = scene.place({ x: 0, z: -43.6 }, 12);
		this.pressLamp = box("PressLamp", new Vector3(3, 1.6, 1.6), lampAt, { color: DARK, material: NEON }, level);
		const lever = scene.place({ x: 5, z: -42 }, 2.4);
		box("PressSwitch", new Vector3(0.6, 4.8, 0.6), lever, { color: IRON }, level);
		box(
			"PressKnob",
			new Vector3(1.4, 1.4, 1.4),
			lever.add(new Vector3(0, 3, 0)),
			{ color: RED, material: NEON },
			level,
		);
		this.bookkeeper = this.add(
			{
				name: BOOKKEEPER,
				jacket: Color3.fromRGB(96, 100, 116),
				hat: Color3.fromRGB(60, 58, 66),
				pockets: false,
			},
			{ x: -13, z: -34 },
			{ x: 1, z: 0.8 },
		);
		for (const side of SIDES) this.showPlate(side);
		for (const half of proof.missing())
			buildSign(
				half.upper(),
				at(new Vector3(half === "left" ? -12 : 12, 1.9, -131.4)),
				SOUTH,
				6,
				level,
			).TextColor3 = HALF_COLORS[half];
	}

	private furnishPress(side: Side, level: Instance): void {
		const { scene } = this;
		const facing = new Vector3(-SIGN[side], 0, 0);
		const at = (z: number, y: number) => scene.place({ x: SIGN[side] * 31.4, z }, y);
		this.plateSigns.set(side, buildSign("", at(-48, 9), facing, 12, level));
		const crank = at(plateSpot(side).z, 3);
		box("PlateCrank", new Vector3(0.5, 2.4, 2.4), crank, { color: IVORY }, level);
		box("PlateAxle", new Vector3(1.4, 0.7, 0.7), crank, { color: IRON }, level);
		const print = at(printSpot(side).z, 3);
		box("PrintButton", new Vector3(0.6, 1.6, 1.6), print, { color: RED, material: NEON }, level);
		const tray = trayOf(side);
		box("Tray", new Vector3(5, 0.5, 5), scene.place(tray, 0.35), { color: IRON }, level);
	}

	private showPlate(side: Side): void {
		const label = this.plateSigns.get(side)!;
		const half = this.proof.plates[side];
		label.Text = `${half.upper()} HALF`;
		label.TextColor3 = HALF_COLORS[half];
	}

	private showBelt(): void {
		const { scene, proof } = this;
		for (const [side, arrow] of this.arrows) arrow.TextColor3 = side === proof.belt ? RED : DARK;
		const foot = scene.place(LEVER, LEVER.y).add(new Vector3(-3, 2.8, -1.4));
		const lean = proof.belt === "west" ? 35 : -35;
		this.lever.CFrame = new CFrame(foot).mul(CFrame.Angles(0, 0, math.rad(lean))).mul(new CFrame(0, 1.4, 0));
	}

	public begin(): void {
		this.scene.say(
			BOOKKEEPER,
			"My ledger is on the plates, in two halves. The big press is quick, but Bell Street will hear it.",
		);
		this.scene.say(BOOKKEEPER, "The small ones by the doors are quiet. Then you carry the halves to Sal yourself.");
	}

	// ── What the button does ───────────────────────────────────────────────

	public choreFor(boss: Body, here: Spot): Chore | undefined {
		const { scene, proof } = this;
		if (proof.isDone() || scene.on.carry.board.carriedBy(boss.setup.id) !== undefined) return undefined;
		if (proof.plan === undefined && scene.near(here, LOUD_SPOT, LOUD_REACH)) {
			return { key: "loud", label: "Start the loud press", seconds: 0.5, done: () => this.startLoud() };
		}
		const feet = boss.root.Position.Y - FEET;
		if (this.onBelt > 0 && math.abs(feet - LEVER.y) < 5 && scene.near(here, LEVER, LEVER_REACH)) {
			const to = proof.belt === "west" ? "right" : "left";
			return { key: "lever", label: `Send it ${to}`, seconds: 0, done: () => this.flipBelt() };
		}
		if (!proof.canPrint()) return undefined;
		for (const side of SIDES) {
			if (this.isTrayFull(side)) continue;
			const half = proof.plates[side];
			if (scene.near(here, printSpot(side), PRINT_REACH)) {
				const label = `Print the ${half} half`;
				return { key: `print ${side} ${half}`, label, seconds: 1, done: () => this.print(side) };
			}
			if (scene.near(here, plateSpot(side), PRINT_REACH)) {
				const label = `Turn the plate to the ${otherHalf(half)} half`;
				return { key: `plate ${side} ${half}`, label, seconds: 0, done: () => this.turnPlate(side) };
			}
		}
		return undefined;
	}

	// ── The loud plan ──────────────────────────────────────────────────────

	private startLoud(): void {
		const { scene, proof } = this;
		if (!proof.choose("loud")) return;
		this.pressLamp.Color = RED;
		scene.say("The big press", "Clank! Clank! Clank!");
		scene.say(BOOKKEEPER, "Up the catwalk! He runs where the arrow points, so change it at the last moment.");
		this.runnerId = `job:${scene.family.id}:${scene.rivals.size()}`;
		scene.hire([
			{ name: "Runner", weapon: "fists", at: RUNNER_POST, jacket: Color3.fromRGB(150, 44, 40) },
			{ name: "Heavy", weapon: "bat", at: HEAVY_POST, jacket: Color3.fromRGB(150, 44, 40) },
		]);
		this.onBelt = 2;
		const { first } = proof.setup;
		this.later(FIRST_PAGE, () => this.sendPage(first));
		this.later(FIRST_PAGE + PAGE_GAP, () => this.sendPage(otherHalf(first)));
	}

	private flipBelt(): void {
		this.proof.flipBelt();
		this.showBelt();
	}

	private sendPage(half: Half): void {
		const { scene } = this;
		const [from] = TO_FORK;
		const at = scene.place({ x: from.X, z: from.Z }, from.Y);
		const page = box("Page", FLAT_PAGE, at, { color: HALF_COLORS[half], material: NEON }, this.level);
		scene.send(page, TO_FORK, BELT_SPEED, { arrived: () => this.atFork(page, half) });
	}

	private atFork(page: Part, half: Half): void {
		const { scene } = this;
		const side = this.proof.belt;
		this.onBelt -= 1;
		scene.send(page, toTable(side), BRANCH_SPEED, { arrived: () => this.atTable(page, half, side) });
	}

	/** Low enough to be snatched here, if he is standing beside it. */
	private atTable(page: Part, half: Half, side: Side): void {
		const { scene } = this;
		const runner = this.runner();
		const free = runner !== undefined && this.pageInHand === undefined;
		if (free && scene.near(scene.spotOf(runner), tableOf(side), GRAB_REACH)) {
			page.Destroy();
			this.steal(runner, half, side);
			return;
		}
		scene.send(page, toWindow(side), BRANCH_SPEED, {
			arrived: () => {
				page.Destroy();
				this.secure(half);
			},
		});
	}

	/** The runner, as long as he is on his feet. */
	private runner(): Body | undefined {
		const body = this.runnerId !== undefined ? this.scene.on.fighters.get(this.runnerId) : undefined;
		return body !== undefined && isUp(body.fighter) ? body : undefined;
	}

	private steal(runner: Body, half: Half, side: Side): void {
		const { scene, proof } = this;
		proof.steal(half);
		const page = box("StolenPage", PAGE_SIZE, runner.root.CFrame.mul(new CFrame(-1.7, 0.4, -0.8)), {
			color: HALF_COLORS[half],
			material: NEON,
		});
		page.Anchored = false;
		page.Massless = true;
		const weld = new Instance("WeldConstraint");
		weld.Part0 = runner.root;
		weld.Part1 = page;
		weld.Parent = page;
		page.Parent = runner.model;
		this.pageInHand = page;
		scene.on.crew.goHold(runner.setup.id, scene.world(hideout(side)));
		scene.say(RUNNER, `Got the ${half} half!`);
		scene.say(
			BOOKKEEPER,
			"He's at the end of the street. Take it off him, or print that half again on a quiet press.",
		);
	}

	// ── The quiet plan, and printing again ─────────────────────────────────

	private turnPlate(side: Side): void {
		this.proof.turnPlate(side);
		this.showPlate(side);
	}

	private isTrayFull(side: Side): boolean {
		if (this.sliding.has(side)) return true;
		const id = this.trays.get(side);
		return id !== undefined && this.scene.on.carry.board.get(id)?.state === "home";
	}

	private print(side: Side): void {
		const { scene, proof } = this;
		if (!proof.canPrint() || this.isTrayFull(side)) return;
		if (proof.choose("quiet"))
			scene.say(BOOKKEEPER, "Nobody will hear that. One half on each press, and mind the plates.");
		const half = proof.plates[side];
		const route = chute(side);
		const [from] = route;
		const at = scene.place({ x: from.X, z: from.Z }, from.Y);
		const page = box("Page", FLAT_PAGE, at, { color: HALF_COLORS[half], material: NEON }, this.level);
		this.sliding.set(side, half);
		scene.send(page, route, CHUTE_SPEED, {
			arrived: () => {
				page.Destroy();
				this.sliding.delete(side);
				if (!proof.isDone()) this.trays.set(side, this.putPage(half, trayOf(side)));
			},
		});
	}

	/** A half that Sal doesn't have and that isn't on its way to him either. */
	private stillToPrint(): Half | undefined {
		const out = new Set<Half>();
		for (const [, half] of this.loose) out.add(half);
		for (const [, half] of this.sliding) out.add(half);
		return this.proof.missing().find((half) => !out.has(half));
	}

	/** Leave half a page where the Boss or the crew can pick it up. */
	private putPage(half: Half, at: Spot): number {
		const { scene } = this;
		const id = scene.putCase(at, HATCH, `the ${half} half`);
		this.loose.set(id, half);
		for (const part of scene.on.carry.folder.GetChildren()) {
			if (!part.IsA("BasePart") || part.GetAttribute(LootAttribute.Id) !== id) continue;
			part.Size = PAGE_SIZE;
			part.Color = HALF_COLORS[half];
			part.Material = NEON;
			const spot = scene.world(at);
			part.CFrame = new CFrame(spot.x, PAGE_SIZE.Y / 2 + 0.6, spot.z);
		}
		return id;
	}

	public delivered(itemId: number): void {
		const half = this.loose.get(itemId);
		if (half === undefined) return;
		this.loose.delete(itemId);
		this.scene.takeBack(itemId);
		this.secure(half);
	}

	// ── What Sal has ───────────────────────────────────────────────────────

	private secure(half: Half): void {
		const { scene, proof } = this;
		if (!proof.deliver(half)) {
			scene.say("Sal", `I have the ${half} half already. It's the ${otherHalf(half)} one I need!`);
			return;
		}
		this.hangUp(half);
		// Any other copy of this half is waste paper now.
		for (const [id, each] of [...this.loose]) {
			if (each !== half) continue;
			this.loose.delete(id);
			scene.takeBack(id);
		}
		if (proof.stolen === undefined) this.emptyHand();
		if (!proof.isDone()) {
			scene.say("Sal", `That's the ${half} half, up in my window. Now the other one.`);
			return;
		}
		this.pressLamp.Color = DARK;
		if (this.firstTime("paid in full")) {
			scene.say(
				BOOKKEEPER,
				"Read the last line. The dispatcher's name, next to number 417. He sent both collectors.",
			);
			scene.say("Sal", "And he used your name to do it. So we're square, Boss. Paid in full.");
		} else scene.say("Sal", "The whole page. Let them read it over breakfast.");
	}

	private emptyHand(): void {
		this.pageInHand?.Destroy();
		this.pageInHand = undefined;
	}

	// ── While it runs ──────────────────────────────────────────────────────

	protected tick(): void {
		const { scene, proof } = this;
		if (this.runnerId === undefined) return;
		const runner = this.runner();
		if (this.pageInHand !== undefined && proof.stolen !== undefined) {
			const body = scene.on.fighters.get(this.runnerId);
			if (runner !== undefined || body === undefined) return;
			// Knocked down, he lets go of it right there.
			const { stolen } = proof;
			this.emptyHand();
			this.putPage(stolen, scene.spotOf(body));
			scene.say(BOOKKEEPER, `He dropped the ${stolen} half! Take it to Sal.`);
			return;
		}
		if (runner === undefined || this.onBelt === 0 || this.runsTo === proof.belt) return;
		const { belt } = proof;
		this.runsTo = belt;
		const notices = NOTICE_SECONDS + (scene.easy ? EASY_NOTICE : 0);
		this.later(notices, () => {
			// He only believes an arrow that is still there.
			if (this.runsTo !== belt || this.pageInHand !== undefined) return;
			scene.on.crew.goHold(this.runnerId!, scene.world(catchSpot(belt)));
		});
	}

	/** Recruits can work the quiet presses. A Fixer sets the plate for the half that is missing. */
	public pointed(recruit: Body, at: Spot): string | undefined {
		const { scene, proof } = this;
		const side = SIDES.find((each) => scene.near(at, printSpot(each), 9) || scene.near(at, plateSpot(each), 9));
		if (side === undefined || !proof.canPrint() || !this.isA(recruit, "fixer")) return undefined;
		if (this.isTrayFull(side)) return "There's a page in that tray already";
		const wanted = this.stillToPrint();
		if (wanted === undefined) return "Both halves are out already";
		if (proof.plates[side] !== wanted) this.turnPlate(side);
		scene.on.crew.goHold(recruit.setup.id, scene.world(printSpot(side)));
		this.fixers.set(recruit.setup.id, side);
		return `I'll run off the ${wanted} half`;
	}

	public step(): void {
		super.step();
		if (this.fixers.size() === 0) return;
		for (const body of this.scene.crew()) {
			const side = this.fixers.get(body.setup.id);
			if (side === undefined || !this.scene.near(this.scene.spotOf(body), printSpot(side), 4)) continue;
			this.fixers.delete(body.setup.id);
			this.print(side);
			this.scene.on.crew.recall(body.setup.id);
		}
	}

	// ── Where it stands ────────────────────────────────────────────────────

	public units(): number {
		return this.proof.isDone() ? 1 : 0;
	}

	private waiting(): readonly [number, Half] | undefined {
		for (const [id, half] of this.loose) {
			if (this.scene.on.carry.board.get(id)?.carrier === undefined) return [id, half];
		}
		return undefined;
	}

	private isCarrying(): boolean {
		const boss = this.scene.boss();
		return boss !== undefined && this.scene.on.carry.board.carriedBy(boss.setup.id) !== undefined;
	}

	public task(): string {
		return pressTask({
			proof: this.proof,
			onBelt: this.onBelt > 0,
			loose: this.waiting()?.[1],
			carrying: this.isCarrying(),
		});
	}

	public goal(): Goal | undefined {
		const { scene, proof } = this;
		if (proof.isDone() || this.isCarrying()) return { at: HATCH, label: "Sal" };
		if (proof.plan === undefined) return { at: LOUD_SPOT, label: "Loud press" };
		// Loose pages carry their own marker.
		if (this.waiting() !== undefined) return undefined;
		if (this.onBelt > 0) return { at: LEVER, label: "Lever" };
		const runner = this.pageInHand !== undefined ? this.runner() : undefined;
		if (runner !== undefined) return { at: scene.spotOf(runner), label: `The ${proof.stolen} half` };
		if (proof.plan === "loud") return undefined;
		const wanted = this.stillToPrint();
		if (wanted === undefined) return undefined;
		const free = SIDES.filter((each) => !this.isTrayFull(each));
		const ready = free.find((each) => proof.plates[each] === wanted);
		if (ready !== undefined) return { at: printSpot(ready), label: "Quiet press" };
		return free.size() > 0 ? { at: plateSpot(free[0]), label: "Turn the plate" } : undefined;
	}
}
