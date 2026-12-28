/** Across the gap: each family's case belongs on the other side, and the bridge leans only one way at a time. */

import { BasinJob, CASE_NAMES } from "server/jobs/coop/basin";
import { Goal } from "server/jobs/scene";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { box, buildSwitch } from "server/world/JobProps";
import { distance } from "shared/carry/carryRules";
import {
	across,
	bellSpot,
	BRIDGE_Z,
	cartSpot,
	catchBay,
	Dock,
	DOCKS,
	hatchOf,
	SIGN,
	WATER,
	wheelSpot,
} from "shared/jobs/basinLayout";
import { CaseId, CATCH_REACH, CROSS_SECONDS, Gap } from "shared/jobs/pairRules";
import { Block, Spot } from "shared/world/districtLayout";

const REACH = 7;
const LEAN = 7;
const TURN_SECONDS = 0.7;
const BELL_QUIET = 5;
/** Under its own weight it goes on to the buffer. */
const RUNS_ON = 1.4;

export class GapJob extends BasinJob {
	private readonly gap = new Gap(this.scene.rng);
	private deck!: Part;
	private readonly carts = new Map<Dock, Model>();
	private rangAt = 0;
	/** Asking for help puts a marker on the other screen for a while. */
	private help: { readonly dock: Dock; readonly until: number } | undefined;

	protected extra(): ReadonlyArray<Block> {
		return [];
	}

	protected furnish(): void {
		const { scene, level } = this;
		const size = new Vector3(WATER * 2 + 4, 0.8, 7);
		this.deck = box(
			"Bridge",
			size,
			scene.place({ x: 0, z: BRIDGE_Z }, 0.4),
			{ color: Color3.fromRGB(196, 152, 70), material: Enum.Material.Metal },
			level,
		);
		for (const dock of DOCKS) {
			const wheel = wheelSpot(dock);
			buildSwitch("BRIDGE", scene.place({ x: wheel.x, z: wheel.z - 3 }), level);
			const bell = bellSpot(dock);
			buildSwitch("BELL", scene.place({ x: bell.x, z: bell.z + 3 }), level);
			this.carts.set(dock, this.buildCart(cartSpot(dock)));
		}
		this.lean();
		this.putHome((id) => cartSpot(id));
	}

	/** High on the side a cart starts from. */
	private lean(): void {
		const tilt = this.gap.leans === "east" ? -LEAN : LEAN;
		this.deck.CFrame = new CFrame(this.scene.place({ x: 0, z: BRIDGE_Z }, 1)).mul(
			CFrame.Angles(0, 0, math.rad(tilt)),
		);
	}

	public begin(): void {
		const { scene } = this;
		scene.say(
			"The dock foreman",
			"Your case is wanted over there, and theirs over here. Don't ask me who packed this ship.",
		);
		for (const dock of DOCKS) {
			scene.sayTo(
				dock,
				"The dock foreman",
				`The bridge leans ${this.gap.leans === dock ? "your" : "their"} way. Carts only roll downhill.`,
			);
		}
	}

	public choreFor(boss: Body, here: Spot, dock: Dock): Chore | undefined {
		if (this.isCarrying(boss)) return undefined;
		const { scene, gap } = this;
		for (const each of DOCKS) {
			if (scene.near(here, wheelSpot(each), REACH)) {
				const to = across(gap.leans);
				const label = to === dock ? "Lean the bridge your way" : "Lean the bridge their way";
				return { key: `turn ${to}`, label, seconds: TURN_SECONDS, done: () => this.turn() };
			}
			if (scene.near(here, cartSpot(each), REACH) && gap.canSend(each)) {
				return { key: `send ${each}`, label: "Send it across", seconds: 0, done: () => this.send(each) };
			}
			if (scene.near(here, bellSpot(each), REACH) && os.clock() - this.rangAt > BELL_QUIET) {
				return { key: "bell", label: "Ring for help", seconds: 0, done: () => this.ring(dock) };
			}
		}
		return undefined;
	}

	private ring(dock: Dock): void {
		this.rangAt = os.clock();
		this.help = { dock, until: os.clock() + 10 };
		this.scene.sayTo(
			across(dock),
			"The dock bell",
			`Ding ding ding! ${this.scene.families[dock].name} needs you by the bridge.`,
		);
		this.scene.tellOne(dock, "They heard you");
	}

	private turn(): void {
		if (!this.gap.turn()) return;
		this.lean();
		for (const dock of DOCKS)
			this.scene.sayTo(
				dock,
				"The bridge",
				this.gap.leans === dock ? "Clank. It leans your way now." : "Clank. It leans their way now.",
			);
	}

