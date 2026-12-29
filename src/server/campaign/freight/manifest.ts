/** Scout the freight: three docks, two real loads, and labels somebody tore in half. */

import { ChapterScene } from "server/campaign/chapterScene";
import { BOXCARS_LOOK, buildFreight, OTIS, OTIS_JACKET } from "server/campaign/freight/otis";
import { Goal } from "server/jobs/scene";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { box, buildBoard, buildCrate, group } from "server/world/JobProps";
import { buildSign } from "server/world/WorldBuilder";
import {
	CATWALK,
	CHALKBOARD,
	DOCKS,
	HOOKS_FROM,
	LABELS,
	OTIS_ROUNDS,
	trainFor,
	YARD_START,
} from "shared/campaign/freightYard";
import { Spot } from "shared/world/districtLayout";

const STEEL = Color3.fromRGB(58, 60, 66);
const SOUTH = new Vector3(0, 0, 1);
const HOOK_SPEED = 11;
const OPERATOR = "Crane operator";

export class ManifestScene extends ChapterScene {
	public readonly start = YARD_START;
	public readonly facing: Spot = { x: 0, z: -1 };
	private readonly read = new Set<number>();
	private readonly marked = new Set<number>();
	private boardRead = false;
	private turnedOver = false;

	public build(): Instance {
		const level = this.buildStreets([]);
		const { scene } = this;
		for (const part of this.solid(trainFor(false), level)) part.Color = BOXCARS_LOOK;
		buildFreight(scene, level);
		buildBoard("TONIGHT", [], scene.place(CHALKBOARD), SOUTH, level);
		DOCKS.forEach(({ at }) => buildCrate(scene.place({ x: at.x, z: at.z + 2 }, 1.1), level));
		buildSign("CATWALK", scene.place(CATWALK, 9), SOUTH, 9, level);
		return level;
	}

	public begin(): void {
		const [from, to] = OTIS_ROUNDS;
		this.scene.keepCalm();
		this.scene.hire([{ name: OTIS, weapon: "fists", at: { ...from, y: 0 }, walksTo: to, jacket: OTIS_JACKET }]);
		this.scene.say(
			OPERATOR,
			"Three docks, two loads. My board says what goes out tonight. The labels say the rest.",
		);
		for (const { at, holds } of DOCKS) if (holds !== undefined) this.sendHook(at, holds);
	}

	/** The crane never carries anything to the empty one. */
	private sendHook(to: Spot, holds: number): void {
		const { scene, level } = this;
		if (level?.Parent === undefined || this.isDone()) return;
		const y = 27;
		const at = scene.place(HOOKS_FROM, y);
		const hook = group(
			"MovingHook",
			[
				box("Hook", new Vector3(0.6, 5, 0.6), at, { color: STEEL }),
				box("HookLoad", new Vector3(3, 2.4, 3), at.sub(new Vector3(0, 3.6, 0)), {
					color: Color3.fromRGB(74, 104, 72),
				}),
			],
			level,
		);
		const points = [
			new Vector3(HOOKS_FROM.x, y, HOOKS_FROM.z),
			new Vector3(to.x, y, HOOKS_FROM.z),
			new Vector3(to.x, y, to.z),
		];
		scene.send(hook, points, HOOK_SPEED, {
			arrived: () => {
				hook.Destroy();
				task.delay(1 + holds, () => this.sendHook(to, holds));
			},
		});
	}

	public choreFor(_boss: Body, here: Spot): Chore | undefined {
		if (this.isDone()) return undefined;
		if (!this.boardRead && this.near(here, CHALKBOARD, 8)) {
			return { key: "board", label: "Read the board", seconds: 0.4, done: () => this.readBoard() };
		}
		if (this.near(here, CATWALK) && this.read.size() < DOCKS.size()) {
			return { key: "catwalk", label: "Follow the hooks", seconds: 0.8, done: () => this.lookDown() };
		}
		const dock = DOCKS.findIndex(({ at }) => this.near(here, at, 8));
		if (dock < 0 || this.marked.has(dock)) return undefined;
		if (!this.read.has(dock)) {
			return { key: `read ${dock}`, label: "Read the label", seconds: 0.4, done: () => this.readLabel(dock) };
		}
		return { key: `mark ${dock}`, label: "Mark this dock", seconds: 0.4, done: () => this.mark(dock) };
	}

	private readBoard(): void {
		this.boardRead = true;
		this.scene.say(OPERATOR, `Tonight: ${LABELS[1].whole} and ${LABELS[2].whole}. Nothing else leaves.`);
	}

	private lookDown(): void {
		DOCKS.forEach((_, dock) => this.showLabel(dock));
		this.boardRead = true;
		this.scene.say(OPERATOR, "See the hooks? They only ever stop over two and three.");
	}

	private showLabel(dock: number): void {
		const { level, scene } = this;
		if (this.read.has(dock) || level === undefined) return;
		this.read.add(dock);
		const { at } = DOCKS[dock];
		buildSign(LABELS[dock].torn, scene.place({ x: at.x, z: at.z + 2 }, 5), SOUTH, 9, level);
	}

	private readLabel(dock: number): void {
		this.showLabel(dock);
		this.scene.say("Torn label", LABELS[dock].torn);
	}

	private mark(dock: number): void {
		const { scene } = this;
		if (DOCKS[dock].holds === undefined) {
			this.turnedOver = true;
			scene.say("Under the crate", "Stamped: EMPTY, RETURN TO SENDER. The real ones are under the hooks.");
			this.marked.add(dock);
			return;
		}
		this.marked.add(dock);
		const found = [...this.marked].filter((each) => DOCKS[each].holds !== undefined).size();
		if (found < 2) {
			scene.say(OPERATOR, "That's one of them.");
			return;
		}
		scene.say(OPERATOR, "Two and three. So that's where your deliveries have been hiding.");
		this.finish();
	}

	public goal(): Goal | undefined {
		if (!this.boardRead) return { at: CHALKBOARD, label: "Board" };
		const left = DOCKS.findIndex(
			({ holds }, i) => !this.marked.has(i) && (!this.turnedOver || holds !== undefined),
		);
		return left >= 0 ? { at: DOCKS[left].at, label: `Dock ${left + 1}` } : undefined;
	}

	public task(): string {
		if (this.isDone()) return "You know the two real docks";
		return this.boardRead
			? "Read the labels and mark the two real docks"
			: "Read the chalkboard, or look from the catwalk";
	}
}
