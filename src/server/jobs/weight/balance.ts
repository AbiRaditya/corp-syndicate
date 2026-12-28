/**
 * Short Weight, a return call: a scale with two arms. Roll a pallet onto the
 * pan and push the counterweight along the beam. The pallet that hangs lighter
 * than its tag has a false bottom. Tip it down the chute.
 */

import { Agenda, animate, eased, settling } from "server/jobs/later";
import { Goal, Scenario, Scene } from "server/jobs/scene";
import { buildFrame, buildSlip, buildYard, lightFrame } from "server/jobs/weight/props";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { drawModel } from "server/world/Scenery";
import { buildSign } from "server/world/WorldBuilder";
import { SHUTTER_SECONDS } from "shared/config/balance";
import {
	Balance,
	BALANCE_BLOCKS,
	BALANCE_UNSEEN,
	BOOK_EXIT,
	BOOK_PAD,
	BookMove,
	HONEST_Z,
	inPounds,
	LATCH,
	NAMES,
	NOTCH_GAP,
	NOTCHES,
	onBeam,
	PALLET_HALF,
	PAN,
	PAN_ARM,
	PAN_DROP,
	PIVOT,
	planBalance,
	RACK_REACH,
	RACK_TOP,
	RACKS,
	weightSpot,
} from "shared/jobs/balanceRules";
import { FREIGHT_FACING, FREIGHT_GIVE_UP, FREIGHT_START } from "shared/jobs/freightLayout";
import {
	BALANCE_BOARDS,
	BALANCE_SCENERY,
	beamPieces,
	PAD_TOP,
	palletPieces,
	panPieces,
	weightPieces,
} from "shared/jobs/freightScenery";
import { clearTrack } from "shared/jobs/moving";
import { Spot } from "shared/world/districtLayout";

const ROSA = "Rosa, on the radio";
const PUSH_SECONDS = 0.35;
const ROLL_SPEED = 18;
const TIP_SPEED = 20;
const TIP_OVER_SECONDS = 1.1;
const FIXER_WAITS = 8;
const SWAP_SECONDS = 1.2;
/** The aisle between the racks and the pan. */
const AISLE_Z = -67;
const SIDES_OF_A_PALLET = [new Vector3(0, 0, 1), new Vector3(0, 0, -1), new Vector3(1, 0, 0), new Vector3(-1, 0, 0)];

export class BalanceJob implements Scenario {
	public readonly start = FREIGHT_START;
	public readonly facing = FREIGHT_FACING;
	public readonly leave = "Take Rosa the slip";
	public readonly peaceful = true;

	private readonly book: Balance;
	private readonly agenda: Agenda;
	private readonly pallets = new Array<Model>();
	private level!: Folder;
	private beam!: Model;
	private pan!: Model;
	private weight!: Model;
	private frame: ReadonlyArray<Part> = [];
	/** Which pallet hangs in the pan, once it has rolled all the way on. */
	private riding: Model | undefined;
	private degrees = 0;
	private notch = 0;
	private turn = 0;

	constructor(private readonly scene: Scene) {
		this.book = new Balance(planBalance(scene.rng));
		this.agenda = new Agenda(scene);
	}

	public build(): Instance {
		const { scene, book } = this;
		const level = buildYard(scene.placement, BALANCE_BLOCKS, BALANCE_SCENERY, BALANCE_BOARDS, BALANCE_UNSEEN);
		this.level = level;
		const pivot = new CFrame(this.world(PIVOT));
		this.beam = drawModel("Beam", beamPieces(), pivot, level);
		for (let notch = 1; notch <= NOTCHES; notch++) {
			const at = pivot.Position.add(new Vector3(-notch * NOTCH_GAP, 3.4, 0));
			buildSign(`${notch}00`, at, new Vector3(0, 0, 1), 5.2, this.beam);
		}
		this.pan = drawModel("Pan", panPieces(), pivot, level);
		this.weight = drawModel("Weight", weightPieces(), pivot, level);
		RACKS.forEach((rack, index) => {
			const at = scene.place(rack, RACK_TOP + 0.3);
			const pallet = drawModel("Pallet", palletPieces(index, index === book.plan.hollow), new CFrame(at), level);
			for (const side of SIDES_OF_A_PALLET) {
				const text = `${NAMES[index]}: ${inPounds(book.plan.pallets[index].tag).upper()}`;
				buildSign(text, at.add(side.mul(PALLET_HALF)).add(new Vector3(0, 3.4, 0)), side, 6.8, pallet);
			}
			this.pallets.push(pallet);
		});
		this.frame = buildFrame(scene.place(BOOK_PAD), 6.8, PAD_TOP + 0.1, level);
		this.notch = book.notch;
		this.hang(book.tilt(), book.notch);
		return level;
	}