	private send(from: Dock): void {
		const { gap, scene } = this;
		const id = gap.send(from);
		if (id === undefined) return;
		const to = across(from);
		this.carts.get(from)?.Destroy();
		const cart = this.buildCart(cartSpot(from), id);
		const [a, b] = [cartSpot(from), cartSpot(to)];
		scene.sayTo(to, scene.families[from].name, "Here it comes! Stand by the rails!");
		scene.send(cart, [new Vector3(a.x, 0.4, a.z), new Vector3(b.x, 0, b.z)], math.abs(a.x - b.x) / CROSS_SECONDS, {
			arrived: () => this.arrive(cart, id, to),
		});
	}

	private arrive(cart: Model, id: CaseId, to: Dock): void {
		const { gap, scene } = this;
		const at = cartSpot(to);
		const catcher = scene.everyone().find((body) => distance(scene.spotOf(body), at) <= CATCH_REACH);
		const settle = (spot: Spot) => {
			gap.arrive(id);
			cart.Destroy();
			this.put(id, spot, hatchOf(to));
			for (const dock of DOCKS) {
				this.carts.get(dock)?.Destroy();
				this.carts.set(dock, this.buildCart(cartSpot(dock), gap.onCart(dock)));
			}
		};
		if (catcher !== undefined) {
			scene.say(catcher.setup.name, "Got it!");
			settle({ x: at.x + SIGN[to] * 5, z: at.z + 5 });
			return;
		}
		const bay = catchBay(to);
		scene.say("The cart", "Rumble... rumble... BONK. It stopped in the catch bay.");
		scene.send(cart, [new Vector3(at.x, 0, at.z), new Vector3(bay.x, 0, bay.z)], math.abs(bay.x - at.x) / RUNS_ON, {
			arrived: () => settle({ x: bay.x - SIGN[to] * 3, z: bay.z }),
		});
	}

	/** Set down on a cart, or through the hatch. */
	public delivered(itemId: number): void {
		const id = this.caseOf(itemId);
		if (id === undefined) return;
		const { gap, scene } = this;
		const dock = gap.side[id];
		if (gap.secure(id)) {
			this.takeAway(id);
			scene.say(
				"The dock foreman",
				`${CASE_NAMES[id].sub(1, 1).upper()}${CASE_NAMES[id].sub(2)}, signed for. ${gap.secured() === 2 ? "That's the lot. Off you go, both of you." : "One to go."}`,
			);
		} else if (gap.load(id)) {
			this.takeAway(id);
			this.carts.get(dock)?.Destroy();
			this.carts.set(dock, this.buildCart(cartSpot(dock), id));
			if (gap.leans === dock)
				scene.sayTo(
					dock,
					"The dock foreman",
					"The bridge leans the wrong way for that. Turn the wheel, or ask them to.",
				);
		}
	}

	public step(): void {
		const { gap, scene } = this;
		for (const id of DOCKS) {
			const at = this.whereIs(id);
			const item = this.items.get(id);
			if (at === undefined || item === undefined || gap.state[id] !== "loose") continue;
			const dock: Dock = at.x < 0 ? "west" : "east";
			gap.carriedTo(id, dock);
			// On its own side it goes on the cart, on the other through the hatch.
			scene.on.carry.aim(item, scene.world(dock === gap.target(id) ? hatchOf(dock) : cartSpot(dock)));
		}
	}

	public isSecured(): boolean {
		return this.gap.secured() === 2;
	}

	public task(dock: Dock): string {
		return this.gap.task(dock);
	}

	public goal(dock: Dock): Goal | undefined {
		const { gap, help } = this;
		if (this.isSecured()) return this.exit();
		if (help !== undefined && help.dock !== dock && os.clock() < help.until)
			return { at: wheelSpot(dock), label: "They need you" };
		const theirs = across(dock);
		const here = this.whereIs(dock);
		if (gap.state[dock] === "on cart") {
			return gap.leans === theirs
				? { at: cartSpot(dock), label: "Send it" }
				: { at: wheelSpot(dock), label: "Bridge wheel" };
		}
		if (gap.state[dock] === "loose" && gap.side[dock] === dock && here !== undefined)
			return { at: here, label: "Your case" };
		const other = this.whereIs(theirs);
		if (gap.state[theirs] === "loose" && gap.side[theirs] === dock && other !== undefined)
			return { at: other, label: "Their case" };
		return { at: cartSpot(dock), label: "The rails" };
	}
}
