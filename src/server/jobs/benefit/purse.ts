/**
 * The House Cut, a return call: two boxes that look the same. Let the runners
 * see money in one of them, use the bell to swap or hide the real one, and
 * run it to the cashier while they are busy with the other.
 */

import { BenefitJob } from "server/jobs/benefit/night";
import { buildBell, buildChute, buildTrolley, emptyTrolley, lightBell, openTrolley } from "server/jobs/benefit/props";
import { Goal } from "server/jobs/scene";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import {
	HIDDEN_SPOT,
	hidingRoute,
	PURSE_POSTS,
	PURSE_START,
	Table,
	TABLE_REACH,
	TABLES,
	trolleyRoute,
	WAYS,
} from "shared/jobs/benefitLayout";
import {
	BELL_SECONDS,
	CASHIER_NAME,
	EASY_HEAD_START,
	HEAD_START,
	otherTable,
	planPurse,
	Purse,
	PurseSpot,
	purseTask,
	purseVerdict,
	RUNNER_HEALTH,
	seenLine,
	SHOW_LABELS,
	Trick,
	TRICK_LABELS,
	TROLLEY_SPEED,
	UNTIL_BELL,
} from "shared/jobs/benefitRules";
import { clearTrack } from "shared/jobs/moving";
import { Spot } from "shared/world/districtLayout";

const BELL_STREET = Color3.fromRGB(52, 88, 150);
const NAMES = { west: "Quick Eddie", east: "Lefty" };
const BOTH: ReadonlyArray<Table> = ["left", "right"];
const BELL_AT: Spot = { x: -7, z: -38 };
/** Between the end of the trick and everybody sitting down again. */
const SETTLES = 1;

function spotOf(where: PurseSpot): Spot {
	return where === "hidden" ? HIDDEN_SPOT : TABLES[where];
}

export class PurseJob extends BenefitJob {
	public readonly start = PURSE_START;
	protected readonly call = "purse" as const;
	private readonly purse = new Purse(planPurse(this.scene.rng));
	private readonly trolleys = new Map<"real" | "fake", Model>();
	private bell: Model | undefined;
	/** When everyone sits down again. */
	private bellEnds = math.huge;
	private rolling = 0;

	protected furnish(level: Folder, origin: Vector3): void {
		const { real } = this.purse;
		for (const each of BOTH) {
			const isReal = each === real;
			this.trolleys.set(isReal ? "real" : "fake", buildTrolley(this.scene.place(TABLES[each]), isReal, level));
		}
		this.bell = buildBell(this.scene.place(BELL_AT), level);
		buildChute(origin, false, level);
	}

	public begin(): void {
		const { scene } = this;
		scene.keepCalm();
		scene.hire(
			WAYS.map((way) => ({
				name: NAMES[way],
				weapon: "fists" as const,
				at: { ...PURSE_POSTS[way], y: 0 },
				jacket: BELL_STREET,
				health: RUNNER_HEALTH,
			})),
		);
		scene.say(CASHIER_NAME, "Ours has the red ribbon on the back. The other one is old handbills.");
		scene.say(CASHIER_NAME, "Those two run to wherever they saw money. Leave ours alone until they've gone!");
	}

	// ── Showing, and hiding ────────────────────────────────────────────────

	protected special(_boss: Body, here: Spot, holding: boolean): Chore | undefined {
		if (holding) return undefined;
		const { purse, scene } = this;
		const beside = BOTH.find((each) => scene.near(here, TABLES[each], TABLE_REACH));
		if (beside === undefined) return undefined;
		const kind = beside === purse.real ? "real" : "fake";
		if (purse.phase === "show") {
			return { key: `show ${kind}`, label: SHOW_LABELS[kind], seconds: 0, done: () => this.show(beside) };
		}
		if (!purse.canTrick()) return undefined;
		const trick: Trick = kind === "real" ? "hide" : "swap";
		return { key: trick, label: TRICK_LABELS[trick], seconds: 0.4, done: () => this.play(trick) };
	}