	private world(at: Vector3): Vector3 {
		return this.scene.place({ x: at.X, z: at.Z }, at.Y);
	}

	public begin(): void {
		const { scene, book } = this;
		scene.say(
			ROSA,
			"Three pallets, and one has a false bottom. Weigh them. When the beam is level, the number is true.",
		);
		this.agenda.after(FIXER_WAITS, () => {
			const fixer = scene.crew().find((body) => body.stats.shutterSeconds < SHUTTER_SECONDS);
			if (fixer === undefined || book.exposed || book.isDone()) return;
			scene.say(fixer.setup.name, `I knocked on all three. ${NAMES[book.plan.hollow]} sounds hollow.`);
		});
	}

	// ── The scale ──────────────────────────────────────────────────────────

	/** Everything hangs straight down from wherever the beam has it. */
	private hang(degrees: number, notch: number): void {
		this.degrees = degrees;
		this.notch = notch;
		this.beam.PivotTo(new CFrame(this.world(PIVOT)).mul(CFrame.Angles(0, 0, math.rad(degrees))));
		this.weight.PivotTo(new CFrame(this.world(onBeam(degrees, -notch * NOTCH_GAP))));
		const pan = this.world(onBeam(degrees, PAN_ARM));
		this.pan.PivotTo(new CFrame(pan));
		this.riding?.PivotTo(new CFrame(pan.sub(new Vector3(0, PAN_DROP, 0))));
	}

	/** Swing to where it hangs now. A newer swing takes over from an older one. */
	private swing(to = this.book.tilt()): void {
		const [from, slid] = [this.degrees, this.notch];
		const { notch } = this.book;
		this.turn += 1;
		const { turn } = this;
		animate(this.beam, 1.3, (share) => {
			if (turn !== this.turn) return;
			const along = eased(math.min(1, share * 2.5));
			this.hang(from + (to - from) * settling(share), slid + (notch - slid) * along);
		});
	}

	private panFloor(degrees = this.degrees): Vector3 {
		return onBeam(degrees, PAN_ARM).sub(new Vector3(0, PAN_DROP, 0));
	}

	// ── What the button does ───────────────────────────────────────────────

	public choreFor(_boss: Body, here: Spot): Chore | undefined {
		const move = this.book.offer(here);
		if (move === undefined) return undefined;
		const seconds = move.kind === "slide" ? PUSH_SECONDS : 0;
		return { key: move.label, label: move.label, seconds, done: () => this.make(move) };
	}

	private make(move: BookMove): void {
		const { book } = this;
		if (book.busy || book.isDone()) return;
		if (move.kind === "slide") {
			book.slide(move.to);
			this.swing();
			this.readLevel();
		} else if (move.kind === "roll on") this.rollOn(move.pallet);
		else if (move.kind === "roll back") this.rollBack();
		else this.tip();
	}

	private rollOn(index: number): void {
		const { book } = this;
		if (book.places[index] !== "rack") return;
		const swapping = book.onPan !== undefined;
		if (swapping) this.rollBack();
		book.busy = true;
		// Two pallets don't fit in the aisle at once.
		this.agenda.after(swapping ? SWAP_SECONDS : 0, () => this.bring(index));
	}

	private bring(index: number): void {
		const { book, scene } = this;
		const pallet = this.pallets[index];
		const { x, z } = RACKS[index];
		// The empty pan comes down to meet it.
		const floor = this.panFloor(0).Y;
		this.swing(0);
		scene.send(
			pallet,
			[
				new Vector3(x, RACK_TOP + 0.3, z),
				new Vector3(x, floor, AISLE_Z),
				new Vector3(PAN.x, floor, AISLE_Z),
				new Vector3(PAN.x, floor, PAN.z),
			],
			ROLL_SPEED,
			{
				arrived: () => {
					clearTrack(pallet);
					this.riding = pallet;
					book.busy = false;
					book.rollOn(index);
					this.swing();
					this.readLevel();
				},
			},
		);
	}

	private rollBack(): void {
		const { book, scene } = this;
		const index = book.onPan;
		if (index === undefined) return;
		const pallet = this.pallets[index];
		const { x, z } = RACKS[index];
		const { Y: floor } = this.panFloor();
		this.riding = undefined;
		book.rollBack();
		scene.send(
			pallet,
			[
				new Vector3(PAN.x, floor, PAN.z),
				new Vector3(PAN.x, floor, AISLE_Z),
				new Vector3(x, floor, AISLE_Z),
				new Vector3(x, RACK_TOP + 0.3, z),
			],
			ROLL_SPEED,
		);
		this.swing();
	}

	private readLevel(): void {
		const { book, scene } = this;
		const { onPan } = book;
		if (onPan === undefined) return;
		const reading = book.reading();
		const { tag, real } = book.plan.pallets[onPan];
		const name = NAMES[onPan];
		if (reading === "level, honest") {
			scene.say("The scale", `Level at ${inPounds(real)}, just what the tag says. ${name} is honest.`);
		} else if (reading === "level, short") {
			scene.say(
				"The scale",
				`Level at ${inPounds(real)}, but the tag says ${inPounds(tag)}. A board drops open!`,
			);
			this.openBottom(onPan);
		}
	}

	/** The hidden board slides out on the side everyone is standing. */
	private openBottom(index: number): void {
		const bottom = this.pallets[index].FindFirstChild("FalseBottom") as Part | undefined;
		if (bottom === undefined || bottom.GetAttribute("Open") === true) return;
		bottom.SetAttribute("Open", true);
		bottom.CFrame = bottom.CFrame.mul(new CFrame(0, 0, 3));
	}

	private tip(): void {
		const { book, scene } = this;
		const index = book.onPan;
		if (index === undefined || book.tilt() <= 0) return;
		const pallet = this.pallets[index];
		const from = this.panFloor();
		this.riding = undefined;
		const right = book.tip();
		book.busy = true;
		const pad = new Vector3(BOOK_PAD.x, PAD_TOP, BOOK_PAD.z);
		scene.send(pallet, [from, new Vector3(23, 4.4, PAN.z), new Vector3(35.5, 1.7, PAN.z), pad], TIP_SPEED, {
			arrived: () => {
				book.busy = false;
				if (right) this.prove(index);
				else this.sendAway(index, pad);
			},
		});
		this.swing();
	}

	private prove(index: number): void {
		const { scene, level } = this;
		const pallet = this.pallets[index];
		clearTrack(pallet);
		pallet.PivotTo(new CFrame(scene.place(BOOK_PAD, PAD_TOP)));
		this.openBottom(index);
		// It lands hard, and the load slides off what was hidden below it.
		const rest = pallet.GetPivot();
		animate(pallet, TIP_OVER_SECONDS, (share) => {
			const lift = math.sin(share * math.pi) * (1 - share) * 1.6;
			pallet.PivotTo(rest.add(new Vector3(0, lift, 0)));
		});
		lightFrame(this.frame, true);
		buildSlip(scene.place({ x: BOOK_EXIT.x + 4, z: -70.6 }, 4), level);
		scene.say(ROSA, `There's nothing in there but air! ${NAMES[index]} it is. The scale signed the slip.`);
	}

	private sendAway(index: number, pad: Vector3): void {
		const { scene, book } = this;
		const { tag } = book.plan.pallets[index];
		scene.say(ROSA, `That one's solid, ${inPounds(tag)} like it says. Roll it away. The false one is still here.`);
		const gone = book.places.filter((place) => place === "honest").size();
		scene.send(this.pallets[index], [pad, new Vector3(pad.X, pad.Y, HONEST_Z[gone - 1])], ROLL_SPEED / 2);
	}

	// ── While it runs ──────────────────────────────────────────────────────

	public step(): void {
		this.agenda.step();
	}

	/** Someone sent to a pallet gives it a knock. */
	public pointed(_recruit: Body, at: Spot): string | undefined {
		const index = RACKS.findIndex((rack) => this.scene.near(at, rack, RACK_REACH - 3));
		if (index === -1 || this.book.places[index] !== "rack") return undefined;
		return index === this.book.plan.hollow ? "Sounds hollow to me" : "Sounds solid to me";
	}

	public exit(): Spot {
		return this.book.isDone() ? BOOK_EXIT : FREIGHT_GIVE_UP;
	}

	public units(): number {
		return this.book.isDone() ? 1 : 0;
	}

	public task(): string {
		return this.book.task();
	}

	public goal(): Goal {
		const { book } = this;
		if (book.isDone()) return { at: BOOK_EXIT, label: "Rosa's slip" };
		const reading = book.reading();
		const { onPan } = book;
		if (onPan === undefined || reading === "level, honest") {
			const index = NAMES.findIndex((_, i) => book.places[i] === "rack" && !book.cleared.has(i));
			return { at: RACKS[math.max(0, index)], label: "Pallet" };
		}
		if (reading === "too light" && book.notch <= book.plan.pallets[onPan].tag)
			return { at: LATCH, label: "Tip it" };
		return { at: weightSpot(book.notch), label: "Counterweight" };
	}
}