	private show(which: Table): void {
		const { purse, scene } = this;
		if (!purse.show(which)) return;
		const trolley = this.trolleys.get(which === purse.real ? "real" : "fake")!;
		openTrolley(trolley, true);
		scene.say("You see", purseVerdict(purse));
		this.later(UNTIL_BELL, () => {
			openTrolley(trolley, false);
			this.ring();
		});
	}

	/** Everyone is on their feet, and nobody in the ring can see past them. */
	private ring(): void {
		const { purse, scene } = this;
		if (!purse.ring()) return;
		if (this.bell !== undefined) lightBell(this.bell, true);
		scene.say("The bell", "Ding! Everybody jumps up. The runners can't see a thing.");
		this.cheer(16);
		this.bellEnds = scene.now() + (purse.trick === undefined ? BELL_SECONDS : SETTLES);
	}

	private play(trick: Trick): void {
		const { purse, scene } = this;
		if (!purse.play(trick)) return;
		const from = purse.real;
		const away = otherTable(from);
		if (trick === "hide") this.roll("real", hidingRoute(from));
		else {
			this.roll("real", trolleyRoute(TABLES[from], TABLES[away], 4));
			this.roll("fake", trolleyRoute(TABLES[away], TABLES[from], -4));
		}
		if (purse.seen) scene.say(NAMES.west, seenLine(purse));
		else scene.say(CASHIER_NAME, "Lovely. They never saw a thing. Get ready!");
	}

	private roll(which: "real" | "fake", route: ReadonlyArray<Vector3>): void {
		const trolley = this.trolleys.get(which)!;
		this.rolling += 1;
		this.scene.send(trolley, route, TROLLEY_SPEED, {
			arrived: () => {
				clearTrack(trolley);
				const last = route[route.size() - 1];
				// It turned on the way. Now the ribbon is on this side again.
				trolley.PivotTo(new CFrame(this.scene.place({ x: last.X, z: last.Z })));
				this.rolling -= 1;
				if (this.purse.phase === "bell") this.bellEnds = this.scene.now() + SETTLES;
			},
		});
	}

	public step(): void {
		super.step();
		if (this.purse.phase === "bell" && this.rolling === 0 && this.scene.now() >= this.bellEnds) this.commit();
	}

	// ── The race ───────────────────────────────────────────────────────────

	private commit(): void {
		const { purse, scene } = this;
		if (!purse.commit()) return;
		if (this.bell !== undefined) lightBell(this.bell, false);
		this.sitDown();
		emptyTrolley(this.trolleys.get("real")!);
		this.box.put(spotOf(purse.realAt));
		scene.wakeUp();
		const start = os.clock() + (scene.easy ? EASY_HEAD_START : HEAD_START);
		purse.targets().forEach((target, i) => {
			const find = purse.finds(target);
			this.runners.release(i, start, {
				at: spotOf(target),
				real: find === "real",
				fooled: () => this.fooled(NAMES[WAYS[i]], find === "fake"),
			});
		});
		scene.say(
			CASHIER_NAME,
			purse.isFooled() ? "They fell for it! Take ours and run!" : "One's coming for ours! Quick!",
		);
	}

	private fooled(who: string, fake: boolean): void {
		if (fake) openTrolley(this.trolleys.get("fake")!, true);
		this.scene.say(who, fake ? "Handbills! It's all handbills!" : "There's nothing here! Where did it go?");
	}

	public task(): string {
		return purseTask(this.purse, this.holder());
	}

	public goal(): Goal | undefined {
		const { purse } = this;
		if (purse.phase === "race") return super.goal();
		const ours = purse.realAt;
		if (purse.phase === "show" || purse.trick === undefined) {
			return { at: TABLES[purse.real], label: "Our box" };
		}
		return { at: spotOf(ours), label: "Our box" };
	}
}
